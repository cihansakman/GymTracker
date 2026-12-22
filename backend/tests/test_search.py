"""Searches people really type, against the real library."""

import json
from pathlib import Path

import pytest

import app.seed
from app.search import Query, distance, entry, tokens

LIBRARY = json.loads((Path(app.seed.__file__).parent / "exercises.json").read_text())
ENTRIES = [
    entry(e["name"], " ".join([e["equipment"] or "", e["category"] or "", *e["primary_muscles"]]))
    for e in LIBRARY
]


def search(text: str) -> list[str]:
    query = Query(text, ENTRIES)
    ranked = []
    for exercise, item in zip(LIBRARY, ENTRIES):
        if rank := query.rank(item):
            exact, in_name, phrase, words = rank
            order = (exact, in_name, exercise["is_common"], phrase, words)
            ranked.append((*(-int(value) for value in order), exercise["name"]))
    return [row[-1] for row in sorted(ranked)]


@pytest.mark.parametrize(
    ("text", "first"),
    [
        *((q, "Pull-Up") for q in ("pull ups", "pullups", "Pull-Ups", "pull up", "pulup")),
        *((q, "Push-Up") for q in ("push ups", "pushups", "press ups")),
        ("chin ups", "Chin-Up"),
        ("situps", "Sit-Up"),
        ("hip thrusts", "Barbell Hip Thrust"),
        ("bench", "Barbell Bench Press"),
        ("benhc press", "Barbell Bench Press"),
        ("press bench", "Barbell Bench Press"),
        ("sqauts", "Barbell Back Squat"),
        ("deadlfit", "Barbell Deadlift"),
        ("chest fly", "Dumbbell Flyes"),
        ("lat pull down", "Wide-Grip Lat Pulldown"),
        ("ohp", "Barbell Overhead Press (Military Press)"),
        ("rdl", "Romanian Deadlift"),
    ],
)
def test_finds_first(text, first):
    assert search(text)[0] == first


def test_typo_gives_the_same_as_the_right_spelling():
    assert "Dumbbell Bicep Curl" in search("dumbell curl")[:3]
    assert search("dumbell curl") == search("dumbbell curl")


def test_abbreviations_mean_only_the_long_form():
    assert all("Romanian Deadlift" in name for name in search("rdl"))
    assert "Dumbbell Bench Press" in search("db bench")


def test_joined_words():
    assert "EZ-Bar Skullcrusher" in search("skull crushers")
    assert "Lying Leg Curls" in search("legcurl")


def test_part_inside_a_word_is_no_match():
    assert not any("Machine" in name for name in search("chin"))


@pytest.mark.parametrize("text", ["xyzzy", "%", "bench xyzzy", "'"])
def test_finds_nothing(text):
    assert search(text) == []


def test_tokens():
    assert tokens("Farmer's Flyes, Crunches & Presses") == ("farmer", "fly", "crunch", "press")
    assert tokens("ÉLEVÉ_calves biceps") == ("eleve", "calf", "bicep")


def test_distance():
    assert distance("bench", "benhc", 1) == 1
    assert distance("squat", "squat", 1) == 0
    assert distance("squat", "row", 2) == 3
