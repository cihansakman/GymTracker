import asyncio
from datetime import datetime, timedelta

import pytest
from sqlalchemy import event

from app.core.db import SessionLocal, engine
from app.models import WorkoutSession, utcnow

BENCH = {"weight_kg": 62.5, "reps": 8}


async def age(session_id: int, **delta) -> None:
    """Moves started_at back in time."""
    async with SessionLocal() as db:
        workout = await db.get(WorkoutSession, session_id)
        workout.started_at -= timedelta(**delta)
        await db.commit()


async def get(client, account, path: str):
    response = await client.get(path, headers=account.headers)
    assert response.status_code == 200, response.text
    return response.json()


async def add_sets(client, account, entry: str, *reps: int) -> list[dict]:
    created = []
    for count in reps:
        body = {"weight_kg": 60, "reps": count}
        response = await client.post(f"{entry}/sets", json=body, headers=account.headers)
        assert response.status_code == 201, response.text
        created.append(response.json())
    return created


async def test_full_workout(client, alice, start, add, categories):
    assert await get(client, alice, "/sessions/active") is None
    session = await start(alice, "back", "chest", mood="beast")
    assert [c["slug"] for c in session["categories"]] == ["chest", "back"]
    assert session["mood"] == "beast" and session["ended_at"] is None
    assert session["notes"] is None and session["exercises"] == []
    started = datetime.fromisoformat(session["started_at"])
    assert datetime.fromisoformat(session["auto_end_at"]) - started == timedelta(hours=2)

    path = f"/sessions/{session['id']}"
    bench = await add(alice, session["id"])
    await add(alice, session["id"], "Pull Up")
    response = await client.post(
        f"{bench}/sets", json=BENCH | {"is_warmup": True}, headers=alice.headers
    )
    assert response.status_code == 201
    logged = response.json()
    assert logged == {
        "id": logged["id"],
        "set_number": 1,
        "weight_kg": 62.5,
        "reps": 8,
        "duration_s": None,
        "distance_m": None,
        "is_warmup": True,
    }
    detail = await get(client, alice, path)
    assert [(e["position"], e["exercise"]["name"]) for e in detail["exercises"]] == [
        (1, "Barbell Bench Press"),
        (2, "Pull Up"),
    ]
    assert "instructions" not in detail["exercises"][0]["exercise"]
    assert [e["sets"] for e in detail["exercises"]] == [[logged], []]
    assert await get(client, alice, "/sessions/active") == detail

    ended = (await client.post(f"{path}/end", headers=alice.headers)).json()
    assert ended["ended_at"] is not None
    again = await client.post(f"{path}/end", headers=alice.headers)
    assert again.status_code == 200 and again.json() == ended
    assert await get(client, alice, "/sessions/active") is None

    assert (await client.delete(path, headers=alice.headers)).status_code == 204
    assert (await client.get(path, headers=alice.headers)).status_code == 404


async def test_start_validation(client, alice, categories):
    today = utcnow().date()
    good = {"date": today.isoformat(), "category_ids": [categories["chest"]]}
    for changes in (
        {"category_ids": []},
        {"category_ids": [9999]},
        {"mood": "grumpy"},
        {"date": (today - timedelta(days=2)).isoformat()},
        {"date": (today + timedelta(days=2)).isoformat()},
    ):
        response = await client.post("/sessions", json=good | changes, headers=alice.headers)
        assert response.status_code == 422, changes
        assert response.json()["detail"][0]["loc"][:2] == ["body", next(iter(changes))]
    yesterday = good | {"date": (today - timedelta(days=1)).isoformat()}
    response = await client.post("/sessions", json=yesterday, headers=alice.headers)
    assert response.status_code == 201


async def test_one_open_session_per_user(client, alice, bob, start, categories):
    await start(alice)
    await start(bob)
    body = {"date": utcnow().date().isoformat(), "category_ids": [categories["chest"]]}
    response = await client.post("/sessions", json=body, headers=alice.headers)
    assert response.status_code == 409


async def test_concurrent_starts_open_one_session(client, alice, categories):
    body = {"date": utcnow().date().isoformat(), "category_ids": [categories["chest"]]}
    responses = await asyncio.gather(
        *(client.post("/sessions", json=body, headers=alice.headers) for _ in range(5))
    )
    assert sorted(r.status_code for r in responses) == [201, 409, 409, 409, 409]


async def test_auto_end_on_read(client, alice, start):
    session = await start(alice)
    await age(session["id"], minutes=119)
    assert (await get(client, alice, "/sessions/active"))["id"] == session["id"]
    await age(session["id"], minutes=2)
    assert await get(client, alice, "/sessions/active") is None
    ended = await get(client, alice, f"/sessions/{session['id']}")
    assert ended["ended_at"] == ended["auto_end_at"]
    started = datetime.fromisoformat(ended["started_at"])
    assert datetime.fromisoformat(ended["ended_at"]) - started == timedelta(hours=2)


async def test_auto_end_on_write(client, alice, start, add, exercises):
    first = await start(alice)
    entry = await add(alice, first["id"])
    await age(first["id"], hours=3)
    # Everything can still be corrected afterwards.
    path = f"/sessions/{first['id']}"
    body = {"exercise_id": exercises["Plank"]}
    response = await client.post(f"{path}/exercises", json=body, headers=alice.headers)
    assert (response.status_code, response.json()["position"]) == (201, 2)
    [logged] = await add_sets(client, alice, entry, 5)
    changed = await client.put(f"{entry}/sets/{logged['id']}", json=BENCH, headers=alice.headers)
    assert changed.status_code == 200
    ended = (await client.post(f"{path}/end", headers=alice.headers)).json()
    assert ended["ended_at"] == ended["auto_end_at"]

    second = await start(alice)
    await age(second["id"], hours=3)
    await start(alice)  # the overdue session does not block a new one


async def test_auto_end_leaves_other_users_alone(client, alice, bob, start):
    session = await start(bob)
    await age(session["id"], hours=3)
    await get(client, alice, "/sessions/active")
    async with SessionLocal() as db:
        assert (await db.get(WorkoutSession, session["id"])).ended_at is None


async def test_patch(client, alice, start, categories):
    session = await start(alice, "chest", mood="calm")
    path = f"/sessions/{session['id']}"

    async def patch(body: dict):
        return await client.patch(path, json=body, headers=alice.headers)

    changed = (await patch({"notes": "good one"})).json()
    assert changed == session | {"notes": "good one"}
    ids = [categories["legs"], categories["chest"], categories["legs"]]
    changed = (await patch({"category_ids": ids, "mood": None})).json()
    assert [c["slug"] for c in changed["categories"]] == ["chest", "legs"]
    assert changed["mood"] is None and changed["notes"] == "good one"
    bad = ({"category_ids": []}, {"category_ids": None}, {"category_ids": [9999]}, {"mood": "x"})
    for body in bad:
        assert (await patch(body)).status_code == 422, body
    assert await get(client, alice, path) == changed


@pytest.mark.parametrize(
    "name, body, bad_field",
    [
        ("Barbell Bench Press", {"weight_kg": 0, "reps": 1}, None),
        ("Barbell Bench Press", {"weight_kg": 1500, "reps": 1000}, None),
        ("Barbell Bench Press", {"reps": 5}, "weight_kg"),
        ("Barbell Bench Press", {"weight_kg": 50}, "reps"),
        ("Barbell Bench Press", {"weight_kg": -1, "reps": 5}, "weight_kg"),
        ("Barbell Bench Press", {"weight_kg": 1500.01, "reps": 5}, "weight_kg"),
        ("Barbell Bench Press", {"weight_kg": 50.125, "reps": 5}, "weight_kg"),
        ("Barbell Bench Press", {"weight_kg": 50, "reps": 0}, "reps"),
        ("Barbell Bench Press", {"weight_kg": 50, "reps": 1001}, "reps"),
        ("Barbell Bench Press", {"weight_kg": 50, "reps": 5, "duration_s": 9}, "duration_s"),
        ("Pull Up", {"reps": 10}, None),
        ("Pull Up", {"reps": 10, "weight_kg": 7.25}, None),
        ("Pull Up", {"reps": 10, "weight_kg": -20}, None),
        ("Pull Up", {"reps": 10, "weight_kg": -500.5}, "weight_kg"),
        ("Pull Up", {"weight_kg": 10}, "reps"),
        ("Plank", {"duration_s": 60}, None),
        ("Plank", {"duration_s": 60, "weight_kg": 10}, None),
        ("Plank", {"duration_s": 60, "weight_kg": -10}, "weight_kg"),
        ("Plank", {"duration_s": 60, "reps": 1}, "reps"),
        ("Plank", {"duration_s": 86401}, "duration_s"),
        ("Plank", {}, "duration_s"),
        ("Running", {"duration_s": 1800, "distance_m": 5000}, None),
        ("Running", {"duration_s": 1800}, None),
        ("Running", {"distance_m": 5000}, "duration_s"),
        ("Running", {"duration_s": 1800, "distance_m": 500001}, "distance_m"),
        ("Running", {"duration_s": 1800, "weight_kg": 5}, "weight_kg"),
    ],
)
async def test_set_fields_per_tracking_type(client, alice, start, add, name, body, bad_field):
    entry = await add(alice, (await start(alice))["id"], name)
    response = await client.post(f"{entry}/sets", json=body, headers=alice.headers)
    if bad_field:
        assert response.status_code == 422
        assert response.json()["detail"][0]["loc"] == ["body", bad_field]
    else:
        assert response.status_code == 201
        assert response.json().items() >= body.items()


async def test_put_replaces_the_set(client, alice, start, add):
    entry = await add(alice, (await start(alice))["id"], "Pull Up")
    body = {"reps": 5, "weight_kg": 10, "is_warmup": True}
    logged = (await client.post(f"{entry}/sets", json=body, headers=alice.headers)).json()
    path = f"{entry}/sets/{logged['id']}"
    changed = (await client.put(path, json={"reps": 6}, headers=alice.headers)).json()
    assert changed == logged | {"reps": 6, "weight_kg": None, "is_warmup": False}
    response = await client.put(path, json={"duration_s": 6}, headers=alice.headers)
    assert response.status_code == 422


async def test_set_numbers_close_up(client, alice, start, add):
    session = await start(alice)
    entry = await add(alice, session["id"])
    other = await add(alice, session["id"])
    sets = await add_sets(client, alice, entry, 1, 2, 3, 4, 5)
    await add_sets(client, alice, other, 1, 2)
    assert [s["set_number"] for s in sets] == [1, 2, 3, 4, 5]
    for index in (1, 0):
        path = f"{entry}/sets/{sets[index]['id']}"
        assert (await client.delete(path, headers=alice.headers)).status_code == 204
    await add_sets(client, alice, entry, 6)
    detail = await get(client, alice, f"/sessions/{session['id']}")
    numbers = [[(s["set_number"], s["reps"]) for s in e["sets"]] for e in detail["exercises"]]
    assert numbers == [[(1, 3), (2, 4), (3, 5), (4, 6)], [(1, 1), (2, 2)]]


async def test_positions_close_up(client, alice, start, add):
    session = await start(alice)
    entries = [await add(alice, session["id"], n) for n in ("Plank", "Pull Up", "Running")]
    assert (await client.delete(entries[0], headers=alice.headers)).status_code == 204
    await add(alice, session["id"], "Plank")
    detail = await get(client, alice, f"/sessions/{session['id']}")
    assert [(e["position"], e["exercise"]["name"]) for e in detail["exercises"]] == [
        (1, "Pull Up"),
        (2, "Running"),
        (3, "Plank"),
    ]


async def test_concurrent_changes_keep_the_numbering(client, alice, start, add, exercises):
    session = await start(alice)
    entry = await add(alice, session["id"])
    sets = await add_sets(client, alice, entry, 1, 2, 3, 4)
    exercise = {"exercise_id": exercises["Plank"]}
    path = f"/sessions/{session['id']}"
    responses = await asyncio.gather(
        *(client.post(f"{entry}/sets", json=BENCH, headers=alice.headers) for _ in range(4)),
        *(client.delete(f"{entry}/sets/{s['id']}", headers=alice.headers) for s in sets[:3]),
        *(client.post(f"{path}/exercises", json=exercise, headers=alice.headers) for _ in range(3)),
    )
    assert [r.status_code for r in responses] == [201] * 4 + [204] * 3 + [201] * 3
    detail = await get(client, alice, path)
    assert [e["position"] for e in detail["exercises"]] == [1, 2, 3, 4]
    assert [s["set_number"] for s in detail["exercises"][0]["sets"]] == [1, 2, 3, 4, 5]


async def test_other_users_data_is_not_found(client, alice, bob, start, add, exercises):
    session = await start(alice)
    entry = await add(alice, session["id"])
    [logged] = await add_sets(client, alice, entry, 5)
    path = f"/sessions/{session['id']}"
    before = await get(client, alice, path)

    # Bob uses his own valid parents with Alice's nested ids, and Alice's paths directly.
    own = await start(bob)
    own_entry = await add(bob, own["id"])
    entry_id = entry.rsplit("/", 1)[1]
    calls = [
        ("GET", path, None),
        ("PATCH", path, {"notes": "x"}),
        ("POST", f"{path}/end", None),
        ("DELETE", path, None),
        ("POST", f"{path}/exercises", {"exercise_id": exercises["Plank"]}),
        ("DELETE", entry, None),
        ("POST", f"{entry}/sets", BENCH),
        ("PUT", f"{entry}/sets/{logged['id']}", BENCH),
        ("DELETE", f"{entry}/sets/{logged['id']}", None),
        ("DELETE", f"/sessions/{own['id']}/exercises/{entry_id}", None),
        ("POST", f"/sessions/{own['id']}/exercises/{entry_id}/sets", BENCH),
        ("PUT", f"{own_entry}/sets/{logged['id']}", BENCH),
        ("DELETE", f"{own_entry}/sets/{logged['id']}", None),
    ]
    for method, url, body in calls:
        response = await client.request(method, url, json=body, headers=bob.headers)
        assert response.status_code == 404, (method, url)
    assert await get(client, alice, path) == before


async def test_month_list(client, alice, bob, start, add):
    first = await start(alice, "legs", "chest", mood="tired")
    entry = await add(alice, first["id"])
    await add(alice, first["id"], "Plank")
    await add_sets(client, alice, entry, 1, 2, 3)
    await client.post(f"/sessions/{first['id']}/end", headers=alice.headers)
    second = await start(alice, "back")
    await start(bob)

    today = utcnow().date()
    url = f"/sessions?from={today}&to={today}"
    listed = await get(client, alice, url)
    assert [s["id"] for s in listed] == [first["id"], second["id"]]
    assert set(listed[0]) == {
        "id", "date", "mood", "started_at", "ended_at",
        "categories", "exercise_count", "set_count", "paws",
    }  # fmt: skip
    assert [c["slug"] for c in listed[0]["categories"]] == ["chest", "legs"]
    assert [(s["exercise_count"], s["set_count"]) for s in listed] == [(2, 3), (0, 0)]

    tomorrow = today + timedelta(days=1)
    assert await get(client, alice, f"/sessions?from={tomorrow}&to={tomorrow}") == []


@pytest.mark.parametrize(
    "query, status",
    [
        ("from=2026-01-01&to=2026-03-03", 200),  # 62 days
        ("from=2026-01-01&to=2026-03-04", 422),
        ("from=2026-01-02&to=2026-01-01", 422),
        ("from=2026-01-01", 422),
        ("from=nope&to=2026-01-01", 422),
    ],
)
async def test_month_range(client, alice, query, status):
    response = await client.get(f"/sessions?{query}", headers=alice.headers)
    assert response.status_code == status


async def test_query_count_does_not_grow(client, alice, start, add):
    session = await start(alice)
    today = utcnow().date()
    paths = (f"/sessions/{session['id']}", f"/sessions?from={today}&to={today}")
    statements = []

    def record(connection, cursor, statement, *_):
        statements.append(statement)

    async def count(path: str) -> int:
        statements.clear()
        await get(client, alice, path)
        return len(statements)

    async def grow() -> None:
        entry = await add(alice, session["id"])
        await add_sets(client, alice, entry, 1, 2)

    await grow()
    event.listen(engine.sync_engine, "before_cursor_execute", record)
    try:
        before = [await count(path) for path in paths]
        for _ in range(3):
            await grow()
        assert [await count(path) for path in paths] == before
    finally:
        event.remove(engine.sync_engine, "before_cursor_execute", record)
