"""Exercise search: plurals, joined or split words, gym abbreviations, muscles and small typos.

Works on plain values. The library is about a thousand names, so scoring them all in Python
takes a few milliseconds and needs no search engine.
"""

import re
import unicodedata
from collections.abc import Iterable
from dataclasses import dataclass
from functools import lru_cache
from itertools import chain, islice, product

IRREGULAR = {"calves": "calf", "flye": "fly", "flyes": "fly", "flies": "fly", "flys": "fly"}
# What people type -> what the library says. Any one of the alternatives may match.
ALIASES = {
    "bb": ("barbell",),
    "bss": ("bulgarian split squat",),
    "bw": ("bodyweight",),
    "cgbp": ("close grip bench press",),
    "cycling": ("bike",),
    "db": ("dumbbell",),
    "delt": ("delt", "shoulder"),
    "jogging": ("running",),
    "kb": ("kettlebell",),
    "ohp": ("overhead press",),
    "pec": ("pec", "chest"),
    "rdl": ("romanian deadlift",),
    "rower": ("rowing",),
    "sldl": ("stiff leg deadlift",),
}
PHRASES = {"press up": "push up"}

WHOLE, PART, FIELD = 3, 2, 1  # how well a word matched: name word, part of one, muscle or equipment


def stem(word: str) -> str:
    if word in IRREGULAR:
        return IRREGULAR[word]
    if len(word) > 4 and word.endswith(("sses", "shes", "ches", "xes")):
        return word[:-2]
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 2 and word.endswith("s") and not word.endswith(("ss", "us", "is")):
        return word[:-1]
    return word


def tokens(text: str) -> tuple[str, ...]:
    plain = unicodedata.normalize("NFKD", text.casefold().replace("'", ""))
    plain = "".join(c for c in plain if not unicodedata.combining(c))
    return tuple(stem(word) for word in re.findall(r"[^\W_]+", plain))


@dataclass(frozen=True)
class Entry:
    words: tuple[str, ...]
    fields: tuple[str, ...]
    joined: str  # the name without spaces, so "pullup" finds "Pull-Up"
    tails: tuple[str, ...]  # `joined` from the start of each word on


@lru_cache(maxsize=4096)
def entry(name: str, extra: str) -> Entry:
    words = tokens(name)
    joined = "".join(words)
    tails = tuple("".join(words[i:]) for i in range(len(words)))
    return Entry(words, tokens(extra), joined, tails)


def match(word: str, item: Entry) -> int:
    if word in item.words:
        return WHOLE
    if any(tail.startswith(word) for tail in item.tails):
        return PART
    if len(word) >= 4 and any(w.endswith(word) for w in item.words):  # crusher: skullcrusher
        return PART
    return FIELD if any(field.startswith(word) for field in item.fields) else 0


def distance(a: str, b: str, limit: int) -> int:
    """Edits between two words, a swap of neighbours counting as one; limit + 1 if more."""
    if abs(len(a) - len(b)) > limit:
        return limit + 1
    before, last = [], list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        row = [i]
        for j, y in enumerate(b, 1):
            cost = min(last[j] + 1, row[-1] + 1, last[j - 1] + (x != y))
            if i > 1 and j > 1 and x == b[j - 2] and a[i - 2] == y:
                cost = min(cost, before[j - 2] + 1)
            row.append(cost)
        if min(row) > limit:
            return limit + 1
        before, last = last, row
    return last[-1]


def corrections(word: str, items: Iterable[Entry]) -> tuple[str, ...]:
    """The closest words in the library, for a word that matches nothing."""
    if len(word) < 4:
        return ()
    limit = 1 if len(word) < 7 else 2
    known = set()
    for item in items:
        known.update(item.words, item.fields, map("".join, zip(item.words, item.words[1:])))
    found = {k: d for k in known if (d := distance(word, k, limit)) <= limit}
    best = min(found.values(), default=0)
    return tuple(sorted(k for k, d in found.items() if d == best))


class Query:
    """A search text, understood in terms of the given library."""

    def __init__(self, text: str, items: list[Entry]):
        spaced = f" {' '.join(tokens(text))} "
        for typed, meant in PHRASES.items():
            spaced = spaced.replace(f" {typed} ", f" {meant} ")
        words = spaced.split()
        # Per typed word its alternatives, each a tuple of words that must all match.
        self.groups: list[list[tuple[str, ...]]] = []
        for word in words:
            options = [tokens(option) for option in ALIASES.get(word, (word,))]
            if word not in ALIASES and not any(match(word, item) for item in items):
                options = [(option,) for option in corrections(word, items)]
            self.groups.append(options)
        # The whole text as one word, with typos and abbreviations replaced.
        readings = islice(product(*self.groups), 50)
        self.joined = {"".join(chain(*reading)) for reading in readings}

    def rank(self, item: Entry) -> tuple | None:
        """None without a match, otherwise (exact, in name, phrase, words); higher is better."""
        levels = []
        for options in self.groups:
            level = max((min(match(w, item) for w in option) for option in options), default=0)
            if not level:
                return None
            levels.append(level)
        if not levels:
            return None
        phrase = any(tail.startswith(text) for tail in item.tails for text in self.joined)
        return item.joined in self.joined, min(levels) > FIELD, phrase, sum(levels)
