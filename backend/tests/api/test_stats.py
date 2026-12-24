from datetime import timedelta

import pytest
from sqlalchemy import event

from app.core.db import SessionLocal, engine
from app.models import BodyMeasurement, WorkoutSession, utcnow

from .conftest import log_sessions, make_user


def lift(weight: float, reps: int, **extra) -> dict:
    return {"weight_kg": weight, "reps": reps, **extra}


@pytest.fixture
def today():
    return utcnow().date()


async def get(client, account, path: str) -> dict | list:
    response = await client.get(f"/stats/{path}", headers=account.headers)
    assert response.status_code == 200, response.text
    return response.json()


async def test_empty_account(client, alice, today):
    overview = await get(client, alice, f"overview?today={today}")
    weeks = overview.pop("weeks")
    assert len(weeks) == 8
    assert all(
        (w["sessions"], w["calories"], w["sets"], w["minutes"]) == (0, None, 0, 0) for w in weeks
    )
    assert overview == {
        "week": {"days_trained": 0, "goal": 3, "dates": []},
        "streak_weeks": 0,
        "month": {
            "sessions": 0,
            "sessions_previous": 0,
            "calories": None,
            "calories_previous": None,
            "sets": 0,
            "minutes": 0,
            "paws": 0,
            "paws_previous": 0,
        },
        "categories": [],
        "records": [],
        "body": None,
        "total_sessions": 0,
        "insights": [],
    }
    assert await get(client, alice, "exercises") == []
    assert (await client.get("/stats/exercises/1", headers=alice.headers)).status_code == 404


async def test_today_must_be_near(client, alice, today):
    for query in ("", f"?today={today - timedelta(days=2)}", f"?today={today + timedelta(days=2)}"):
        response = await client.get(f"/stats/overview{query}", headers=alice.headers)
        assert response.status_code == 422


async def test_overview(client, alice, bob, exercises, today):
    bench, pull, run = (exercises[n] for n in ("Barbell Bench Press", "Pull Up", "Running"))
    await log_sessions(
        alice.id,
        [
            (today - timedelta(days=70), {bench: [lift(80, 5)]}),
            (today - timedelta(days=60), {bench: [lift(100, 13)]}),  # too many reps to rate
            (
                today,
                {
                    bench: [lift(200, 1, is_warmup=True), lift(80, 6), lift(60, 10), lift(90, 1)],
                    pull: [{"reps": 10, "weight_kg": 5}],
                    run: [{"duration_s": 600}],
                },
            ),
        ],
    )
    await log_sessions(bob.id, [(today, {bench: [lift(300, 5)]})])
    async with SessionLocal() as db:
        for ago, weight in ((0, 81.5), (29, 80), (90, 70)):
            day = today - timedelta(days=ago)
            db.add(BodyMeasurement(user_id=alice.id, date=day, weight_kg=weight))
        await db.commit()

    overview = await get(client, alice, f"overview?today={today}")
    assert overview["total_sessions"] == 3
    assert overview["week"] == {"days_trained": 1, "goal": 3, "dates": [str(today)]}
    month = overview["month"]
    assert (month["sessions"], month["sets"], month["minutes"]) == (1, 5, 60)
    # 50 minutes of weights and 10 of running at 81.5 kg
    assert month["calories"] == 330
    assert overview["weeks"][-1] == {
        "start": str(today - timedelta(days=today.weekday())),
        "sessions": 1,
        "calories": 330,
        "sets": 5,
        "minutes": 60,
    }
    assert [(c["category"]["slug"], c["sets"]) for c in overview["categories"]] == [
        ("chest", 3),
        ("back", 1),
    ]
    [record] = overview["records"]
    assert record.pop("session_id")
    assert record == {
        "exercise_id": bench,
        "name": "Barbell Bench Press",
        "weight_kg": 80,
        "reps": 6,
        "e1rm_kg": 96,
        "previous_e1rm_kg": 93.33,
        "date": str(today),
    }
    assert overview["body"] == {
        "date": str(today),
        "weight_kg": 81.5,
        "change_kg": 1.5,
        "change_days": 29,
    }
    assert [i["kind"] for i in overview["insights"]] == ["record"]
    assert overview["insights"][0]["link"] == {"to": "exercise", "exercise_id": bench}


async def test_overview_insights_from_real_rows(client, exercises, today):
    account = await make_user("cut@example.com", phase="cut", weekly_goal=1)
    bench, pull = exercises["Barbell Bench Press"], exercises["Pull Up"]
    history = [
        (
            today - timedelta(days=ago),
            {bench: [lift(80, 5)], **({pull: [{"reps": 8}]} if old else {})},
        )
        for ago, old in ((40, True), (30, True), (10, False), (0, False))
    ]
    await log_sessions(account.id, history)
    async with SessionLocal() as db:
        for ago, weight in ((0, 82), (28, 80)):
            day = today - timedelta(days=ago)
            db.add(BodyMeasurement(user_id=account.id, date=day, weight_kg=weight))
        await db.commit()
    overview = await get(client, account, f"overview?today={today}")
    kinds = [i["kind"] for i in overview["insights"]]
    assert kinds == ["wrong_way", "plateau", "neglected", "goal_met"]


async def test_overview_ends_overdue_sessions(client, alice, start, today):
    session = await start(alice)
    async with SessionLocal() as db:
        (await db.get(WorkoutSession, session["id"])).started_at -= timedelta(hours=5)
        await db.commit()
    overview = await get(client, alice, f"overview?today={today}")
    assert overview["month"]["minutes"] == 120


async def test_overview_stays_small_with_two_years_of_data(client, alice, exercises, today):
    ids = list(exercises.values())[:3]
    history = [
        (today - timedelta(days=ago), {id: [lift(50 + (730 - ago) // 30, 8)] * 4 for id in ids})
        for ago in range(0, 730, 2)
    ]
    await log_sessions(alice.id, history)
    async with SessionLocal() as db:
        db.add_all(
            BodyMeasurement(user_id=alice.id, date=today - timedelta(days=ago), weight_kg=80)
            for ago in range(0, 730, 3)
        )
        await db.commit()

    statements = []

    def count(connection, cursor, statement, *_):
        statements.append(statement)

    event.listen(engine.sync_engine, "before_cursor_execute", count)
    try:
        overview = await get(client, alice, f"overview?today={today}")
        assert len(statements) <= 11
        statements.clear()
        assert len(await get(client, alice, "exercises")) == 3
        assert len(statements) <= 4
    finally:
        event.remove(engine.sync_engine, "before_cursor_execute", count)
    assert overview["total_sessions"] == 365
    assert overview["streak_weeks"] >= 100
    assert len(overview["records"]) <= 30


async def test_exercise_progress(client, alice, bob, exercises, today):
    bench, pull = exercises["Barbell Bench Press"], exercises["Pull Up"]
    run, plank = exercises["Running"], exercises["Plank"]
    old, new = today - timedelta(days=9), today - timedelta(days=2)
    await log_sessions(
        alice.id,
        [
            (
                new,
                {
                    bench: [lift(100, 1), lift(70, 15)],
                    run: [{"duration_s": 1800, "distance_m": 5000}, {"duration_s": 9000}],
                },
            ),
            (
                old,
                {
                    bench: [lift(140, 1, is_warmup=True), lift(80, 9)],
                    pull: [{"reps": 8}, {"reps": 8, "weight_kg": -20}, {"reps": 6, "weight_kg": 9}],
                    run: [{"duration_s": 1500, "distance_m": 5000}],
                    plank: [{"duration_s": 60}, {"duration_s": 90}],
                },
            ),
        ],
    )
    listed = await get(client, alice, "exercises")
    assert [(e["exercise"]["name"], e["sessions"], e["last_date"]) for e in listed] == [
        ("Running", 2, str(new)),  # added after the bench press
        ("Barbell Bench Press", 2, str(new)),
        ("Plank", 1, str(old)),
        ("Pull Up", 1, str(old)),
    ]
    empty = dict.fromkeys(("weight_kg", "reps", "duration_s", "distance_m", "e1rm_kg"))
    best = {e["exercise"]["name"]: e["best"] for e in listed}
    assert best == {
        "Barbell Bench Press": empty
        | {"weight_kg": 80, "reps": 9, "e1rm_kg": 104, "date": str(old)},
        "Running": empty | {"duration_s": 1500, "distance_m": 5000, "date": str(old)},
        "Plank": empty | {"duration_s": 90, "date": str(old)},
        "Pull Up": empty | {"reps": 8, "date": str(old)},
    }

    progress = await get(client, alice, f"exercises/{bench}")
    assert progress["exercise"] == listed[1]["exercise"]
    assert progress["best"] == listed[1]["best"]
    points = progress["points"]
    assert [p.pop("session_id") > 0 for p in points] == [True, True]
    nothing = {"duration_s": None, "distance_m": None}
    assert points == [
        nothing | {"date": str(old), "top_weight_kg": 80, "e1rm_kg": 104} | {"reps": 9, "sets": 1},
        nothing
        | {"date": str(new), "top_weight_kg": 100, "e1rm_kg": 100}
        | {"reps": 16, "sets": 2},
    ]
    [_, latest] = (await get(client, alice, f"exercises/{run}"))["points"]
    assert (latest["duration_s"], latest["distance_m"]) == (10800, 5000)
    assert (latest["reps"], latest["e1rm_kg"]) == (0, None)

    assert await get(client, bob, "exercises") == []
    response = await client.get(f"/stats/exercises/{bench}", headers=bob.headers)
    assert response.status_code == 404


async def test_calories_need_a_body_weight(client, alice, exercises, today):
    await log_sessions(alice.id, [(today, {exercises["Barbell Bench Press"]: [lift(80, 5)]})])
    listed = await client.get(f"/sessions?from={today}&to={today}", headers=alice.headers)
    path = f"/sessions/{listed.json()[0]['id']}"
    assert (await client.get(path, headers=alice.headers)).json()["calories"] is None
    async with SessionLocal() as db:
        db.add(BodyMeasurement(user_id=alice.id, date=today, weight_kg=80))
        await db.commit()
    assert (await client.get(path, headers=alice.headers)).json()["calories"] == 280


async def test_latest_added_exercise_is_listed_first(client, alice, exercises, today):
    bench, pull = exercises["Barbell Bench Press"], exercises["Pull Up"]
    await log_sessions(alice.id, [(today, {pull: [{"reps": 8}], bench: [lift(80, 5)]})])
    listed = await get(client, alice, "exercises")
    assert [item["exercise"]["id"] for item in listed] == [bench, pull]
    await log_sessions(alice.id, [(today - timedelta(days=1), {pull: [{"reps": 9}]})])
    listed = await get(client, alice, "exercises")
    assert [item["exercise"]["id"] for item in listed] == [bench, pull]
