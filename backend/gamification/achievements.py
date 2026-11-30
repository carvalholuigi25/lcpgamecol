"""One-off milestone achievements ("First review", "Level 10", ...).

They are worked out from the XP event log (user_xp_events), so nothing new is stored and
milestones reached before this module existed count too. An achievement unlocks when a
user has done an action N times, or has reached a level. xp.award() calls
newly_unlocked() so the user gets a notification the moment one unlocks.
"""

from contextlib import closing
from dataclasses import dataclass

from backend.database.database import get_connection

BRONZE, SILVER, GOLD, PLATINUM = "bronze", "silver", "gold", "platinum"


@dataclass(frozen=True)
class Achievement:
    key: str
    title: str
    description: str
    icon: str
    tier: str
    target: int
    # Exactly one of these: count XP events of this action, or reach this level.
    action: str | None = None
    level: int | None = None


ACHIEVEMENTS = (
    Achievement("welcome", "Welcome aboard", "Visit the library for the first time.", "👋", BRONZE, 1, action="daily_visit"),
    Achievement("regular", "Regular", "Visit the library on 7 different days.", "📅", SILVER, 7, action="daily_visit"),
    Achievement("devoted", "Devoted", "Visit the library on 30 different days.", "🔥", GOLD, 30, action="daily_visit"),
    Achievement("first_review", "First review", "Review a game.", "✍️", BRONZE, 1, action="review"),
    Achievement("critic", "Critic", "Review 10 games.", "📝", SILVER, 10, action="review"),
    Achievement("top_critic", "Top critic", "Review 25 games.", "🏆", GOLD, 25, action="review"),
    Achievement("first_comment", "Ice breaker", "Comment on a game.", "💬", BRONZE, 1, action="comment"),
    Achievement("conversationalist", "Conversationalist", "Comment 25 times.", "🗣️", SILVER, 25, action="comment"),
    Achievement("wishful", "Wishful thinking", "Add a game to your wishlist.", "🔖", BRONZE, 1, action="wishlist"),
    Achievement("collector", "Collector", "Add 10 games to your wishlist.", "📚", SILVER, 10, action="wishlist"),
    Achievement("fan", "Fan", "Pick a favorite game.", "♥", BRONZE, 1, action="favorite"),
    Achievement("superfan", "Superfan", "Pick 10 favorite games.", "💖", SILVER, 10, action="favorite"),
    Achievement("voice", "Your voice matters", "Send feedback.", "📣", BRONZE, 1, action="feedback"),
    Achievement("make_it_yours", "Make it yours", "Complete your profile.", "🎨", BRONZE, 1, action="profile"),
    Achievement("locked_down", "Locked down", "Turn on two-step sign-in.", "🛡️", SILVER, 1, action="two_factor"),
    Achievement("passwordless", "Passwordless", "Add a passkey.", "🔑", SILVER, 1, action="passkey"),
    Achievement("rising_star", "Rising star", "Reach level 5.", "⭐", SILVER, 5, level=5),
    Achievement("veteran", "Seasoned player", "Reach level 10.", "🌟", GOLD, 10, level=10),
    Achievement("elite", "Elite", "Reach level 25.", "💎", PLATINUM, 25, level=25),
    Achievement("legend", "Living legend", "Reach level 50.", "👑", PLATINUM, 50, level=50),
)


def _events(connection, username: str):
    return connection.execute(
        "SELECT action, xp, created_at FROM user_xp_events WHERE username = ? ORDER BY id",
        (username,),
    ).fetchall()


def describe(username: str) -> dict:
    """Every achievement with the user's progress and, once unlocked, when."""
    from backend.gamification import xp  # xp imports this module

    with closing(get_connection()) as connection:
        events = _events(connection, username)

    counts: dict[str, int] = {}
    total = 0
    unlocked_at: dict[str, str] = {}
    for event in events:
        counts[event["action"]] = counts.get(event["action"], 0) + 1
        total += event["xp"]
        level = xp.level_for(total)
        for achievement in ACHIEVEMENTS:
            if achievement.key in unlocked_at:
                continue
            reached = (
                counts.get(achievement.action, 0) >= achievement.target
                if achievement.action
                else level >= achievement.target
            )
            if reached:
                unlocked_at[achievement.key] = event["created_at"]

    level = xp.level_for(total)
    items = []
    for achievement in ACHIEVEMENTS:
        current = counts.get(achievement.action, 0) if achievement.action else level
        items.append(
            {
                "key": achievement.key,
                "title": achievement.title,
                "description": achievement.description,
                "icon": achievement.icon,
                "tier": achievement.tier,
                "target": achievement.target,
                "progress": min(current, achievement.target),
                "unlocked": achievement.key in unlocked_at,
                "unlocked_at": unlocked_at.get(achievement.key),
            }
        )
    return {
        "items": items,
        "unlocked": len(unlocked_at),
        "total": len(ACHIEVEMENTS),
    }


def newly_unlocked(action: str, action_count: int, level_before: int, level_after: int) -> list[Achievement]:
    """Achievements that the XP event just saved unlocked."""
    return [
        achievement
        for achievement in ACHIEVEMENTS
        if (achievement.action == action and achievement.target == action_count)
        or (achievement.level is not None and level_before < achievement.level <= level_after)
    ]
