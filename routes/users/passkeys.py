"""Passkeys of the signed-in user (backend/auth/passkeys.py does the WebAuthn work)."""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from backend.auth import passkeys
from backend.auth.auth import Principal, get_current_principal
from backend.gamification import xp
from routes.users.notifications import notify

router = APIRouter(prefix="/users/me/passkeys", tags=["users"])


class AddPasskeyBody(BaseModel):
    state: str = Field(min_length=1, max_length=128)
    credential: dict
    name: str | None = Field(default=None, max_length=passkeys.NAME_MAX_LENGTH)


def _refused(error: Exception) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(error))


@router.get("")
def list_my_passkeys(principal: Principal = Depends(get_current_principal)) -> dict:
    return {"items": passkeys.list_passkeys(principal.username), "rp_id": passkeys.RP_ID}


@router.post("/options")
def new_passkey_options(principal: Principal = Depends(get_current_principal)) -> dict:
    """Step 1 of adding a passkey: WebAuthn creation options plus the `state` to send back."""
    try:
        return passkeys.registration_options(principal.username)
    except passkeys.PasskeyError as error:
        raise _refused(error) from None


@router.post("", status_code=status.HTTP_201_CREATED)
def add_passkey(body: AddPasskeyBody, principal: Principal = Depends(get_current_principal)) -> dict:
    """Step 2: save the passkey the device just created."""
    try:
        passkey = passkeys.register(principal.username, body.state, body.credential, body.name)
    except passkeys.PasskeyError as error:
        raise _refused(error) from None
    notify(principal.username, "security", "A passkey was added", f"“{passkey['name']}” can now sign you in.")
    xp.award(principal.username, "passkey")
    return passkey


@router.delete("/{credential_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_passkey(credential_id: str, principal: Principal = Depends(get_current_principal)) -> None:
    if not passkeys.delete(principal.username, credential_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Passkey not found")
    notify(principal.username, "security", "A passkey was removed")
