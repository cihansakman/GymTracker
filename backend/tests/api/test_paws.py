from datetime import timedelta

import pytest

from app.core.db import SessionLocal
from app.models import WorkoutSession, utcnow

from .conftest import log_sessions, make_user


def lift(weight: float, reps: int, **extra) -> dict:
    return {"weight_kg": weight, "reps": reps, **extra}


@pytest.fixture
def today():
    return utcnow().date()


async def get(client, account, path: str):
    response = await client.get(path, headers=account.headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_paws_everywhere(client, alice, bob, exercises, today):
    bench, run = exercises["Barbell Bench Press"], exercises["Running"]
    first = [lift(20, 12), lift(20, 10), lift(20, 8)]
    better = [lift(60, 10, is_warmup=True), lift(22.5, 10), lift(22.5, 8), lift(22.5, 8)]
    before = today - timedelta(days=7)
    await log_sessions(
        alice.id,
        [(before, {bench: first}), (today, {bench: better, run: [{"duration_s": 600}]})],
    )
    await log_sessions(bob.id, [(before, {bench: [lift(100, 10)]})])

    sessions = await get(client, alice, f"/sessions?from={before}&to={today}")
    assert [s["paws"] for s in sessions] == [0, 9]
    # Alone in the range, a session still knows what came before it
    assert [s["paws"] for s in await get(client, alice, f"/sessions?from={today}&to={today}")] == [
        9
    ]

    old, new = [await get(client, alice, f"/sessions/{s['id']}") for s in sessions]
    assert [(e["paws"], e["sets_mark"]) for e in old["exercises"]] == [(0, True)]
    assert [(e["paws"], e["sets_mark"]) for e in new["exercises"]] == [(9, False), (0, False)]

    overview = await get(client, alice, f"/stats/overview?today={today}")
    assert overview["month"]["paws"] == 9

    months = await get(client, alice, f"/stats/paws?today={today}")
    assert len(months) == (1 if before.month == today.month else 2)
    assert months[0] == {
        "month": str(today.replace(day=1)),
        "paws": 9,
        "exercises": [{"exercise_id": bench, "name": "Barbell Bench Press", "paws": 9}],
    }


async def test_no_sessions_yet(client, alice, today):
    assert await get(client, alice, f"/stats/paws?today={today}") == [
        {"month": str(today.replace(day=1)), "paws": 0, "exercises": []}
    ]
    far = await client.get(f"/stats/paws?today={today + timedelta(days=3)}", headers=alice.headers)
    assert far.status_code == 422


async def test_a_year_is_kept(client, alice, exercises, today):
    bench = exercises["Barbell Bench Press"]
    days = [today - timedelta(days=ago) for ago in (700, 360, 200, 0)]
    await log_sessions(alice.id, [(day, {bench: [lift(50, 5)]}) for day in days])
    assert len(await get(client, alice, f"/stats/paws?today={today}")) <= 12


async def test_session_keeps_its_phase(client, exercises, today, start, add):
    account = await make_user("cut@example.com", phase="cut", phase_started_on=today)
    bench = exercises["Barbell Bench Press"]
    await log_sessions(account.id, [(today - timedelta(days=3), {bench: [lift(50, 5)]})])
    session = await start(account)
    path = f"/sessions/{session['id']}"
    headers = account.headers
    entry = await client.post(f"{path}/exercises", json={"exercise_id": bench}, headers=headers)
    assert (entry.json()["paws"], entry.json()["sets_mark"]) == (0, False)
    sets = f"{path}/exercises/{entry.json()['id']}/sets"
    assert (await client.post(sets, json=lift(50, 5), headers=headers)).status_code == 201
    assert (await get(client, account, path))["exercises"][0]["paws"] == 1
    await client.patch("/auth/me", json={"phase": "bulk"}, headers=headers)
    assert (await get(client, account, path))["exercises"][0]["paws"] == 1
    async with SessionLocal() as db:
        assert (await db.get(WorkoutSession, session["id"])).phase == "cut"
