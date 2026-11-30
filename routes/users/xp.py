"""The signed-in user's XP, level and rank, achievements, and the XP leaderboard."""

from fastapi import APIRouter, Depends, Path, Query

from backend.auth.auth import Principal, get_current_principal
from backend.gamification import achievements, xp

router = APIRouter(tags=["xp"])


@router.get("/users/me/xp")
def get_my_xp(principal: Principal = Depends(get_current_principal)) -> dict:
    return xp.describe(principal.username)


@router.get("/users/xp/leaderboard")
def get_leaderboard(limit: int = Query(default=10, ge=1, le=xp.LEADERBOARD_MAX)) -> list[dict]:
    return xp.leaderboard(limit)


@router.get("/users/me/achievements")
def get_my_achievements(principal: Principal = Depends(get_current_principal)) -> dict:
    return achievements.describe(principal.username)


@router.get("/users/{username}/achievements")
def get_user_achievements(username: str = Path(min_length=1, max_length=64)) -> dict:
    """Achievements are public to signed-in users, like the leaderboard."""
    return achievements.describe(username)
