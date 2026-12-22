import asyncio

import pytest

from app.core.db import SessionLocal
from app.models import Exercise, WorkoutCategory


async def names(client, account, **params) -> list[str]:
    response = await client.get("/exercises", params=params, headers=account.headers)
    assert response.status_code == 200, response.text
    return [item["name"] for item in response.json()["items"]]


async def test_categories_by_position(client, alice, categories):
    response = await client.get("/categories", headers=alice.headers)
    assert [c["slug"] for c in response.json()] == ["chest", "back", "legs"]
    assert response.json()[0] == {
        "id": categories["chest"],
        "slug": "chest",
        "name": "Chest",
        "color_hex": "#111111",
    }


async def test_search(client, alice, exercises, categories):
    everything = [
        "Barbell Bench Press",
        "Pull Up",
        "Alternate Bench Press 100%",
        "Plank",
        "Running",
    ]
    assert await names(client, alice) == everything
    assert await names(client, alice, q="press BENCH") == [everything[0], everything[2]]
    assert await names(client, alice, q="bench squat") == []
    assert await names(client, alice, q="%") == []
    assert await names(client, alice, q="_") == []
    assert await names(client, alice, equipment="barbell") == [everything[0]]
    assert await names(client, alice, category_id=categories["back"]) == ["Pull Up"]


async def test_search_ignores_hyphens_and_spaces(client, alice, exercises):
    async with SessionLocal() as db:
        db.add(Exercise(name="Band Assisted Pull-Up", tracking_type="bodyweight_reps"))
        db.add(Exercise(name="Pulldown", tracking_type="weight_reps"))
        await db.commit()
    both = ["Pull Up", "Band Assisted Pull-Up"]
    for q in ("pullup", "Pull-Up", "pull up", "PULL - UP"):
        assert await names(client, alice, q=q) == both, q
    assert await names(client, alice, q="pullup band") == [both[1]]
    assert await names(client, alice, q="pull ups") == both
    assert await names(client, alice, q="pulup") == both  # a typo


async def test_search_with_filters_and_pages(client, alice, bob, exercises, categories):
    async with SessionLocal() as db:
        db.add(Exercise(name="Secret Bench", tracking_type="duration", user_id=bob.id))
        await db.commit()
    both = ["Barbell Bench Press", "Alternate Bench Press 100%"]
    assert await names(client, alice, q="bench") == both
    assert await names(client, alice, q="bench", limit=1, offset=1) == both[1:]
    assert await names(client, alice, q="bench", offset=5) == []
    assert await names(client, alice, q="bench", equipment="barbell") == both[:1]
    # Known elsewhere in the library, so not treated as a typo of something in this category.
    assert await names(client, alice, q="bench", category_id=categories["back"]) == []


async def test_exact_name_comes_first(client, alice, exercises):
    async with SessionLocal() as db:
        db.add(Exercise(name="Assisted Pull Up", tracking_type="weight_reps", is_common=True))
        await db.commit()
    assert await names(client, alice, q="pull-up") == ["Pull Up", "Assisted Pull Up"]


async def test_category_groups(client, alice):
    slugs = [
        "full-body", "upper-body", "lower-body", "chest", "back", "shoulders", "arms",
        "legs", "core",
    ]  # fmt: skip
    async with SessionLocal() as db:
        rows = [WorkoutCategory(slug=s, name=s, color_hex="#000000") for s in slugs]
        db.add_all(rows)
        await db.flush()
        ids = {row.slug: row.id for row in rows}
        for slug in slugs:
            db.add(Exercise(name=slug, category_id=ids[slug], tracking_type="duration"))
        db.add(Exercise(name="none", tracking_type="duration"))
        await db.commit()

    async def found(slug: str) -> set[str]:
        return set(await names(client, alice, category_id=ids[slug]))

    assert await found("upper-body") == {"upper-body", "chest", "back", "shoulders", "arms"}
    assert await found("lower-body") == {"lower-body", "legs"}
    assert await found("full-body") == {*slugs, "none"}
    assert await found("chest") == {"chest"}
    assert await names(client, alice, category_id=9999) == []


async def test_search_pages(client, alice, exercises):
    params = {"limit": 2, "offset": 1}
    response = await client.get("/exercises", params=params, headers=alice.headers)
    assert response.json()["total"] == 5
    assert [i["name"] for i in response.json()["items"]] == [
        "Pull Up",
        "Alternate Bench Press 100%",
    ]
    for bad in ({"limit": 101}, {"limit": 0}, {"offset": -1}, {"q": "\x00"}):
        response = await client.get("/exercises", params=bad, headers=alice.headers)
        assert response.status_code == 422


async def test_detail(client, alice, exercises, categories):
    exercise_id = exercises["Barbell Bench Press"]
    response = await client.get(f"/exercises/{exercise_id}", headers=alice.headers)
    assert response.json() == {
        "id": exercise_id,
        "name": "Barbell Bench Press",
        "category_id": categories["chest"],
        "tracking_type": "weight_reps",
        "equipment": "barbell",
        "primary_muscles": ["chest"],
        "secondary_muscles": ["triceps"],
        "is_common": True,
        "is_favorite": False,
        "instructions": ["Lie down.", "Press."],
    }
    assert (await client.get("/exercises/9999", headers=alice.headers)).status_code == 404


async def test_own_exercise_is_private(client, alice, bob, categories, start):
    body = {
        "name": " Cable Thing ",
        "tracking_type": "weight_reps",
        "category_id": categories["back"],
        "equipment": "cable",
    }
    response = await client.post("/exercises", json=body, headers=alice.headers)
    assert response.status_code == 201
    created = response.json()
    assert created == {
        "id": created["id"],
        "name": "Cable Thing",
        "category_id": categories["back"],
        "tracking_type": "weight_reps",
        "equipment": "cable",
        "primary_muscles": [],
        "secondary_muscles": [],
        "is_common": False,
        "is_favorite": False,
    }
    assert await names(client, alice, q="cable") == ["Cable Thing"]
    assert await names(client, bob, q="cable") == []
    path = f"/exercises/{created['id']}"
    assert (await client.get(path, headers=alice.headers)).status_code == 200
    assert (await client.get(path, headers=bob.headers)).status_code == 404

    session = await start(bob)
    response = await client.post(
        f"/sessions/{session['id']}/exercises",
        json={"exercise_id": created["id"]},
        headers=bob.headers,
    )
    assert response.status_code == 404


@pytest.mark.parametrize(
    "changes", [{"name": " "}, {"tracking_type": "steps"}, {"category_id": 9999}]
)
async def test_create_validation(client, alice, changes):
    body = {"name": "X", "tracking_type": "duration"} | changes
    response = await client.post("/exercises", json=body, headers=alice.headers)
    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", next(iter(changes))]


async def favorite(client, account, exercise_id: int, method: str = "PUT") -> int:
    path = f"/exercises/{exercise_id}/favorite"
    return (await client.request(method, path, headers=account.headers)).status_code


async def test_favorites_come_first_and_filter(client, alice, bob, exercises):
    plank, alternate = exercises["Plank"], exercises["Alternate Bench Press 100%"]
    both = await asyncio.gather(*(favorite(client, alice, plank) for _ in range(5)))
    assert both == [204] * 5
    assert await favorite(client, alice, alternate) == 204

    order = [
        "Alternate Bench Press 100%",
        "Plank",
        "Barbell Bench Press",
        "Pull Up",
        "Running",
    ]
    assert await names(client, alice) == order
    pages = [await names(client, alice, limit=1, offset=n) for n in range(5)]
    assert [page[0] for page in pages] == order
    # An exact match beats a favourite.
    assert (await names(client, alice, q="barbell bench press"))[0] == "Barbell Bench Press"
    response = await client.get("/exercises?favorites=true", headers=alice.headers)
    assert response.json()["total"] == 2
    assert [i["name"] for i in response.json()["items"]] == order[:2]
    assert await names(client, alice, favorites=True, q="plank") == ["Plank"]

    # Bob sees none of it, and removing his own changes nothing for Alice.
    assert await names(client, bob, favorites=True) == []
    assert (await names(client, bob))[0] == "Barbell Bench Press"
    assert await favorite(client, bob, plank, "DELETE") == 204
    assert await names(client, alice, favorites=True) == order[:2]
    for _ in range(2):
        assert await favorite(client, alice, plank, "DELETE") == 204
    assert await names(client, alice, favorites=True) == order[:1]


async def test_only_visible_exercises_can_be_favorites(client, alice, bob):
    body = {"name": "Mine", "tracking_type": "duration"}
    own = (await client.post("/exercises", json=body, headers=alice.headers)).json()["id"]
    assert await favorite(client, bob, own) == 404
    assert await favorite(client, alice, 9999) == 404
    assert await favorite(client, alice, own) == 204


async def test_is_favorite_everywhere(client, alice, exercises, start, add):
    plank = exercises["Plank"]
    session = await start(alice)
    await favorite(client, alice, plank)
    added = await client.post(
        f"/sessions/{session['id']}/exercises",
        json={"exercise_id": plank},
        headers=alice.headers,
    )
    assert added.json()["exercise"]["is_favorite"] is True
    other = await add(alice, session["id"], "Running")
    entry = f"/sessions/{session['id']}/exercises/{added.json()['id']}"
    for path in (entry, other):
        body = {"duration_s": 60}
        await client.post(f"{path}/sets", json=body, headers=alice.headers)

    async def get(path: str):
        return (await client.get(path, headers=alice.headers)).json()

    assert (await get(f"/exercises/{plank}"))["is_favorite"] is True
    detail = await get(f"/sessions/{session['id']}")
    assert [e["exercise"]["is_favorite"] for e in detail["exercises"]] == [True, False]
    logged = {
        e["exercise"]["name"]: e["exercise"]["is_favorite"] for e in await get("/stats/exercises")
    }
    assert logged == {"Plank": True, "Running": False}
    assert (await get(f"/stats/exercises/{plank}"))["exercise"]["is_favorite"] is True
