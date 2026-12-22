import asyncio

import jwt
import pytest
from httpx import ASGITransport, AsyncClient
from sqlmodel import select

from app.core.config import settings
from app.core.db import SessionLocal
from app.main import app
from app.models import InviteCode, User

from .conftest import PASSWORD, make_user


@pytest.fixture
def invite(client, admin):
    async def _invite(email: str) -> dict:
        response = await client.post("/admin/invites", json={"email": email}, headers=admin.headers)
        assert response.status_code == 201, response.text
        return response.json()

    return _invite


def signup_body(email: str, code: str, **changes) -> dict:
    return {"email": email, "name": "New", "password": PASSWORD, "invite_code": code} | changes


async def test_health(client):
    response = await client.get("/health")
    assert (response.status_code, response.json()) == (200, {"status": "ok"})


async def test_signup_then_login(client, invite, admin):
    code = (await invite("New@Example.com"))["code"]
    # The email's case and the code's case and surrounding space do not matter.
    body = signup_body("NEW@example.com", f" {code.lower()} ")
    response = await client.post("/auth/signup", json=body)
    assert response.status_code == 201
    data = response.json()
    assert data["token_type"] == "bearer"
    assert data["user"] == {
        "id": data["user"]["id"],
        "email": "new@example.com",
        "name": "New",
        "is_admin": False,
        "height_cm": None,
        "phase": None,
        "phase_started_on": None,
        "target_weight_kg": None,
        "weekly_goal": 3,
        "theme": "crimson",
    }
    headers = {"Authorization": f"Bearer {data['access_token']}"}
    assert (await client.get("/auth/me", headers=headers)).json() == data["user"]

    login = {"email": "New@example.com", "password": PASSWORD}
    response = await client.post("/auth/login", json=login)
    assert response.status_code == 200
    assert response.json()["user"] == data["user"]

    async with SessionLocal() as db:
        used = (await db.exec(select(InviteCode))).one()
    assert used.used_by == data["user"]["id"] and used.used_at is not None


async def test_bad_invites_look_the_same(client, invite):
    code = (await invite("a@example.com"))["code"]
    wrong_email = await client.post("/auth/signup", json=signup_body("b@example.com", code))
    unknown = await client.post("/auth/signup", json=signup_body("b@example.com", "NOPE"))
    ok = await client.post("/auth/signup", json=signup_body("a@example.com", code))
    reused = await client.post("/auth/signup", json=signup_body("a@example.com", code))
    assert ok.status_code == 201
    for response in (wrong_email, unknown, reused):
        assert response.status_code == 403
        assert response.json() == unknown.json()


async def test_signup_with_registered_email_keeps_the_invite(client, invite):
    code = (await invite("late@example.com"))["code"]
    await make_user("late@example.com")
    response = await client.post("/auth/signup", json=signup_body("late@example.com", code))
    assert response.status_code == 409
    async with SessionLocal() as db:
        assert (await db.exec(select(InviteCode.used_at))).one() is None


async def test_concurrent_signups_claim_an_invite_once(client, invite):
    code = (await invite("race@example.com"))["code"]
    body = signup_body("race@example.com", code)
    responses = await asyncio.gather(*(client.post("/auth/signup", json=body) for _ in range(5)))
    assert sorted(r.status_code for r in responses) == [201, 403, 403, 403, 403]
    async with SessionLocal() as db:
        users = (await db.exec(select(User).where(User.email == "race@example.com"))).all()
    assert len(users) == 1


@pytest.mark.parametrize(
    "changes",
    [
        {"password": "short"},
        {"password": "é" * 37},  # 74 bytes
        {"password": "with\x00null"},
        {"email": "not-an-email"},
        {"name": "   "},
        {"name": "a\x00b"},
        {"invite_code": "a\x00b"},
    ],
)
async def test_signup_validation(client, changes):
    response = await client.post("/auth/signup", json=signup_body("a@example.com", "X") | changes)
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"][0] == "body"


async def test_validation_errors_do_not_echo_the_password(client):
    body = {"email": "a@example.com", "password": "my secret"}
    response = await client.post("/auth/signup", json=body)
    assert response.status_code == 422
    assert "my secret" not in response.text


async def test_password_of_72_bytes_works(client, invite):
    code = (await invite("long@example.com"))["code"]
    body = signup_body("long@example.com", code, password="p" * 72)
    assert (await client.post("/auth/signup", json=body)).status_code == 201
    for password, expected in (("p" * 72, 200), ("p" * 73, 401)):
        login = {"email": "long@example.com", "password": password}
        assert (await client.post("/auth/login", json=login)).status_code == expected


async def test_login_failures_look_the_same(client, alice):
    wrong = await client.post("/auth/login", json={"email": alice.email, "password": "nope"})
    unknown = await client.post(
        "/auth/login", json={"email": "ghost@example.com", "password": "nope"}
    )
    # The password behind the hash used for unknown emails must not work either.
    dummy = await client.post(
        "/auth/login", json={"email": "ghost@example.com", "password": "no such user"}
    )
    assert wrong.status_code == unknown.status_code == dummy.status_code == 401
    assert wrong.json() == unknown.json() == dummy.json()


@pytest.mark.parametrize("path, limit", [("/auth/login", 10), ("/auth/signup", 5)])
async def test_rate_limit_per_client(path, limit):
    body = signup_body("ghost@example.com", "NOPE")

    async def post(ip: str, times: int = 1) -> list[int]:
        transport = ASGITransport(app=app, client=(ip, 1234))
        async with AsyncClient(transport=transport, base_url="http://test/api") as http:
            return [(await http.post(path, json=body)).status_code for _ in range(times)]

    codes = await post("1.1.1.1", limit + 1)
    assert 429 not in codes[:limit] and codes[limit] == 429
    assert await post("2.2.2.2") != [429]


async def test_authentication_is_required(client, alice):
    def sign(claims: dict, secret: str = settings.jwt_secret) -> str:
        return jwt.encode(claims, secret, algorithm="HS256")

    later = 4_000_000_000
    tokens = [
        "garbage",
        sign({"sub": str(alice.id), "exp": 1}),
        sign({"sub": str(alice.id)}),
        sign({"sub": "999", "exp": later}),
        sign({"sub": "abc", "exp": later}),
        sign({"sub": str(alice.id), "exp": later, "ver": 1}),
        sign({"sub": str(alice.id), "exp": later, "ver": None}),
        sign({"sub": str(alice.id), "exp": later}, "another-secret-that-is-32-bytes-long"),
    ]
    for token in tokens:
        response = await client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 401
    # Tokens from before token_version existed still work.
    old = {"Authorization": f"Bearer {sign({'sub': str(alice.id), 'exp': later})}"}
    assert (await client.get("/auth/me", headers=old)).status_code == 200

    protected = ["/measurements", "/stats/overview?today=2026-01-01", "/stats/exercises"]
    protected += ["/auth/me", "/categories", "/exercises", "/exercises/1", "/admin/invites"]
    protected += ["/sessions/active", "/sessions/1", "/sessions?from=2026-01-01&to=2026-01-31"]
    for path in protected:
        assert (await client.get(path)).status_code == 401, path


async def test_administration_is_admin_only(client, alice):
    calls = [
        ("GET", "/invites", None),
        ("POST", "/invites", {"email": "x@example.com"}),
        ("DELETE", "/invites/1", None),
        ("GET", "/users", None),
        ("PUT", "/users/1/password", {"new_password": PASSWORD}),
        ("DELETE", "/users/1", None),
    ]
    for method, path, body in calls:
        response = await client.request(method, f"/admin{path}", json=body, headers=alice.headers)
        assert response.status_code == 403


async def test_invite_list_and_conflicts(client, admin, alice, invite):
    first = await invite("one@example.com")
    second = await invite("TWO@example.com")
    assert second["email"] == "two@example.com" and second["used_at"] is None
    assert first["code"] != second["code"]
    listed = await client.get("/admin/invites", headers=admin.headers)
    assert listed.json() == [second, first]
    for email in ("One@example.com", alice.email):
        response = await client.post("/admin/invites", json={"email": email}, headers=admin.headers)
        assert response.status_code == 409


async def test_concurrent_invites_for_one_email(client, admin):
    body = {"email": "x@example.com"}
    responses = await asyncio.gather(
        *(client.post("/admin/invites", json=body, headers=admin.headers) for _ in range(4))
    )
    assert sorted(r.status_code for r in responses) == [201, 409, 409, 409]


async def test_revoke(client, admin, invite):
    unused = await invite("one@example.com")
    path = f"/admin/invites/{unused['id']}"
    assert (await client.delete(path, headers=admin.headers)).status_code == 204
    assert (await client.delete(path, headers=admin.headers)).status_code == 404
    body = signup_body("one@example.com", unused["code"])
    assert (await client.post("/auth/signup", json=body)).status_code == 403

    used = await invite("one@example.com")
    body = signup_body("one@example.com", used["code"])
    assert (await client.post("/auth/signup", json=body)).status_code == 201
    path = f"/admin/invites/{used['id']}"
    assert (await client.delete(path, headers=admin.headers)).status_code == 409
