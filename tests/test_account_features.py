"""Registration details, admin sign-in/registration switches, app social sign-in,
passkey endpoints and achievements."""

from datetime import date
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient

import backend.auth.auth as auth
import backend.database.database as database
from backend.auth import oauth, passkeys, two_factor
from helpers import rate_limiter
from main import app

GAME = {"title": "Celeste", "genre": "Platformer", "platforms": "PC", "release_year": 2018}
PASSWORD = "a-Long-and-unusual-passphrase-42"


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(database, "DATABASE_PATH", tmp_path / "test.db")
    auth._login_attempts.clear()
    auth._registrations.clear()
    database.initialize_database()
    with TestClient(app) as test_client:
        rate_limiter(app).requests.clear()
        yield test_client


def sign_in(client, username, password):
    response = client.post("/auth/token", data={"username": username, "password": password})
    assert response.status_code == 200, response.text
    client.cookies.clear()
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture()
def admin_headers(client):
    return sign_in(client, "admin", "1234")


@pytest.fixture()
def viewer_headers(client, monkeypatch):
    monkeypatch.setitem(auth.AUTH_USERS, "viewer", ("viewer-pass", auth.ROLE_VIEWER))
    return sign_in(client, "viewer", "viewer-pass")


def years_ago(years: int) -> str:
    today = date.today()
    return today.replace(year=today.year - years, day=min(today.day, 28)).isoformat()


# --- registration details -------------------------------------------------------------


def test_registration_saves_email_gender_and_birth_date(client):
    body = {
        "username": "newbie",
        "password": PASSWORD,
        "email": "Newbie@Example.com",
        "gender": "non_binary",
        "birth_date": years_ago(20),
    }
    assert client.post("/auth/register", json=body).status_code == 201
    headers = sign_in(client, "newbie", PASSWORD)
    profile = client.get("/users/me/profile", headers=headers).json()
    assert (profile["email"], profile["gender"], profile["birth_date"]) == (
        "newbie@example.com",
        "non_binary",
        years_ago(20),
    )


def test_registration_details_stay_optional(client):
    assert client.post("/auth/register", json={"username": "plain", "password": PASSWORD}).status_code == 201


@pytest.mark.parametrize(
    "details",
    [
        {"gender": "robot"},
        {"email": "not-an-email"},
        {"birth_date": years_ago(5)},
        {"birth_date": "2999-01-01"},
    ],
)
def test_registration_rejects_bad_details(client, details):
    body = {"username": "someone", "password": PASSWORD, **details}
    assert client.post("/auth/register", json=body).status_code == 422


# --- admin switches -------------------------------------------------------------------


def test_account_settings_are_admin_only(client, viewer_headers):
    assert client.get("/admin/account-settings", headers=viewer_headers).status_code == 403
    assert client.put("/admin/account-settings", json={"sign_in_enabled": False}, headers=viewer_headers).status_code == 403


def test_closing_registration(client, admin_headers):
    assert client.get("/auth/settings").json() == {"registration_open": True, "sign_in_enabled": True}
    saved = client.put("/admin/account-settings", json={"registration_enabled": False}, headers=admin_headers).json()
    assert saved["registration_enabled"] is False and saved["updated_by"] == "admin"
    assert client.get("/auth/settings").json()["registration_open"] is False
    assert client.post("/auth/register", json={"username": "late", "password": PASSWORD}).status_code == 403


def test_closing_sign_in_keeps_admins_in(client, admin_headers, monkeypatch):
    monkeypatch.setitem(auth.AUTH_USERS, "viewer", ("viewer-pass", auth.ROLE_VIEWER))
    client.put("/admin/account-settings", json={"sign_in_enabled": False}, headers=admin_headers)
    refused = client.post("/auth/token", data={"username": "viewer", "password": "viewer-pass"})
    assert refused.status_code == 403
    assert client.post("/auth/token", data={"username": "admin", "password": "1234"}).status_code == 200


def test_server_switch_still_wins(client, admin_headers, monkeypatch):
    monkeypatch.setattr(auth, "REGISTRATION_ENABLED", False)
    status = client.put("/admin/account-settings", json={"registration_enabled": True}, headers=admin_headers).json()
    assert status["registration_open"] is False and status["registration_locked_by_server"] is True


# --- social sign-in for the app -------------------------------------------------------


@pytest.mark.parametrize(
    ("uri", "allowed"),
    [
        ("lcpgamecol://oauth", True),
        ("http://localhost:8081/oauth", True),
        ("https://evil.example/oauth", False),
        ("javascript:alert(1)", False),
        ("lcpgamecol://oauth\r\nX: y", False),
    ],
)
def test_app_redirects_are_limited(uri, allowed):
    assert oauth.app_redirect_allowed(uri) is allowed


def test_expo_go_redirect_only_in_development(monkeypatch):
    monkeypatch.setattr(two_factor, "DEV_MODE", False)
    assert oauth.app_redirect_allowed("exp://192.168.1.2:8081/--/oauth") is False
    monkeypatch.setattr(two_factor, "DEV_MODE", True)
    assert oauth.app_redirect_allowed("exp://192.168.1.2:8081/--/oauth") is True


def test_app_code_exchanges_once_for_tokens(client, monkeypatch):
    monkeypatch.setitem(auth.AUTH_USERS, "viewer", ("viewer-pass", auth.ROLE_VIEWER))
    code = oauth.create_app_code({"username": "viewer", "role": auth.ROLE_VIEWER})
    first = client.post("/auth/oauth/exchange", json={"code": code})
    assert first.status_code == 200 and first.json()["access_token"]
    assert client.post("/auth/oauth/exchange", json={"code": code}).status_code == 400


def test_app_redirect_url_adds_the_code():
    url = oauth.app_redirect_url("lcpgamecol://oauth", code="abc")
    assert parse_qs(urlsplit(url).query) == {"code": ["abc"]}


def test_unknown_app_redirect_is_refused(client, monkeypatch):
    monkeypatch.setattr(oauth, "get_client", lambda provider: object())
    response = client.get("/auth/oauth/google", params={"app_redirect": "https://evil.example/"}, follow_redirects=False)
    assert response.status_code == 400


# --- passkeys -------------------------------------------------------------------------


def test_passkey_registration_options(client, viewer_headers):
    assert client.post("/users/me/passkeys/options").status_code == 401
    started = client.post("/users/me/passkeys/options", headers=viewer_headers).json()
    assert started["state"]
    assert started["options"]["rp"]["id"] == passkeys.RP_ID
    assert started["options"]["authenticatorSelection"]["residentKey"] == "required"
    assert client.get("/users/me/passkeys", headers=viewer_headers).json()["items"] == []


def test_passkey_states_work_once(client, viewer_headers):
    state = client.post("/users/me/passkeys/options", headers=viewer_headers).json()["state"]
    bogus = {"id": "abc", "rawId": "abc", "type": "public-key", "response": {}}
    first = client.post("/users/me/passkeys", json={"state": state, "credential": bogus}, headers=viewer_headers)
    assert first.status_code == 400 and "verified" in first.json()["detail"]
    again = client.post("/users/me/passkeys", json={"state": state, "credential": bogus}, headers=viewer_headers)
    assert "expired" in again.json()["detail"]


def test_passkey_sign_in_rejects_unknown_credentials(client):
    started = client.post("/auth/passkey/options").json()
    assert started["options"]["rpId"] == passkeys.RP_ID
    assert "allowCredentials" not in started["options"] or not started["options"]["allowCredentials"]
    bogus = {"id": "not-a-saved-passkey", "rawId": "x", "type": "public-key", "response": {}}
    response = client.post("/auth/passkey/verify", json={"state": started["state"], "credential": bogus})
    assert response.status_code == 400 and "not linked" in response.json()["detail"]


def test_removing_an_unknown_passkey(client, viewer_headers):
    assert client.delete("/users/me/passkeys/nope", headers=viewer_headers).status_code == 404


# --- achievements ---------------------------------------------------------------------


def test_first_review_unlocks_an_achievement(client, admin_headers, viewer_headers):
    game_id = client.post("/games", json=GAME, headers=admin_headers).json()["id"]
    client.put(f"/games/{game_id}/reviews/mine", json={"rating": 5}, headers=viewer_headers)

    mine = client.get("/users/me/achievements", headers=viewer_headers).json()
    by_key = {item["key"]: item for item in mine["items"]}
    assert by_key["first_review"]["unlocked"] and by_key["first_review"]["unlocked_at"]
    assert (by_key["critic"]["progress"], by_key["critic"]["target"], by_key["critic"]["unlocked"]) == (1, 10, False)
    assert mine["total"] == len(mine["items"])

    public = client.get("/users/viewer/achievements", headers=admin_headers).json()
    assert public["unlocked"] == mine["unlocked"]

    titles = [item["title"] for item in client.get("/notifications", headers=viewer_headers).json()["items"]]
    assert "Achievement unlocked: First review" in titles
