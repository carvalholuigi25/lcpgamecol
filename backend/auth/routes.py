"""Public account routes for sign-in challenges, OAuth and password recovery.

These run before the user has a session, so they are not behind the signed-in
router in routes/__init__.py.
"""

import json
import logging
import os
from urllib.parse import quote

from fastapi import (
    APIRouter,
    BackgroundTasks,
    HTTPException,
    Query,
    Request,
    Response,
    status,
)
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from backend.auth import account_settings, auth, oauth, passkeys, password_reset, two_factor
from backend.mail import mailer

router = APIRouter(prefix="/auth", tags=["authentication"])
logger = logging.getLogger(__name__)

RESET_REQUEST_REPLY = (
    "If that account exists and has an email address, a reset link is on its way. "
    "Otherwise, ask an administrator for a link."
)


class ChallengeBody(BaseModel):
    challenge_token: str = Field(min_length=1, max_length=2048)


class VerifyBody(ChallengeBody):
    code: str = Field(min_length=1, max_length=32)


class ExchangeBody(BaseModel):
    code: str = Field(min_length=1, max_length=256)


class PasskeySignInBody(BaseModel):
    state: str = Field(min_length=1, max_length=128)
    credential: dict


class ResetRequestBody(BaseModel):
    identifier: str = Field(min_length=1, max_length=254)


class ResetConfirmBody(BaseModel):
    token: str = Field(min_length=1, max_length=256)
    password: str = Field(min_length=1, max_length=256)


def _client_id(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def _refused(error: Exception) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error))


def _sign_in_closed() -> HTTPException:
    return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=account_settings.SIGN_IN_CLOSED)


def _start_session(principal: auth.Principal, response: Response, background_tasks: BackgroundTasks) -> dict:
    """Tokens, or a two-factor challenge when the account uses it (same answer as POST /auth/token)."""
    method = two_factor.enabled_method(principal.username)
    if method and two_factor.skip_for_development(principal.username):
        method = None
    if method:
        challenge, code = two_factor.create_challenge(principal, method)
        if code:
            background_tasks.add_task(two_factor.send_challenge_code, principal.username, code)
        return challenge
    return auth.issue_session(response, principal)


@router.get("/settings")
def public_account_settings() -> dict:
    """Whether the sign-in and register screens should offer their forms."""
    return account_settings.public_status()


@router.get("/oauth/providers")
def oauth_providers() -> dict[str, list[dict[str, str]]]:
    return {"providers": oauth.available_providers()}


@router.get("/oauth/{provider}", name="oauth_login")
async def oauth_login(
    provider: str,
    request: Request,
    app_redirect: str | None = Query(default=None, max_length=512),
):
    """Start a social sign-in. Apps pass `app_redirect` (e.g. lcpgamecol://oauth) to get a
    one-time code back instead of a web session; see POST /auth/oauth/exchange."""
    client = oauth.get_client(provider)
    if client is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Provider is not configured.",
        )
    request.session.pop(oauth.APP_REDIRECT_SESSION_KEY, None)
    if app_redirect is not None:
        if not oauth.app_redirect_allowed(app_redirect):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="That app address is not allowed.",
            )
        request.session[oauth.APP_REDIRECT_SESSION_KEY] = app_redirect
    base_url = os.getenv("APP_BASE_URL", "").rstrip("/")
    redirect_uri = (
        f"{base_url}/auth/oauth/{provider}/callback"
        if base_url
        else str(request.url_for("oauth_callback", provider=provider))
    )
    return await client.authorize_redirect(request, redirect_uri)


@router.get("/oauth/{provider}/callback", name="oauth_callback")
async def oauth_callback(
    provider: str, request: Request, background_tasks: BackgroundTasks
):
    app_redirect = request.session.pop(oauth.APP_REDIRECT_SESSION_KEY, None)
    if app_redirect and not oauth.app_redirect_allowed(app_redirect):
        app_redirect = None

    def failed(reason: str) -> RedirectResponse:
        target = (
            oauth.app_redirect_url(app_redirect, error=reason)
            if app_redirect
            else f"/admin?oauth_error={reason}"
        )
        return RedirectResponse(target, status_code=status.HTTP_303_SEE_OTHER)

    client = oauth.get_client(provider)
    if client is None:
        return failed("provider")
    try:
        token = await client.authorize_access_token(request)
        userinfo = token.get("userinfo") or await client.userinfo(token=token)
        principal = oauth.get_or_create_principal(provider, userinfo)
    except oauth.OAuthLoginError as error:
        logger.warning("OAuth sign-in refused for provider %s: %s", provider, error)
        return failed("registration-closed" if "registration" in str(error).lower() else "sign-in")
    except Exception as error:
        logger.warning(
            "OAuth sign-in failed for provider %s (%s)",
            provider,
            type(error).__name__,
        )
        return failed("sign-in")

    if not account_settings.sign_in_allowed(principal.role):
        return failed("sign-in-closed")

    if app_redirect:
        # The app trades this code for tokens or a 2FA challenge (POST /auth/oauth/exchange).
        code = oauth.create_app_code({"username": principal.username, "role": principal.role})
        return RedirectResponse(
            oauth.app_redirect_url(app_redirect, code=code),
            status_code=status.HTTP_303_SEE_OTHER,
        )

    method = two_factor.enabled_method(principal.username)
    if method and two_factor.skip_for_development(principal.username):
        method = None
    if method:
        challenge, code = two_factor.create_challenge(principal, method)
        if code:
            background_tasks.add_task(two_factor.send_challenge_code, principal.username, code)
        payload = quote(json.dumps(challenge, separators=(",", ":")), safe="")
        return RedirectResponse(
            f"/admin#oauth-challenge={payload}",
            status_code=status.HTTP_303_SEE_OTHER,
            background=background_tasks,
        )

    target = "/admin" if principal.role == auth.ROLE_ADMIN else "/library"
    response = RedirectResponse(target, status_code=status.HTTP_303_SEE_OTHER)
    auth.issue_session(response, principal)
    return response


@router.post("/oauth/exchange")
def exchange_oauth_code(body: ExchangeBody, response: Response, background_tasks: BackgroundTasks) -> dict:
    """Finish a social sign-in started by an app: tokens, or a two-factor challenge."""
    try:
        payload = oauth.redeem_app_code(body.code)
    except oauth.OAuthLoginError as error:
        raise _refused(error) from None
    principal = auth.Principal(username=payload["username"], role=auth.get_role_for_username(payload["username"]))
    if not account_settings.sign_in_allowed(principal.role):
        raise _sign_in_closed()
    return _start_session(principal, response, background_tasks)


@router.post("/passkey/options")
def passkey_sign_in_options() -> dict:
    """Start a passkey sign-in: WebAuthn request options plus the `state` to send back."""
    return passkeys.authentication_options()


@router.post("/passkey/verify")
def passkey_sign_in(body: PasskeySignInBody, response: Response) -> dict:
    """Finish a passkey sign-in. A passkey already proves two factors, so no 2FA code follows."""
    try:
        principal = passkeys.authenticate(body.state, body.credential)
    except passkeys.PasskeyError as error:
        raise _refused(error) from None
    if not account_settings.sign_in_allowed(principal.role):
        raise _sign_in_closed()
    return auth.issue_session(response, principal)


@router.post("/two-factor/verify")
def verify_two_factor(body: VerifyBody, response: Response) -> dict[str, str]:
    """Finish a sign-in with an authenticator code, an email code, or a recovery code."""
    try:
        principal = two_factor.verify_challenge(body.challenge_token, body.code)
    except two_factor.TwoFactorError as error:
        raise _refused(error) from None
    return auth.issue_session(response, principal)


@router.post("/two-factor/resend", status_code=status.HTTP_202_ACCEPTED)
def resend_two_factor_code(body: ChallengeBody, background_tasks: BackgroundTasks) -> dict[str, str]:
    try:
        username, code = two_factor.resend_challenge_code(body.challenge_token)
    except two_factor.TwoFactorError as error:
        raise _refused(error) from None
    background_tasks.add_task(two_factor.send_challenge_code, username, code)
    return {"detail": "A new code is on its way."}


@router.post("/password-reset/request", status_code=status.HTTP_202_ACCEPTED)
def request_password_reset(
    body: ResetRequestBody, request: Request, background_tasks: BackgroundTasks
) -> dict[str, str]:
    try:
        pending = password_reset.request_reset(body.identifier, _client_id(request))
    except password_reset.TooManyRequests as error:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(error),
            headers={"Retry-After": str(error.retry_after)},
        ) from None
    for username, token in pending:
        background_tasks.add_task(password_reset.email_link, username, token)
    return {"detail": RESET_REQUEST_REPLY}


@router.get("/password-reset/check")
def check_password_reset(token: str = Query(min_length=1, max_length=256)) -> dict:
    username = password_reset.check_token(token)
    return {"valid": username is not None, "username": username}


@router.post("/password-reset/confirm")
def confirm_password_reset(body: ResetConfirmBody, background_tasks: BackgroundTasks) -> dict[str, str]:
    try:
        username = password_reset.confirm_reset(body.token, body.password)
    except password_reset.ResetError as error:
        raise _refused(error) from None
    # Imported here so the public auth routes don't load the signed-in routes at startup.
    from routes.users.notifications import notify

    notify(username, "security", "Your password was changed", "All your other sessions were signed out.")
    background_tasks.add_task(
        mailer.send_to_user,
        username,
        "Your lcpgamecol password was changed",
        f"Hi {username},\n\nThe password of your lcpgamecol account was just changed with a reset link, "
        "and every session was signed out.\n\nIf this wasn't you, contact an administrator right away.\n",
    )
    return {"username": username, "detail": "Your password was changed. Sign in with the new one."}
