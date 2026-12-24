"""previous and best on the exercises of a session, and sessions logged for a past day."""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import event

from app.core.db import SessionLocal, engine
from app.models import Exercise, SessionExercise, WorkoutSession, utcnow

from .conftest import log_sessions


def lift(weight: float, reps: int, **extra) -> dict:
    return {"weight_kg": weight, "reps": reps, **extra}


def summary(entry: dict) -> tuple:
    """(previous sets, best set) of a SessionExercise, as weight and reps."""
    previous, best = entry["previous"], entry["best"]
    return (
        previous and [(s["weight_kg"], s["reps"]) for s in previous["sets"]],
        best and (best["weight_kg"], best["reps"]),
    )


def past(days_ago: float, categories, hours: float = 1, **changes) -> dict:
    start = utcnow() - timedelta(days=days_ago, hours=hours)
    body = {
        "date": start.date().isoformat(),
        "started_at": start.isoformat(),
        "ended_at": (start + timedelta(hours=hours)).isoformat(),
        "category_ids": [categories["chest"]],
    }
    return body | changes


@pytest.fixture
def log_past(client, categories):
    async def _log(account, days_ago: float, **changes) -> dict:
        body = past(days_ago, categories, **changes)
        response = await client.post("/sessions/past", json=body, headers=account.headers)
        assert response.status_code == 201, response.text
        return response.json()

    return _log


async def test_previous_and_best(client, alice, bob, exercises, start):
    bench, plank = exercises["Barbell Bench Press"], exercises["Plank"]
    today = utcnow().date()
    history = [
        (today - timedelta(days=20), {bench: [lift(100, 5)]}),
        (
            today - timedelta(days=10),
            {bench: [lift(120, 5, is_warmup=True), lift(80, 5), lift(80, 4)]},
        ),
        (today - timedelta(days=5), {bench: [lift(60, 5, is_warmup=True)]}),  # warm-ups only
    ]
    await log_sessions(alice.id, history)
    await log_sessions(bob.id, [(today - timedelta(days=1), {bench: [lift(200, 5)]})])

    session = await start(alice)
    path = f"/sessions/{session['id']}"

    async def add(exercise_id: int) -> dict:
        body = {"exercise_id": exercise_id}
        return (await client.post(f"{path}/exercises", json=body, headers=alice.headers)).json()

    added = await add(bench)
    assert summary(added) == ([(80, 5), (80, 4)], (100, 5))
    assert added["previous"]["date"] == str(today - timedelta(days=10))
    assert [s["set_number"] for s in added["previous"]["sets"]] == [2, 3]
    assert added["best"] == {
        "weight_kg": 100,
        "reps": 5,
        "duration_s": None,
        "distance_m": None,
        "e1rm_kg": 116.67,
        "date": str(today - timedelta(days=20)),
    }
    assert added["target_sets"] is None and added["sets"] == []
    new = await add(plank)
    assert new["previous"] is None and new["best"] is None

    # The session's own sets change only its paws, and every route returns the same.
    body = lift(150, 5)
    entry = f"{path}/exercises/{added['id']}"
    await client.post(f"{entry}/sets", json=body, headers=alice.headers)
    for url in (path, "/sessions/active"):
        first, second = (await client.get(url, headers=alice.headers)).json()["exercises"]
        assert first == added | {"sets": first["sets"], "paws": 10} and len(first["sets"]) == 1
        assert second == new


async def test_past_session_sees_only_what_came_before_it(client, alice, exercises, log_past):
    bench = exercises["Barbell Bench Press"]

    async def log(days_ago: float, weight: float) -> dict:
        session = await log_past(alice, days_ago)
        path = f"/sessions/{session['id']}"
        body = {"exercise_id": bench}
        entry = await client.post(f"{path}/exercises", json=body, headers=alice.headers)
        url = f"{path}/exercises/{entry.json()['id']}/sets"
        response = await client.post(url, json=lift(weight, 5), headers=alice.headers)
        assert response.status_code == 201
        return session

    # Logged out of order; the last two are on the same day.
    sessions = [await log(*args) for args in ((3, 90), (9, 80), (6, 70), (6.1, 75))]

    async def seen(session: dict) -> tuple:
        detail = await client.get(f"/sessions/{session['id']}", headers=alice.headers)
        return summary(detail.json()["exercises"][0])

    latest, first, third, second = sessions
    assert await seen(first) == (None, None)
    assert await seen(second) == ([(80, 5)], (80, 5))
    assert await seen(third) == ([(75, 5)], (80, 5))
    assert await seen(latest) == ([(70, 5)], (80, 5))


async def test_past_session_beside_an_open_one(client, alice, start, log_past, categories):
    current = await start(alice)
    logged = await log_past(alice, 0, hours=5, mood="calm")
    length = datetime.fromisoformat(logged["ended_at"]) - datetime.fromisoformat(
        logged["started_at"]
    )
    assert length == timedelta(hours=5) and logged["mood"] == "calm"
    assert [c["slug"] for c in logged["categories"]] == ["chest"]
    await log_past(alice, 1)
    active = (await client.get("/sessions/active", headers=alice.headers)).json()
    assert active["id"] == current["id"]
    # Auto-end does not shorten it.
    detail = await client.get(f"/sessions/{logged['id']}", headers=alice.headers)
    assert detail.json() == logged


async def test_past_session_limits(client, alice, categories):
    now = utcnow()

    async def status(body: dict) -> tuple[int, str | None]:
        response = await client.post("/sessions/past", json=body, headers=alice.headers)
        bad = response.status_code == 422
        return response.status_code, response.json()["detail"][0]["loc"][-1] if bad else None

    good = past(3, categories)
    start = datetime.fromisoformat(good["started_at"])
    assert await status(past(3, categories, hours=6)) == (201, None)
    assert await status(past(730, categories)) == (201, None)
    for days in (-1, 1):
        day = (start.date() + timedelta(days=days)).isoformat()
        assert await status(good | {"date": day}) == (201, None)
        day = (start.date() + timedelta(days=2 * days)).isoformat()
        assert await status(good | {"date": day}) == (422, "date")

    assert await status(past(3, categories, hours=6.01)) == (422, "ended_at")
    assert await status(good | {"ended_at": good["started_at"]}) == (422, "ended_at")
    later = (now + timedelta(minutes=5)).isoformat()
    soon = past(0, categories) | {"ended_at": later}
    assert await status(soon) == (422, "ended_at")
    assert await status(past(732, categories)) == (422, "started_at")
    assert await status(good | {"started_at": "2026-01-01T10:00:00"}) == (422, "started_at")
    assert await status(good | {"category_ids": None}) == (422, "body")
    assert await status(good | {"category_ids": [9999]}) == (422, "category_ids")
    extreme = good | {"started_at": "0001-01-01T00:00:00+05:00", "ended_at": "0001-01-01T01:00:00Z"}
    assert (await status(extreme))[0] == 422


async def test_other_time_zones(client, alice, categories):
    # 00:30 on the 10th in UTC+3 is still the 9th in UTC.
    year = utcnow().year - 1
    body = {
        "date": f"{year}-06-10",
        "started_at": f"{year}-06-10T00:30:00+03:00",
        "ended_at": f"{year}-06-10T01:30:00+03:00",
        "category_ids": [categories["chest"]],
    }
    response = await client.post("/sessions/past", json=body, headers=alice.headers)
    assert response.status_code == 201
    started = datetime.fromisoformat(response.json()["started_at"])
    assert started == datetime(year, 6, 9, 21, 30, tzinfo=UTC)


async def test_query_count_with_years_of_data(client, alice, start, categories):
    async with SessionLocal() as db:
        rows = [Exercise(name=f"Lift {n}", tracking_type="weight_reps") for n in range(15)]
        db.add_all(rows)
        await db.commit()
    ids = [row.id for row in rows]
    today = utcnow().date()
    await log_sessions(
        alice.id,
        [
            (today - timedelta(days=ago), {id: [lift(50 + ago % 7, 8)] * 3 for id in ids})
            for ago in range(1, 730, 5)
        ],
    )
    session = await start(alice)
    path = f"/sessions/{session['id']}"
    statements = []

    def record(connection, cursor, statement, *_):
        statements.append(statement)

    async def count() -> int:
        statements.clear()
        response = await client.get(path, headers=alice.headers)
        assert response.status_code == 200
        return len(statements)

    event.listen(engine.sync_engine, "before_cursor_execute", record)
    try:
        body = {"exercise_id": ids[0]}
        await client.post(f"{path}/exercises", json=body, headers=alice.headers)
        adding = len(statements)
        with_one = await count()
        async with SessionLocal() as db:
            db.add_all(
                SessionExercise(session_id=session["id"], exercise_id=id, position=n)
                for n, id in enumerate(ids[1:], 2)
            )
            await db.commit()
        assert await count() == with_one <= 9
        assert adding <= 11
    finally:
        event.remove(engine.sync_engine, "before_cursor_execute", record)
    detail = (await client.get(path, headers=alice.headers)).json()
    assert [summary(e) for e in detail["exercises"]] == [([(51, 8)] * 3, (56, 8))] * 15
    async with SessionLocal() as db:
        assert (await db.get(WorkoutSession, session["id"])).ended_at is None
