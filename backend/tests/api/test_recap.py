from datetime import date, timedelta

import pytest

from app.core.db import SessionLocal
from app.models import WorkoutSession, utcnow

from .conftest import log_sessions


@pytest.fixture
def today():
    return utcnow().date()


async def recap(client, account, today: date, month: str):
    url = f"/stats/recap?today={today}&month={month}"
    return await client.get(url, headers=account.headers)


def lift(weight: float, reps: int = 10) -> list[dict]:
    return [{"weight_kg": weight, "reps": reps}]


async def test_finished_month(client, alice, bob, exercises, today):
    bench, plank = exercises["Barbell Bench Press"], exercises["Plank"]
    last = today.replace(day=1) - timedelta(days=1)
    first = last.replace(day=1)
    before = first - timedelta(days=1)
    await log_sessions(
        alice.id,
        [
            (before, {bench: lift(50)}),
            (first, {bench: lift(52)}),
            (first + timedelta(days=9), {bench: lift(54), plank: [{"duration_s": 60}]}),
            (last, {bench: lift(53)}),
            (today, {bench: lift(80)}),
        ],
    )
    await log_sessions(bob.id, [(last, {bench: lift(100)})])
    async with SessionLocal() as db:
        for id, mood in ((2, "calm"), (3, "beast"), (4, "beast"), (5, "tired")):
            (await db.get(WorkoutSession, id)).mood = mood
        await db.commit()

    found = (await recap(client, alice, today, f"{first:%Y-%m}")).json()
    assert found["month"] == str(first) and found["finished"] is True
    totals = found["totals"]
    assert (totals["days"], totals["sessions"], totals["sets"], totals["minutes"]) == (3, 3, 4, 180)
    # The last day of the month before counts too, also when that month is longer
    assert found["previous"]["days"] == 1
    assert found["moods"] == [{"mood": "beast", "days": 2}, {"mood": "calm", "days": 1}]
    # One record per exercise: from the best before the month to the best in it
    [record] = found["records"]
    assert (record["weight_kg"], record["date"]) == (54, str(first + timedelta(days=9)))
    assert record["previous_e1rm_kg"] == 66.67
    assert [e["name"] for e in found["exercises"]] == ["Barbell Bench Press"]
    assert found["exercises"][0]["paws"] == totals["paws"] > 0

    months = await client.get(f"/stats/paws?today={today}", headers=alice.headers)
    assert next(m for m in months.json() if m["month"] == str(first))["paws"] == totals["paws"]


async def test_running_and_empty_months(client, alice, exercises, today):
    await log_sessions(alice.id, [(today, {exercises["Plank"]: [{"duration_s": 60}]})])
    found = (await recap(client, alice, today, f"{today:%Y-%m}")).json()
    assert found["finished"] is False and found["totals"]["days"] == 1
    assert found["previous"] is None and found["records"] == []
    found = (await recap(client, alice, today, f"{today.year - 1}-02")).json()
    assert found["totals"]["days"] == 0 and found["finished"] is True


@pytest.mark.parametrize("month", ["2026-13", "2026-1", "0001-01", "2999-01", "soon"])
async def test_wrong_month(client, alice, today, month):
    assert (await recap(client, alice, today, month)).status_code == 422
