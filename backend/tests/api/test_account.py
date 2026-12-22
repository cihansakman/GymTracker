import asyncio
from datetime import timedelta

import pytest
from sqlalchemy import func
from sqlmodel import SQLModel, select

from app.core.db import SessionLocal
from app.models import (
    BodyMeasurement,
    Exercise,
    FavoriteExercise,
    InviteCode,
    Routine,
    RoutineCategory,
    RoutineExercise,
    User,
    utcnow,
)

from .conftest import PASSWORD, log_sessions, make_user

NEW_PASSWORD = "a better password"


async def test_profile(client, alice):
    async def patch(body: dict) -> dict:
        response = await client.patch("/auth/me", json=body, headers=alice.headers)
        assert response.status_code == 200, response.text
        return response.json()

    today = utcnow().date().isoformat()
    changed = await patch(
        {"name": " Al ", "height_cm": 181.5, "target_weight_kg": 82.25, "weekly_goal": 4}
    )
    assert changed == {
        "id": alice.id,
        "email": alice.email,
        "name": "Al",
        "is_admin": False,
        "height_cm": 181.5,
        "phase": None,
        "phase_started_on": None,
        "target_weight_kg": 82.25,
        "weekly_goal": 4,
        "theme": "crimson",
    }
    assert (await patch({"theme": "ocean"}))["theme"] == "ocean"
    assert (await patch({"phase": "bulk"}))["phase_started_on"] == today
    assert (await patch({"phase_started_on": "2026-01-05"}))["phase"] == "bulk"
    # The same phase again keeps its start; another one starts today, or as given.
    assert (await patch({"phase": "bulk"}))["phase_started_on"] == "2026-01-05"
    assert (await patch({"phase": "cut"}))["phase_started_on"] == today
    given = await patch({"phase": "maintain", "phase_started_on": "2026-02-01"})
    assert given["phase_started_on"] == "2026-02-01"
    cleared = await patch({"phase": None, "height_cm": None, "target_weight_kg": None})
    assert cleared["phase_started_on"] is None and cleared["theme"] == "ocean"
    assert cleared["height_cm"] is None and cleared["target_weight_kg"] is None
    assert (await client.get("/auth/me", headers=alice.headers)).json() == cleared


@pytest.mark.parametrize(
    "body",
    [
        {"name": None},
        {"name": " "},
        {"weekly_goal": None},
        {"weekly_goal": 0},
        {"weekly_goal": 8},
        {"theme": None},
        {"theme": "neon"},
        {"height_cm": 99},
        {"height_cm": 251},
        {"target_weight_kg": 29},
        {"target_weight_kg": 301},
        {"phase": "shred"},
        {"phase_started_on": "2026-01-01"},  # without a phase
    ],
)
async def test_profile_validation(client, alice, body):
    response = await client.patch("/auth/me", json=body, headers=alice.headers)
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", next(iter(body))]


async def login(client, email: str, password: str) -> int:
    body = {"email": email, "password": password}
    return (await client.post("/auth/login", json=body)).status_code


async def test_change_password_signs_out_other_devices(client, alice):
    body = {"current_password": "wrong", "new_password": NEW_PASSWORD}
    response = await client.put("/auth/password", json=body, headers=alice.headers)
    assert response.status_code == 400
    assert (await client.get("/auth/me", headers=alice.headers)).status_code == 200

    body["current_password"] = PASSWORD
    short = body | {"new_password": "short"}
    response = await client.put("/auth/password", json=short, headers=alice.headers)
    assert response.status_code == 422
    response = await client.put("/auth/password", json=body, headers=alice.headers)
    assert response.status_code == 200
    assert response.json()["user"]["email"] == alice.email
    assert (await client.get("/auth/me", headers=alice.headers)).status_code == 401
    fresh = {"Authorization": f"Bearer {response.json()['access_token']}"}
    assert (await client.get("/auth/me", headers=fresh)).status_code == 200
    assert await login(client, alice.email, PASSWORD) == 401
    assert await login(client, alice.email, NEW_PASSWORD) == 200


async def test_concurrent_password_changes_apply_once(client, alice):
    responses = await asyncio.gather(
        *(
            client.put(
                "/auth/password",
                json={"current_password": PASSWORD, "new_password": f"{NEW_PASSWORD} {n}"},
                headers=alice.headers,
            )
            for n in range(3)
        )
    )
    codes = sorted(r.status_code for r in responses)
    # A loser fails on the changed password, or already on its outdated token.
    assert codes[0] == 200 and set(codes[1:]) <= {400, 401}


async def test_password_change_is_rate_limited(client, alice):
    body = {"current_password": "wrong", "new_password": NEW_PASSWORD}
    codes = [
        (await client.put("/auth/password", json=body, headers=alice.headers)).status_code
        for _ in range(11)
    ]
    assert codes == [400] * 10 + [429]


async def test_admin_lists_users(client, admin, alice):
    today = utcnow().date()
    await log_sessions(alice.id, [(today - timedelta(days=3), {}), (today, {})])
    response = await client.get("/admin/users", headers=admin.headers)
    listed = response.json()
    assert [(u["id"], u["sessions"], u["last_session_date"]) for u in listed] == [
        (admin.id, 0, None),
        (alice.id, 2, today.isoformat()),
    ]
    assert set(listed[0]) == {
        "id", "email", "name", "is_admin", "created_at", "sessions", "last_session_date",
    }  # fmt: skip


async def test_admin_resets_a_password(client, admin, alice):
    path = f"/admin/users/{alice.id}/password"
    body = {"new_password": NEW_PASSWORD}
    assert (await client.put(path, json=body, headers=admin.headers)).status_code == 204
    assert (await client.get("/auth/me", headers=alice.headers)).status_code == 401
    assert await login(client, alice.email, PASSWORD) == 401
    assert await login(client, alice.email, NEW_PASSWORD) == 200
    missing = await client.put("/admin/users/9999/password", json=body, headers=admin.headers)
    assert missing.status_code == 404


async def table_sizes() -> dict[str, int]:
    async with SessionLocal() as db:
        return {
            table.name: (await db.exec(select(func.count()).select_from(table))).one()
            for table in SQLModel.metadata.sorted_tables
        }


async def test_delete_user_removes_everything_they_own(client, admin, bob, exercises, categories):
    async def fill(user_id: int) -> None:
        async with SessionLocal() as db:
            own = Exercise(name="Own", user_id=user_id, tracking_type="weight_reps")
            db.add(own)
            await db.flush()
            for exercise_id in (own.id, exercises["Plank"]):
                db.add(FavoriteExercise(user_id=user_id, exercise_id=exercise_id))
            db.add(BodyMeasurement(user_id=user_id, date=utcnow().date(), weight_kg=80))
            await db.commit()
            routine = Routine(name="Mine", user_id=user_id)
            db.add(routine)
            await db.flush()
            db.add(RoutineCategory(routine_id=routine.id, category_id=categories["chest"]))
            db.add(RoutineExercise(routine_id=routine.id, exercise_id=own.id, position=1))
            await db.commit()
        sets = [{"weight_kg": 50, "reps": 5}]
        await log_sessions(user_id, [(utcnow().date(), {own.id: sets})])

    await fill(bob.id)
    before = await table_sizes()

    # Alice was once an admin: she has issued an invite, and used one herself.
    alice = await make_user("alice@example.com")
    await fill(alice.id)
    async with SessionLocal() as db:
        used = {"used_at": utcnow(), "used_by": alice.id}
        db.add(InviteCode(code="USED", email=alice.email, created_by=admin.id, **used))
        db.add(InviteCode(code="ISSUED", email="x@example.com", created_by=alice.id))
        await db.commit()

    path = f"/admin/users/{alice.id}"
    assert (await client.delete(path, headers=admin.headers)).status_code == 204
    assert (await client.delete(path, headers=admin.headers)).status_code == 404
    assert (await client.get("/auth/me", headers=alice.headers)).status_code == 401
    assert await table_sizes() == before | {"invite_codes": 2}
    async with SessionLocal() as db:
        invites = {i.code: i for i in await db.exec(select(InviteCode))}
        assert (await db.exec(select(User.id).order_by(User.id))).all() == [admin.id, bob.id]
    assert invites["USED"].used_by is None and invites["USED"].used_at is not None
    assert invites["ISSUED"].created_by == admin.id


async def test_admins_cannot_be_deleted(client, admin):
    other = await make_user("other@example.com", is_admin=True)
    for account in (admin, other):
        response = await client.delete(f"/admin/users/{account.id}", headers=admin.headers)
        assert response.status_code == 400
