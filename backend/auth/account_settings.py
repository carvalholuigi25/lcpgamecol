"""Administrator switches for who may sign in and who may create an account.

Stored as one JSON document in access_settings, so they change without a restart.
AUTH_REGISTRATION_ENABLED=false in the environment still closes registration for
good: the stored switch can only close it further, never reopen it.

Turning sign-in off only stops non-administrators. Administrators can always sign
in, so the switch can never lock everyone out.
"""

import json
import logging
import sqlite3
from contextlib import closing
from datetime import UTC, datetime

from backend.auth import auth
from backend.database.database import get_connection

SETTINGS_KEY = "account_settings"
SIGN_IN_CLOSED = "Sign-in is turned off for now. Try again later."
DEFAULTS = {"registration_enabled": True, "sign_in_enabled": True}

logger = logging.getLogger(__name__)


def _stored() -> tuple[dict, str | None, str | None]:
    try:
        with closing(get_connection()) as connection:
            row = connection.execute(
                "SELECT value, updated_by, updated_at FROM access_settings WHERE name = ?",
                (SETTINGS_KEY,),
            ).fetchone()
    except sqlite3.Error as error:
        logger.warning("Could not read the account settings: %s", error)
        return dict(DEFAULTS), None, None
    if not row:
        return dict(DEFAULTS), None, None
    try:
        value = json.loads(row["value"])
    except ValueError:
        value = {}
    settings = {key: bool(value.get(key, default)) for key, default in DEFAULTS.items()}
    return settings, row["updated_by"], row["updated_at"]


def status() -> dict:
    settings, updated_by, updated_at = _stored()
    return {
        **settings,
        # What actually applies once the environment switch is taken into account.
        "registration_open": registration_open(settings),
        "registration_locked_by_server": not auth.REGISTRATION_ENABLED,
        "updated_by": updated_by,
        "updated_at": updated_at,
    }


def public_status() -> dict:
    """What a signed-out client may know: whether the sign-in and register screens work."""
    settings, _, _ = _stored()
    return {
        "registration_open": registration_open(settings),
        "sign_in_enabled": settings["sign_in_enabled"],
    }


def registration_open(settings: dict | None = None) -> bool:
    if not auth.REGISTRATION_ENABLED:
        return False
    return (settings or _stored()[0])["registration_enabled"]


def sign_in_allowed(role: str) -> bool:
    return role == auth.ROLE_ADMIN or _stored()[0]["sign_in_enabled"]


def update(changes: dict, updated_by: str) -> dict:
    settings, _, _ = _stored()
    settings.update({key: bool(value) for key, value in changes.items() if key in DEFAULTS and value is not None})
    with closing(get_connection()) as connection:
        connection.execute(
            """
            INSERT INTO access_settings (name, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
            ON CONFLICT (name) DO UPDATE SET value = excluded.value,
                updated_by = excluded.updated_by, updated_at = excluded.updated_at
            """,
            (SETTINGS_KEY, json.dumps(settings), updated_by, datetime.now(UTC).isoformat(timespec="seconds")),
        )
        connection.commit()
    return status()
