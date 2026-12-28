"""The signed-in user's own profile page: view and edit it, and see their wishlist.

Profiles are the same records administrators edit in the user directory
(routes/admin/users.py), so changes made in either place show up in both.
"""

from contextlib import closing
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi import Path as PathParam
from pydantic import Field
from starlette.responses import FileResponse

from backend.auth.auth import Principal, get_current_principal
from backend.database.database import get_connection
from backend.gamification import xp
from routes.admin.uploads import (
    ALLOWED_TYPES,
    DOWNLOAD_HEADERS,
    UPLOAD_ID_PATTERN,
    _get_upload_row,
    _upload_path,
    store_upload,
)
from routes.admin.users import (
    FAVORITE_GAMES_MAX,
    GAME_SUMMARY_COLUMNS,
    ProfileUpdate,
    game_summary,
    get_profile,
    save_profile,
)

router = APIRouter(prefix="/users/me/profile", tags=["users"])
# Native image views cannot attach the app's auth token; only referenced profile images
# are served by this unauthenticated route.
public_images_router = APIRouter(prefix="/users/profile-images", tags=["users"])
# Filling all of these in pays the "profile" XP, once.
PROFILE_XP_FIELDS = ("display_name", "bio", "avatar_url")


class OwnProfileUpdate(ProfileUpdate):
    # Leaving favorites out keeps them; the library adds favorites one at a time.
    favorite_game_ids: list[int] | None = Field(default=None, max_length=FAVORITE_GAMES_MAX)


def _own_profile(username: str) -> dict:
    with closing(get_connection()) as connection:
        wishlist = connection.execute(
            f"""
            SELECT {GAME_SUMMARY_COLUMNS}
            FROM user_wishlist_games w JOIN games g ON g.id = w.game_id
            WHERE w.username = ?
            ORDER BY w.added_at, g.id
            """,  # constant column list  # nosec B608
            (username,),
        ).fetchall()
    return {
        **get_profile(username),
        "wishlist_games": [game_summary(row) for row in wishlist],
        "favorites_max": FAVORITE_GAMES_MAX,
    }


@router.get("")
def get_my_profile(principal: Principal = Depends(get_current_principal)) -> dict:
    return _own_profile(principal.username)


@router.put("")
def update_my_profile(
    body: OwnProfileUpdate, principal: Principal = Depends(get_current_principal)
) -> dict:
    save_profile(principal.username, body)
    profile = _own_profile(principal.username)
    if all(profile.get(field) for field in PROFILE_XP_FIELDS):
        xp.award(principal.username, "profile")
    return profile


@router.post("/images/{image_kind}", status_code=status.HTTP_201_CREATED)
async def upload_profile_image(
    image_kind: Literal["avatar", "cover"],
    file: UploadFile = File(...),
    principal: Principal = Depends(get_current_principal),
) -> dict[str, str]:
    upload = await store_upload(file, principal, images_only=True)
    image_url = f"/users/profile-images/{upload['id']}"
    column = {
        "avatar": "avatar_url",
        "cover": "cover_url",
    }[image_kind]
    with closing(get_connection()) as connection:
        connection.execute(
            f"""
            INSERT INTO user_profiles (username, {column}, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT (username) DO UPDATE SET
                {column} = excluded.{column}, updated_at = excluded.updated_at
            """,  # image_kind is restricted to the two profile image columns
            (
                principal.username,
                image_url,
                datetime.now(UTC).isoformat(timespec="seconds"),
            ),
        )
        connection.commit()

    profile = _own_profile(principal.username)
    if all(profile.get(field) for field in PROFILE_XP_FIELDS):
        xp.award(principal.username, "profile")
    return {"url": image_url}


@public_images_router.get("/{upload_id}")
def get_profile_image(
    upload_id: str = PathParam(pattern=UPLOAD_ID_PATTERN),
) -> FileResponse:
    upload = _get_upload_row(upload_id)
    if not ALLOWED_TYPES[upload["content_type"]]["inline"]:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Image not found"
        )

    image_url = f"/users/profile-images/{upload_id}"
    with closing(get_connection()) as connection:
        referenced = connection.execute(
            "SELECT 1 FROM user_profiles "
            "WHERE avatar_url = ? OR cover_url = ?",
            (image_url, image_url),
        ).fetchone()
    path = _upload_path(upload["stored_name"])
    if referenced is None or not path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Image not found"
        )

    return FileResponse(
        path,
        media_type=upload["content_type"],
        filename=upload["original_name"],
        content_disposition_type="inline",
        headers=DOWNLOAD_HEADERS,
    )
