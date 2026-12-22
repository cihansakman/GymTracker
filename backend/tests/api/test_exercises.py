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
    assert await names(client, alice, q="%") == [everything[2]]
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
    assert await names(client, alice, q="pull%up") == []
    assert await names(client, alice, q="pull\\") == []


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
