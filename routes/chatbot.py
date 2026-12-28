"""A small, deterministic command helper for the game library."""

import sqlite3
from collections.abc import Sequence
from contextlib import closing
from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator

from backend.auth.auth import Principal, get_current_principal
from backend.database.database import get_connection
from backend.gamification import xp

router = APIRouter(prefix="/chatbot", tags=["chatbot"])

COMMANDS = (
    "help",
    "time",
    "date",
    "hello",
    "intro",
    "initmsg",
    "gameslist",
    "gamesrelease",
    "collection",
    "rank",
    "xp",
    "myfavoritegames",
    "gameswishlist",
    "searchgames",
)
LIST_LIMIT = 10
PERSONAL_LIST_LIMIT = 20


class ChatbotCommand(BaseModel):
    message: str = Field(min_length=1, max_length=256)

    @field_validator("message")
    @classmethod
    def trim_message(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Enter a command.")
        return value


class ChatbotReply(BaseModel):
    command: str
    reply: str


def _format_games(rows: Sequence[sqlite3.Row], total: int, heading: str) -> str:
    if not total:
        return f"{heading}\nNo games found."
    lines = [f"{heading} ({total}):"]
    lines.extend(
        f"- {row['title']} ({row['release_year']})"
        if row["release_year"]
        else f"- {row['title']}"
        for row in rows
    )
    if total > len(rows):
        lines.append(f"...and {total - len(rows)} more.")
    return "\n".join(lines)


def _personal_games(
    username: str, list_name: Literal["favorites", "wishlist"]
) -> tuple[list[sqlite3.Row], int]:
    table, order = {
        "favorites": (
            "user_favorite_games",
            "owned.position, game.title COLLATE NOCASE",
        ),
        "wishlist": (
            "user_wishlist_games",
            "owned.added_at, game.title COLLATE NOCASE",
        ),
    }[list_name]
    with closing(get_connection()) as connection:
        total = connection.execute(
            f"SELECT COUNT(*) FROM {table} WHERE username = ?",
            (username,),
        ).fetchone()[0]
        rows = connection.execute(
            f"""
            SELECT game.title, game.release_year
            FROM {table} AS owned JOIN games AS game ON game.id = owned.game_id
            WHERE owned.username = ?
            ORDER BY {order} LIMIT ?
            """,  # table and order are selected from fixed internal values
            (username, PERSONAL_LIST_LIMIT),
        ).fetchall()
    return rows, total


def _library_games() -> tuple[list[sqlite3.Row], int]:
    with closing(get_connection()) as connection:
        total = connection.execute("SELECT COUNT(*) FROM games").fetchone()[0]
        rows = connection.execute(
            """
            SELECT title, release_year FROM games
            ORDER BY title COLLATE NOCASE LIMIT ?
            """,
            (LIST_LIMIT,),
        ).fetchall()
    return rows, total


def _upcoming_games() -> tuple[list[sqlite3.Row], int]:
    today = date.today().isoformat()
    year = date.today().year
    with closing(get_connection()) as connection:
        rows = connection.execute(
            """
            SELECT title, release_year
            FROM games
            WHERE release_date >= ?
               OR (NULLIF(release_date, '') IS NULL AND release_year >= ?)
            ORDER BY
                COALESCE(NULLIF(release_date, ''), printf('%04d-01-01', release_year)),
                title COLLATE NOCASE
            LIMIT ?
            """,
            (today, year, LIST_LIMIT),
        ).fetchall()
        total = connection.execute(
            """
            SELECT COUNT(*)
            FROM games
            WHERE release_date >= ?
               OR (NULLIF(release_date, '') IS NULL AND release_year >= ?)
            """,
            (today, year),
        ).fetchone()[0]
    return rows, total


def _search_games(query: str) -> tuple[list[sqlite3.Row], int]:
    escaped = query.replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_")
    pattern = f"%{escaped}%"
    with closing(get_connection()) as connection:
        total = connection.execute(
            "SELECT COUNT(*) FROM games WHERE title COLLATE NOCASE LIKE ? ESCAPE ?",
            (pattern, "\\"),
        ).fetchone()[0]
        rows = connection.execute(
            """
            SELECT title, genre, release_year, release_date, platforms, description,
                   developer_name, publisher_name
            FROM games
            WHERE title COLLATE NOCASE LIKE ? ESCAPE ?
            ORDER BY title COLLATE NOCASE LIMIT ?
            """,
            (pattern, "\\", LIST_LIMIT),
        ).fetchall()
    return rows, total


def _format_game_search_results(
    rows: Sequence[sqlite3.Row], total: int, query: str
) -> str:
    heading = f'Search results for "{query}"'
    if not total:
        return f"{heading}\nNo games found."

    lines = [f"{heading} ({total}):"]
    for row in rows:
        lines.append(f"- {row['title']}")
        for label, value in (
            ("Genre", row["genre"]),
            ("Release date", row["release_date"] or row["release_year"]),
            ("Platforms", row["platforms"]),
            ("Description", row["description"]),
            ("Developer", row["developer_name"]),
            ("Publisher", row["publisher_name"]),
        ):
            if value:
                lines.append(f"  {label}: {value}")
    if total > len(rows):
        lines.append(f"...and {total - len(rows)} more.")
    return "\n".join(lines)


def execute_command(message: str, principal: Principal) -> ChatbotReply:
    parts = message.split(maxsplit=1)
    command = parts[0].casefold().removeprefix("/")
    argument = parts[1].strip() if len(parts) > 1 else ""

    if command == "help":
        reply = "Available commands:\n" + "\n".join(f"- {name}" for name in COMMANDS)
        reply += "\nUse searchgames followed by a title to search the library."
    elif command == "time":
        time_now = datetime.now().astimezone().strftime("%H:%M:%S %Z").strip()
        reply = f"Server time: {time_now}"
    elif command == "date":
        reply = f"Server date: {date.today().isoformat()}"
    elif command == "hello":
        reply = f"Hello, {principal.username}!"
    elif command == "intro":
        reply = (
            "I am a simple command helper for the game library. You can ask me about the games in the library, "
            "their release dates, or your personal collection."
        )
    elif command == "initmsg":
        reply = f"Hi! Type help to see what I can do."
    elif command == "gameslist":
        games, total = _library_games()
        reply = _format_games(games, total, "Games in the library")
    elif command == "gamesrelease":
        games, total = _upcoming_games()
        reply = _format_games(games, total, "Upcoming releases in the library")
    elif command == "collection":
        _, favorites = _personal_games(principal.username, "favorites")
        _, wishlist = _personal_games(principal.username, "wishlist")
        reply = (
            f"Your saved collection has {favorites} favorite "
            f"{'game' if favorites == 1 else 'games'} and {wishlist} wishlisted "
            f"{'game' if wishlist == 1 else 'games'}."
        )
    elif command == "rank":
        summary = xp.describe(principal.username)
        reply = f"Your rank is {summary['rank']} (level {summary['level']})."
    elif command == "xp":
        summary = xp.describe(principal.username)
        reply = (
            f"You have {summary['xp']} XP, level {summary['level']} "
            f"({summary['progress']}% progress to the next level)."
        )
    elif command == "myfavoritegames":
        games, total = _personal_games(principal.username, "favorites")
        reply = _format_games(games, total, "Your favorite games")
    elif command == "gameswishlist":
        games, total = _personal_games(principal.username, "wishlist")
        reply = _format_games(games, total, "Your wishlist")
    elif command == "searchgames":
        if not argument:
            reply = "Usage: searchgames <title>"
        else:
            games, total = _search_games(argument)
            reply = _format_game_search_results(games, total, argument)
    else:
        reply = "I don't recognize that command. Type help to see available commands."

    return ChatbotReply(command=command, reply=reply)


@router.post("/command", response_model=ChatbotReply)
def run_chatbot_command(
    body: ChatbotCommand,
    principal: Principal = Depends(get_current_principal),
) -> ChatbotReply:
    return execute_command(body.message, principal)
