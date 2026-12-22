import asyncio
from datetime import timedelta

import pytest
from sqlalchemy import event

from app.core.db import SessionLocal, engine
from app.models import Routine, utcnow

from .conftest import log_sessions


@pytest.fixture
def plan(exercises, categories):
    """A valid request body: bench with 4 sets, then plank."""

    def _plan(name: str = "Push", **changes) -> dict:
        items = [
            {"exercise_id": exercises["Barbell Bench Press"], "target_sets": 4},
            {"exercise_id": exercises["Plank"]},
        ]
        return {"name": name, "category_ids": [categories["chest"]], "exercises": items} | changes

    return _plan


@pytest.fixture
def create(client, plan):
    async def _create(account, name: str = "Push", **changes) -> dict:
        response = await client.post(
            "/routines", json=plan(name, **changes), headers=account.headers
        )
        assert response.status_code == 201, response.text
        return response.json()

    return _create


async def names(client, account) -> list[str]:
    return [r["name"] for r in (await client.get("/routines", headers=account.headers)).json()]


def contents(items: list[dict]) -> list[tuple]:
    return [(item["exercise"]["name"], item["target_sets"]) for item in items]


async def test_create_replace_delete(client, alice, create, plan, exercises, categories):
    assert await names(client, alice) == []
    await client.put(f"/exercises/{exercises['Plank']}/favorite", headers=alice.headers)
    created = await create(alice, " Push ", category_ids=[categories["back"], categories["chest"]])
    assert set(created) == {"id", "name", "last_used_on", "categories", "exercises"}
    assert (created["name"], created["last_used_on"]) == ("Push", None)
    assert [c["slug"] for c in created["categories"]] == ["chest", "back"]
    assert contents(created["exercises"]) == [("Barbell Bench Press", 4), ("Plank", None)]
    assert [e["exercise"]["is_favorite"] for e in created["exercises"]] == [False, True]
    assert (await client.get("/routines", headers=alice.headers)).json() == [created]

    path = f"/routines/{created['id']}"
    items = [{"exercise_id": exercises[n], "target_sets": 2} for n in ("Running", "Plank")]
    body = plan("Mixed", category_ids=[categories["legs"]], exercises=items)
    response = await client.put(path, json=body, headers=alice.headers)
    replaced = response.json()
    assert (response.status_code, replaced["id"], replaced["name"]) == (200, created["id"], "Mixed")
    assert [c["slug"] for c in replaced["categories"]] == ["legs"]
    assert contents(replaced["exercises"]) == [("Running", 2), ("Plank", 2)]
    assert (await client.get("/routines", headers=alice.headers)).json() == [replaced]

    # A failed replacement changes nothing.
    bad = plan("Broken", exercises=[{"exercise_id": 9999}])
    assert (await client.put(path, json=bad, headers=alice.headers)).status_code == 404
    assert (await client.get("/routines", headers=alice.headers)).json() == [replaced]

    assert (await client.delete(path, headers=alice.headers)).status_code == 204
    assert (await client.delete(path, headers=alice.headers)).status_code == 404
    assert await names(client, alice) == []


async def test_validation(client, alice, plan, exercises):
    plank = exercises["Plank"]
    for changes in (
        {"name": " "},
        {"name": "x" * 61},
        {"category_ids": []},
        {"category_ids": [9999]},
        {"exercises": []},
        {"exercises": [{"exercise_id": plank}, {"exercise_id": plank, "target_sets": 2}]},
        {"exercises": [{"exercise_id": n} for n in range(1, 32)]},
        {"exercises": [{"exercise_id": plank, "target_sets": 0}]},
        {"exercises": [{"exercise_id": plank, "target_sets": 21}]},
    ):
        response = await client.post("/routines", json=plan(**changes), headers=alice.headers)
        assert response.status_code == 422, changes
        assert response.json()["detail"][0]["loc"][:2] == ["body", next(iter(changes))]


async def test_other_users_routines_and_exercises(client, alice, bob, create, plan, start):
    routine = await create(alice)
    path = f"/routines/{routine['id']}"
    today = utcnow()
    session = {"date": today.date().isoformat(), "routine_id": routine["id"]}
    times = {
        "started_at": (today - timedelta(hours=1)).isoformat(),
        "ended_at": today.isoformat(),
    }
    own = {"name": "Mine", "tracking_type": "duration"}
    private = (await client.post("/exercises", json=own, headers=alice.headers)).json()["id"]
    foreign = plan(exercises=[{"exercise_id": private}])
    bobs = await create(bob)
    for method, url, body in (
        ("PUT", path, plan()),
        ("DELETE", path, None),
        ("POST", "/sessions", session),
        ("POST", "/sessions/past", session | times),
        ("POST", "/routines", foreign),
        ("PUT", f"/routines/{bobs['id']}", foreign),
    ):
        response = await client.request(method, url, json=body, headers=bob.headers)
        assert response.status_code == 404, (method, url)
    assert (await client.get("/routines", headers=bob.headers)).json() == [bobs]
    assert (await client.get("/routines", headers=alice.headers)).json() == [routine]
    assert (await client.get("/sessions/active", headers=bob.headers)).json() is None
    assert (await client.post("/routines", json=foreign, headers=alice.headers)).status_code == 201


async def test_start_from_a_routine(client, alice, create, plan, exercises, categories):
    today = utcnow().date()
    bench = exercises["Barbell Bench Press"]
    await log_sessions(
        alice.id, [(today - timedelta(days=4), {bench: [{"weight_kg": 80, "reps": 5}]})]
    )
    routine = await create(alice)
    await client.put(f"/exercises/{bench}/favorite", headers=alice.headers)
    body = {"date": today.isoformat(), "routine_id": routine["id"], "mood": "beast"}
    response = await client.post("/sessions", json=body, headers=alice.headers)
    assert response.status_code == 201
    session = response.json()
    assert [c["slug"] for c in session["categories"]] == ["chest"]
    assert contents(session["exercises"]) == contents(routine["exercises"])
    first, second = session["exercises"]
    assert [first["position"], second["position"]] == [1, 2]
    assert first["previous"]["sets"][0]["weight_kg"] == first["best"]["weight_kg"] == 80
    assert (first["exercise"]["is_favorite"], second["previous"]) == (True, None)

    async def last_used() -> str | None:
        return (await client.get("/routines", headers=alice.headers)).json()[0]["last_used_on"]

    assert await last_used() == today.isoformat()
    assert (await client.post("/sessions", json=body, headers=alice.headers)).status_code == 409

    # Changing or deleting the routine leaves the session as it was.
    path = f"/routines/{routine['id']}"
    changed = plan("Other", exercises=[{"exercise_id": exercises["Running"]}])
    assert (await client.put(path, json=changed, headers=alice.headers)).status_code == 200
    assert await last_used() == today.isoformat()
    url = f"/sessions/{session['id']}"
    assert (await client.get(url, headers=alice.headers)).json() == session
    assert (await client.delete(path, headers=alice.headers)).status_code == 204
    assert (await client.get(url, headers=alice.headers)).json() == session


async def test_log_a_past_session_from_a_routine(client, alice, create, categories):
    routine = await create(alice)

    async def log(days_ago: int, **changes) -> dict:
        end = utcnow() - timedelta(days=days_ago)
        body = {
            "date": end.date().isoformat(),
            "started_at": (end - timedelta(hours=1)).isoformat(),
            "ended_at": end.isoformat(),
            "routine_id": routine["id"],
        }
        response = await client.post("/sessions/past", json=body | changes, headers=alice.headers)
        assert response.status_code == 201, response.text
        return response.json()

    async def last_used() -> str:
        return (await client.get("/routines", headers=alice.headers)).json()[0]["last_used_on"]

    today = utcnow().date()
    session = await log(5, category_ids=[categories["legs"]])
    assert [c["slug"] for c in session["categories"]] == ["legs"]  # given ones win
    assert contents(session["exercises"]) == contents(routine["exercises"])
    assert await last_used() == str(today - timedelta(days=5))
    await log(9)
    assert await last_used() == str(today - timedelta(days=5))
    await log(2)
    assert await last_used() == str(today - timedelta(days=2))


async def test_order_and_query_count(client, alice, create):
    created = [await create(alice, name) for name in ("legs", "Arms", "Back", "Core")]
    today = utcnow().date()
    async with SessionLocal() as db:
        for routine, ago in ((created[0], 5), (created[3], 1)):
            (await db.get(Routine, routine["id"])).last_used_on = today - timedelta(days=ago)
        await db.commit()
    statements = []

    def record(connection, cursor, statement, *_):
        statements.append(statement)

    event.listen(engine.sync_engine, "before_cursor_execute", record)
    try:
        assert await names(client, alice) == ["Core", "legs", "Arms", "Back"]
        assert len(statements) <= 4
    finally:
        event.remove(engine.sync_engine, "before_cursor_execute", record)


async def test_limit_holds_under_concurrent_requests(client, alice, bob, create, plan):
    async with SessionLocal() as db:
        db.add_all(Routine(user_id=alice.id, name=f"R{n}") for n in range(48))
        await db.commit()
    responses = await asyncio.gather(
        *(client.post("/routines", json=plan(), headers=alice.headers) for _ in range(5))
    )
    assert sorted(r.status_code for r in responses) == [201, 201, 409, 409, 409]
    assert len(await names(client, alice)) == 50
    await create(bob)


async def test_concurrent_replacements_do_not_mix(client, alice, create, plan, exercises):
    path = f"/routines/{(await create(alice))['id']}"
    options = [
        plan(name, exercises=[{"exercise_id": exercises[name]}])
        for name in ("Plank", "Running", "Pull Up")
    ]
    responses = await asyncio.gather(
        *(client.put(path, json=body, headers=alice.headers) for body in options)
    )
    assert [r.status_code for r in responses] == [200] * 3
    [routine] = (await client.get("/routines", headers=alice.headers)).json()
    assert contents(routine["exercises"]) == [(routine["name"], None)]
