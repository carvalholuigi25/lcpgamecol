"""Passkeys (WebAuthn): add them while signed in, then sign in with one instead of a password.

Each ceremony takes two calls. The first returns WebAuthn options plus a `state` that
names a stored, single-use challenge; the second sends the browser's or phone's answer
with that state. Passkeys are discoverable credentials, so signing in needs no username.

A passkey proves possession of a device and (usually) a fingerprint, face or PIN, so a
passkey sign-in does not ask for a two-factor code as well.

Configuration:
  WEBAUTHN_RP_ID      the domain passkeys belong to (default "localhost"). Native apps
                      need a real domain that serves the iOS apple-app-site-association
                      and Android assetlinks.json files.
  WEBAUTHN_RP_NAME    the name shown by the passkey prompt (default "lcpgamecol").
  WEBAUTHN_ORIGINS    extra allowed origins, comma separated, e.g. the Android app's
                      "android:apk-key-hash:<hash>". The trusted web origins
                      (CORS_ORIGINS) and https://<rp id> are always allowed.
"""

import hashlib
import json
import os
import secrets
import time
from contextlib import closing
from datetime import UTC, datetime

from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url
from webauthn.helpers.exceptions import WebAuthnException
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    AuthenticatorTransport,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from backend.auth import auth
from backend.database.database import get_connection

RP_ID = os.getenv("WEBAUTHN_RP_ID", "localhost").strip()
RP_NAME = os.getenv("WEBAUTHN_RP_NAME", "lcpgamecol").strip()
CHALLENGE_TTL_SECONDS = 300
MAX_PASSKEYS = 10
NAME_MAX_LENGTH = 64

REGISTER = "register"
AUTHENTICATE = "authenticate"


class PasskeyError(Exception):
    """A passkey could not be added or used; the message is safe to show."""


def expected_origins() -> list[str]:
    extra = [origin.strip() for origin in os.getenv("WEBAUTHN_ORIGINS", "").split(",") if origin.strip()]
    origins = [*auth.get_trusted_origins(), f"https://{RP_ID}", *extra]
    return list(dict.fromkeys(origin.rstrip("/") for origin in origins))


def _user_handle(username: str) -> bytes:
    # Stable and opaque: the passkey never carries the username itself.
    return hashlib.sha256(f"lcpgamecol-user\0{username.lower()}".encode()).digest()[:32]


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def _store_challenge(challenge: bytes, purpose: str, username: str | None) -> str:
    state = secrets.token_urlsafe(24)
    now = time.time()
    with closing(get_connection()) as connection:
        connection.execute("DELETE FROM webauthn_challenges WHERE expires_at < ?", (now,))
        connection.execute(
            "INSERT INTO webauthn_challenges (state, challenge, purpose, username, expires_at) VALUES (?, ?, ?, ?, ?)",
            (state, bytes_to_base64url(challenge), purpose, username, now + CHALLENGE_TTL_SECONDS),
        )
        connection.commit()
    return state


def _take_challenge(state: str, purpose: str, username: str | None = None) -> bytes:
    with closing(get_connection()) as connection:
        row = connection.execute(
            "DELETE FROM webauthn_challenges WHERE state = ? RETURNING challenge, purpose, username, expires_at",
            (state,),
        ).fetchone()
        connection.commit()
    if (
        not row
        or row["purpose"] != purpose
        or row["expires_at"] < time.time()
        or (username is not None and (row["username"] or "").lower() != username.lower())
    ):
        raise PasskeyError("This passkey request expired. Try again.")
    return base64url_to_bytes(row["challenge"])


def _rows(connection, username: str):
    return connection.execute(
        "SELECT * FROM user_passkeys WHERE username = ? COLLATE NOCASE ORDER BY created_at",
        (username,),
    ).fetchall()


def _summary(row) -> dict:
    return {
        "id": row["credential_id"],
        "name": row["name"],
        "created_at": row["created_at"],
        "last_used_at": row["last_used_at"],
    }


def list_passkeys(username: str) -> list[dict]:
    with closing(get_connection()) as connection:
        return [_summary(row) for row in _rows(connection, username)]


def registration_options(username: str, display_name: str | None = None) -> dict:
    with closing(get_connection()) as connection:
        existing = _rows(connection, username)
    if len(existing) >= MAX_PASSKEYS:
        raise PasskeyError(f"You can have up to {MAX_PASSKEYS} passkeys. Remove one first.")
    options = generate_registration_options(
        rp_id=RP_ID,
        rp_name=RP_NAME,
        user_id=_user_handle(username),
        user_name=username,
        user_display_name=display_name or username,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.REQUIRED,
            user_verification=UserVerificationRequirement.PREFERRED,
        ),
        exclude_credentials=[
            PublicKeyCredentialDescriptor(id=base64url_to_bytes(row["credential_id"])) for row in existing
        ],
    )
    state = _store_challenge(options.challenge, REGISTER, username)
    return {"state": state, "options": json.loads(options_to_json(options))}


def register(username: str, state: str, credential: dict, name: str | None = None) -> dict:
    challenge = _take_challenge(state, REGISTER, username)
    try:
        verified = verify_registration_response(
            credential=credential,
            expected_challenge=challenge,
            expected_rp_id=RP_ID,
            expected_origin=expected_origins(),
        )
    except (WebAuthnException, ValueError, KeyError, TypeError) as error:
        raise PasskeyError("The passkey could not be verified. Try again.") from error

    transports = (credential.get("response") or {}).get("transports") or []
    valid_transports = {transport.value for transport in AuthenticatorTransport}
    label = " ".join((name or "").split())[:NAME_MAX_LENGTH] or "Passkey"
    row = {
        "credential_id": bytes_to_base64url(verified.credential_id),
        "username": username,
        "public_key": bytes_to_base64url(verified.credential_public_key),
        "sign_count": verified.sign_count,
        "transports": json.dumps([t for t in transports if t in valid_transports]),
        "name": label,
        "created_at": _now(),
    }
    with closing(get_connection()) as connection:
        if connection.execute(
            "SELECT 1 FROM user_passkeys WHERE credential_id = ?", (row["credential_id"],)
        ).fetchone():
            raise PasskeyError("This passkey is already saved.")
        connection.execute(
            """
            INSERT INTO user_passkeys (credential_id, username, public_key, sign_count, transports, name, created_at)
            VALUES (:credential_id, :username, :public_key, :sign_count, :transports, :name, :created_at)
            """,
            row,
        )
        connection.commit()
    return {"id": row["credential_id"], "name": label, "created_at": row["created_at"], "last_used_at": None}


def delete(username: str, credential_id: str) -> bool:
    with closing(get_connection()) as connection:
        cursor = connection.execute(
            "DELETE FROM user_passkeys WHERE credential_id = ? AND username = ? COLLATE NOCASE",
            (credential_id, username),
        )
        connection.commit()
    return cursor.rowcount > 0


def authentication_options() -> dict:
    # No allowCredentials: the device offers the passkeys it holds for this site.
    options = generate_authentication_options(
        rp_id=RP_ID, user_verification=UserVerificationRequirement.PREFERRED
    )
    state = _store_challenge(options.challenge, AUTHENTICATE, None)
    return {"state": state, "options": json.loads(options_to_json(options))}


def authenticate(state: str, credential: dict) -> auth.Principal:
    challenge = _take_challenge(state, AUTHENTICATE)
    credential_id = credential.get("id") if isinstance(credential, dict) else None
    if not isinstance(credential_id, str) or not credential_id:
        raise PasskeyError("The passkey could not be verified. Try again.")
    with closing(get_connection()) as connection:
        row = connection.execute(
            "SELECT * FROM user_passkeys WHERE credential_id = ?", (credential_id,)
        ).fetchone()
    if not row:
        raise PasskeyError("This passkey is not linked to an account here. Sign in with your password.")
    try:
        verified = verify_authentication_response(
            credential=credential,
            expected_challenge=challenge,
            expected_rp_id=RP_ID,
            expected_origin=expected_origins(),
            credential_public_key=base64url_to_bytes(row["public_key"]),
            credential_current_sign_count=row["sign_count"],
        )
    except (WebAuthnException, ValueError, KeyError, TypeError) as error:
        raise PasskeyError("The passkey could not be verified. Try again.") from error

    username = row["username"]
    role = auth.get_role_for_username(username)  # 401 if the account is gone
    with closing(get_connection()) as connection:
        connection.execute(
            "UPDATE user_passkeys SET sign_count = ?, last_used_at = ? WHERE credential_id = ?",
            (verified.new_sign_count, _now(), credential_id),
        )
        connection.commit()
    return auth.Principal(username=username, role=role)
