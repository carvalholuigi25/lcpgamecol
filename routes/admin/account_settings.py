"""Administrator switches for sign-in and new registrations (backend/auth/account_settings.py)."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from backend.auth import account_settings
from backend.auth.auth import Principal, require_admin

router = APIRouter(
    prefix="/admin/account-settings",
    tags=["admin"],
    dependencies=[Depends(require_admin)],
)


class AccountSettingsUpdate(BaseModel):
    registration_enabled: bool | None = None
    sign_in_enabled: bool | None = None


@router.get("")
def get_account_settings() -> dict:
    return account_settings.status()


@router.put("")
def update_account_settings(body: AccountSettingsUpdate, principal: Principal = Depends(require_admin)) -> dict:
    return account_settings.update(body.model_dump(exclude_none=True), principal.username)
