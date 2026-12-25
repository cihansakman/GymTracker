"""Changing the order of a session's exercises, and swapping one for another."""

import pytest

BENCH, OTHER_BENCH, PULL_UP, PLANK = (
    "Barbell Bench Press",
    "Alternate Bench Press 100%",
    "Pull Up",
    "Plank",
)


@pytest.fixture
async def workout(client, alice, start, add):
    """A session of alice with bench press, pull ups and plank."""
    session = await start(alice)
    paths = [await add(alice, session["id"], name) for name in (BENCH, PULL_UP, PLANK)]
    return f"/sessions/{session['id']}", paths


def id_of(path: str) -> int:
    return int(path.rsplit("/", 1)[1])


async def entries(client, account, path: str) -> list[dict]:
    return (await client.get(path, headers=account.headers)).json()["exercises"]


async def names(client, account, path: str) -> list[str]:
    found = await entries(client, account, path)
    assert [entry["position"] for entry in found] == list(range(1, len(found) + 1))
    return [entry["exercise"]["name"] for entry in found]


async def log(client, account, entry: str, *sets: dict) -> None:
    for values in sets:
        response = await client.post(f"{entry}/sets", json=values, headers=account.headers)
        assert response.status_code == 201, response.text


async def test_order(client, alice, bob, workout, add):
    path, paths = workout
    first, second, third = [id_of(p) for p in paths]
    assert (await client.get(path, headers=alice.headers)).json()["arranged"] is False

    async def arrange(ids, account=alice):
        body = {"entry_ids": ids}
        url = f"{path}/exercises/order"
        return (await client.put(url, json=body, headers=account.headers)).status_code

    for wrong in ([first, second], [first, second, second], [first, second, third, 999]):
        assert await arrange(wrong) == 409
    assert await arrange([]) == 422
    assert await arrange([third, first, second], bob) == 404
    assert await names(client, alice, path) == [BENCH, PULL_UP, PLANK]

    # During the workout and after it
    assert await arrange([third, first, second]) == 204
    assert await names(client, alice, path) == [PLANK, BENCH, PULL_UP]
    await client.post(f"{path}/end", headers=alice.headers)
    assert await arrange([second, third, first]) == 204
    assert await names(client, alice, path) == [PULL_UP, PLANK, BENCH]
    assert (await client.get(path, headers=alice.headers)).json()["arranged"] is True

    # From now on positions are what is shown, so a new one goes on top
    await add(alice, int(path.rsplit("/", 1)[1]), "Running")
    assert await names(client, alice, path) == ["Running", PULL_UP, PLANK, BENCH]


@pytest.fixture
def swap(client, alice, exercises):
    async def _swap(entry: str, name: str, account=alice, **options):
        body = {"exercise_id": exercises[name], **options}
        return await client.put(entry, json=body, headers=account.headers)

    return _swap


async def test_swap_without_sets(client, alice, bob, workout, swap):
    _, paths = workout
    assert (await swap(paths[0], "Running", bob)).status_code == 404
    response = await swap(paths[0], "Running")
    assert response.status_code == 200
    assert [e["exercise"]["name"] for e in response.json()["exercises"]] == [
        "Running",
        PULL_UP,
        PLANK,
    ]
    assert response.json()["exercises"][0]["id"] == id_of(paths[0])


async def test_swap_and_keep_the_sets(client, alice, workout, swap):
    path, paths = workout
    await log(client, alice, paths[0], {"weight_kg": 60, "reps": 8})
    response = await swap(paths[0], OTHER_BENCH)
    assert response.status_code == 200
    assert await names(client, alice, path) == [BENCH, OTHER_BENCH, PULL_UP, PLANK]
    assert [len(e["sets"]) for e in response.json()["exercises"]] == [1, 0, 0, 0]
    assert (await swap(paths[0], BENCH)).status_code == 200
    assert len(await entries(client, alice, path)) == 4


async def test_swap_and_move_the_sets(client, alice, workout, swap):
    path, paths = workout
    await log(client, alice, paths[0], {"weight_kg": 60, "reps": 8})
    # Kilos and reps mean nothing for a plank
    assert (await swap(paths[0], PLANK, move_sets=True)).status_code == 422
    for _ in range(2):  # a repeated request changes nothing
        response = await swap(paths[0], OTHER_BENCH, move_sets=True)
        assert response.status_code == 200
        assert await names(client, alice, path) == [OTHER_BENCH, PULL_UP, PLANK]
        assert len(response.json()["exercises"][0]["sets"]) == 1


async def test_swap_shares_the_target(client, alice, start, swap, exercises, categories):
    routine = {
        "name": "Push",
        "category_ids": [categories["chest"]],
        "exercises": [
            {"exercise_id": exercises[BENCH], "target_sets": 4},
            {"exercise_id": exercises[PLANK], "target_sets": 2},
        ],
    }
    created = await client.post("/routines", json=routine, headers=alice.headers)
    session = await start(alice, routine_id=created.json()["id"])
    path = f"/sessions/{session['id']}/exercises/{session['exercises'][0]['id']}"
    warm_up = {"weight_kg": 20, "reps": 10, "is_warmup": True}
    await log(client, alice, path, warm_up, {"weight_kg": 60, "reps": 8})
    found = (await swap(path, OTHER_BENCH)).json()["exercises"]
    assert [(e["exercise"]["name"], e["target_sets"]) for e in found] == [
        (BENCH, 1),
        (OTHER_BENCH, 3),
        (PLANK, 2),
    ]
    # Nothing logged yet: the target simply moves on
    path = f"/sessions/{session['id']}/exercises/{found[2]['id']}"
    assert (await swap(path, "Running")).json()["exercises"][2]["target_sets"] == 2


async def test_alternatives(client, alice, bob, exercises):
    async def get(name, account=alice):
        url = f"/exercises/{exercises[name]}/alternatives"
        response = await client.get(url, headers=account.headers)
        assert response.status_code == 200
        return [exercise["name"] for exercise in response.json()]

    chest = (await client.get("/categories", headers=alice.headers)).json()[0]
    for account, name in ((alice, "My Press"), (bob, "Bob's Press")):
        own = {"name": name, "category_id": chest["id"], "tracking_type": "weight_reps"}
        await client.post("/exercises", json=own, headers=account.headers)
    # Neither has muscles, so the category decides. The own ones of others stay hidden.
    assert await get(BENCH) == [OTHER_BENCH, "My Press"]
    assert await get(PLANK) == []
    missing = await client.get("/exercises/9999/alternatives", headers=alice.headers)
    assert missing.status_code == 404
