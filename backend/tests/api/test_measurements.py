import asyncio
from datetime import timedelta

import pytest

from app.models import utcnow

EMPTY = dict.fromkeys(
    ("weight_kg", "body_fat_pct", "chest_cm", "waist_cm", "hips_cm")
    + ("shoulders_cm", "arms_cm", "thighs_cm", "notes")
)


async def put(client, account, day, body: dict):
    return await client.put(f"/measurements/{day}", json=body, headers=account.headers)


async def listed(client, account, query: str = "") -> list[dict]:
    return (await client.get(f"/measurements{query}", headers=account.headers)).json()


async def test_save_merge_and_list(client, alice, bob):
    assert await listed(client, alice) == []
    first = await put(client, alice, "2026-01-05", {"weight_kg": 80.25, "notes": "hi"})
    assert first.status_code == 200
    saved = first.json()
    expected = EMPTY | {"id": saved["id"], "date": "2026-01-05", "weight_kg": 80.25, "notes": "hi"}
    assert saved == expected

    changed = await put(client, alice, "2026-01-05", {"waist_cm": 82.5, "notes": None})
    assert changed.json() == saved | {"waist_cm": 82.5, "notes": None}
    later = (await put(client, alice, "2026-01-06", {"body_fat_pct": 15.5})).json()
    await put(client, bob, "2026-01-05", {"weight_kg": 70})
    assert await listed(client, alice) == [later, changed.json()]
    assert await listed(client, alice, "?limit=1") == [later]


async def test_one_value_must_remain(client, alice):
    for body in ({}, {"notes": "only text"}, {"weight_kg": None}):
        assert (await put(client, alice, "2026-01-05", body)).status_code == 422, body
    assert await listed(client, alice) == []

    await put(client, alice, "2026-01-05", {"weight_kg": 80, "arms_cm": 35})
    assert (await put(client, alice, "2026-01-05", {"weight_kg": None})).status_code == 200
    assert (await put(client, alice, "2026-01-05", {"arms_cm": None})).status_code == 422
    [kept] = await listed(client, alice)
    assert (kept["weight_kg"], kept["arms_cm"]) == (None, 35)


async def test_concurrent_saves_of_one_day_merge(client, alice):
    fields = ("weight_kg", "chest_cm", "waist_cm", "hips_cm", "arms_cm")
    responses = await asyncio.gather(
        *(put(client, alice, "2026-01-05", {field: 60}) for field in fields)
    )
    assert [r.status_code for r in responses] == [200] * 5
    [merged] = await listed(client, alice)
    assert all(merged[field] == 60 for field in fields)


@pytest.mark.parametrize(
    "body",
    [
        {"weight_kg": 19.9},
        {"weight_kg": 400.1},
        {"body_fat_pct": 1.9},
        {"body_fat_pct": 70.1},
        {"waist_cm": 9.9},
        {"thighs_cm": 300.1},
        {"weight_kg": 80, "notes": "x" * 501},
    ],
)
async def test_bounds(client, alice, body):
    assert (await put(client, alice, "2026-01-05", body)).status_code == 422


async def test_date_and_limit_bounds(client, alice):
    today = utcnow().date()
    for days, status in ((1, 200), (2, 422)):
        day = today + timedelta(days=days)
        assert (await put(client, alice, day, {"weight_kg": 80})).status_code == status
    for limit in (0, 501):
        response = await client.get(f"/measurements?limit={limit}", headers=alice.headers)
        assert response.status_code == 422


async def test_delete(client, alice, bob):
    saved = (await put(client, alice, "2026-01-05", {"weight_kg": 80})).json()
    path = f"/measurements/{saved['id']}"
    assert (await client.delete(path, headers=bob.headers)).status_code == 404
    assert (await client.delete(path, headers=alice.headers)).status_code == 204
    assert (await client.delete(path, headers=alice.headers)).status_code == 404
    assert await listed(client, alice) == []
