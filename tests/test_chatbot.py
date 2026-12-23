import pytest
from fastapi.testclient import TestClient

import backend.auth.auth as auth
import backend.database.database as database
from helpers import rate_limiter
from main import app


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DATABASE_PATH", tmp_path / "test.db")
    auth._login_attempts.clear()
    database.initialize_database()
    with TestClient(app) as test_client:
        rate_limiter(app).requests.clear()
        yield test_client


def sign_in(client, username="admin", password="1234"):
    response = client.post(
        "/auth/token", data={"username": username, "password": password}
    )
    assert response.status_code == 200
    client.cookies.clear()
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture()
def library(client):
    headers = sign_in(client)
    games = [
        {
            "title": "Celeste",
            "genre": "Platformer",
            "release_year": 2018,
            "release_date": "2018-01-25",
            "description": "A challenging platforming adventure.",
            "platforms": "PC",
            "developer_name": "Maddy Makes Games",
        },
        {
            "title": "Upcoming Quest",
            "genre": "Adventure",
            "release_year": 2099,
            "release_date": "2099-06-01",
        },
    ]
    ids = [
        client.post("/games", json=game, headers=headers).json()["id"]
        for game in games
    ]
    client.put(f"/games/{ids[0]}/favorite", headers=headers)
    client.put(f"/games/{ids[0]}/wishlist", headers=headers)
    return headers


def command(client, headers, message):
    return client.post("/chatbot/command", json={"message": message}, headers=headers)


def test_web_chatbot_page_is_registered(client):
    response = client.get("/chatbot")

    assert response.status_code == 200
    assert (
        'data-modules="core/loading core/i18n core/language_flags core/preferences '
        'core/sidebar chatbot"'
    ) in response.text
    assert 'class="chatbot-avatar" role="img" aria-label="Helper avatar"' in response.text


def test_chatbot_commands_use_library_and_user_data(client, library):
    help_reply = command(client, library, "help").json()["reply"]
    for name in (
        "help",
        "time",
        "date",
        "hello",
        "gameslist",
        "gamesrelease",
        "collection",
        "rank",
        "xp",
        "myfavoritegames",
        "gameswishlist",
        "searchgames",
    ):
        assert f"- {name}" in help_reply
    assert command(client, library, "hello").json()["reply"] == "Hello, admin!"
    assert command(client, library, "date").json()["reply"].startswith("Server date: ")
    assert command(client, library, "time").json()["reply"].startswith("Server time: ")
    assert "Celeste" in command(client, library, "gameslist").json()["reply"]
    assert "Upcoming Quest" in command(client, library, "gamesrelease").json()["reply"]
    assert "1 favorite game and 1 wishlisted game" in command(
        client, library, "collection"
    ).json()["reply"]
    assert "Rookie" in command(client, library, "rank").json()["reply"]
    assert "15 XP" in command(client, library, "xp").json()["reply"]
    assert "Celeste" in command(client, library, "myfavoritegames").json()["reply"]
    assert "Celeste" in command(client, library, "gameswishlist").json()["reply"]
    search_reply = command(client, library, "searchgames CELESTE").json()["reply"]
    assert "- Celeste" in search_reply
    assert "Genre: Platformer" in search_reply
    assert "Release date: 2018-01-25" in search_reply
    assert "Platforms: PC" in search_reply
    assert "Description: A challenging platforming adventure." in search_reply
    assert "Developer: Maddy Makes Games" in search_reply


def test_chatbot_search_requires_a_term_and_treats_wildcards_literally(client, library):
    assert (
        command(client, library, "searchgames").json()["reply"]
        == "Usage: searchgames <title>"
    )
    assert "No games found" in command(client, library, "searchgames %").json()["reply"]
    assert "don't recognize" in command(client, library, "notacommand").json()["reply"]


def test_chatbot_is_authenticated_and_rejects_blank_commands(client):
    assert client.post("/chatbot/command", json={"message": "help"}).status_code == 401
    headers = sign_in(client)
    assert (
        client.post(
            "/chatbot/command", json={"message": "   "}, headers=headers
        ).status_code
        == 422
    )
