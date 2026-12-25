#!/usr/bin/env python3
"""Prove the rules of the hint cards and of the printed pages on a small model.

Two rules decide everything a reader sees of the cards: which card is open, and which
pages a PDF has. This check walks every state the model can reach and looks for a broken
promise; it prints the shortest way to one. It needs no browser and takes a second.

**Which card is open.** The audience deck holds the state; a presenter preview asks for
changes and follows. The runtime tells the preview about a card with a direct call, but
the slides of the two windows are synced by messages that take time. So here the two
windows agree on the card at once, and each may be on any slide and step at any time.

- A card, in either window, stands beside a word that this window shows.
- The preview follows the card of the audience on the same slide, and has none on another
  one. When it is on the same step too, it shows the same card.
- A click in a preview that is behind, on a word that the audience does not see, changes
  nothing.
- A card can always be closed, from either window that can see it.
- I, pressed again and again, opens the card of every word that the slide shows, in order,
  and then closes.

**Which pages a PDF has.** For every slide with up to three steps and three words:

- there is one page for each step, in order;
- each note that a word can open has one page, with the card open, at the first step that
  shows a word for it, and no other note has one;
- every page is a state that a talk can be in.

It proves the rules, not the runtime. `check_slide_hints.py` and `check_slide_print.py`
take `asked`, `kept` and `pages` from here and compare them with the real deck.
"""

import sys
from collections import deque
from collections.abc import Collection, Iterator, Sequence
from dataclasses import dataclass, replace
from itertools import combinations, product


# ---- The rules ----


def asked(
    what: str,
    now: int | None,
    here: Collection[int],
    on_page: Collection[int],
    word: int,
) -> int | None:
    """Return the word whose card an action asks for.

    `here` are the words that the current slide shows, and `on_page` those of the whole
    page. They differ in the scroll view. A click on a word that is not on the audience's page comes from a preview that
    is behind; it changes nothing.
    """
    if what == "click":
        if word not in on_page:
            return now
        return None if word == now else word
    if what == "Esc":
        return None
    if what == "I":
        return min((i for i in here if now is None or i > now), default=None)
    return now


def kept(word: int | None, on_page: Collection[int]) -> int | None:
    """A card is there exactly as long as its word is on the page, whoever asked.

    The audience deck applies it to its state, and each window to what it draws.
    """
    return word if word in on_page else None


def pages(steps: Sequence[Sequence[str]]) -> list[tuple[int, str | None]]:
    """Return the pages of a slide as (step, open note).

    `steps` has the notes of the words that each step shows, in the order of the words.
    """
    printed: set[str] = set()
    result: list[tuple[int, str | None]] = []
    for step, notes in enumerate(steps):
        result.append((step, None))
        for note in notes:
            if note not in printed:
                printed.add(note)
                result.append((step, note))
    return result


# ---- Which card is open ----

Place = tuple[int, int]  # slide and step


@dataclass(frozen=True)
class Word:
    slide: int
    steps: frozenset[int]  # the steps that show it


WORDS = (
    Word(0, frozenset({0, 1, 2})),
    Word(0, frozenset({1, 2})),  # a step adds it
    Word(0, frozenset({0})),  # a step takes it away
    Word(0, frozenset({0, 1, 2})),
    Word(0, frozenset({1})),  # there for one step
    Word(1, frozenset({0})),
)
PLACES: tuple[Place, ...] = ((0, 0), (0, 1), (0, 2), (1, 0))


@dataclass(frozen=True)
class Windows:
    """The audience deck and, when there is a presenter window, its preview."""

    at: Place = (0, 0)
    view: str = "slides"  # slides, overview or scroll
    open: int | None = None
    preview: Place | None = None
    preview_overview: bool = False
    preview_open: int | None = None  # what the audience told it

    @property
    def preview_card(self) -> int | None:
        """The card that the preview draws."""
        if self.preview is None:
            return None
        return kept(self.preview_open, shown_at(self.preview))


def shown_at(place: Place) -> set[int]:
    slide, step = place
    return {
        i for i, word in enumerate(WORDS) if word.slide == slide and step in word.steps
    }


def on_page(now: Windows) -> set[int]:
    """The scroll view is one long page with every slide."""
    others = {i for i, word in enumerate(WORDS) if word.slide != now.at[0]}
    return shown_at(now.at) | (others if now.view == "scroll" else set())


def followed(now: Windows) -> Windows:
    """The preview takes the card of the audience when it is on the same slide."""
    if now.preview is None:
        return replace(now, preview_open=None, preview_overview=False)
    same = now.preview[0] == now.at[0]
    return replace(now, preview_open=now.open if same else None)


def settled(now: Windows, word: int | None) -> Windows:
    return followed(replace(now, open=kept(word, on_page(now))))


def next_states(now: Windows) -> Iterator[tuple[str, Windows]]:
    for place in PLACES:
        if place != now.at:
            moved = replace(now, at=place)
            yield f"the audience gets to {place}", settled(moved, now.open)
        if now.preview and place != now.preview:
            behind = replace(now, preview=place)
            other = place[0] != now.preview[0]
            yield f"the preview gets to {place}", followed(behind) if other else behind
    # Reveal has no overview inside the scroll view.
    others = ("overview", "scroll") if now.view == "slides" else ("slides",)
    for view in others:
        seen = replace(now, view=view)
        covered = view == "overview"  # the thumbnails only cover the card
        yield f"the audience sees {view}", seen if covered else settled(seen, now.open)
    if now.view != "overview":
        yield from acting("audience", now, on_page(now))
    if now.preview is None:
        yield "the presenter window opens", followed(replace(now, preview=now.at))
        return
    yield "the presenter window closes", followed(replace(now, preview=None))
    overview = replace(now, preview_overview=not now.preview_overview)
    yield "the presenter presses O", overview
    if not now.preview_overview:
        same = now.preview[0] == now.at[0]
        yield from acting("presenter", now, shown_at(now.preview) if same else set())


def acting(
    who: str, now: Windows, clickable: Collection[int]
) -> Iterator[tuple[str, Windows]]:
    """Clicks and keys of one window; all of them ask the audience deck."""
    here = shown_at(now.at) if now.view != "overview" else set()
    page = on_page(now)
    for word in clickable:
        after = settled(now, asked("click", now.open, here, page, word))
        yield f"the {who} clicks word {word}", after
    if now.view != "overview":
        after = settled(now, asked("I", now.open, here, page, -1))
        yield f"the {who} presses I", after
    if now.open is not None:
        yield f"the {who} presses Esc", settled(now, None)


def broken_promise(now: Windows) -> str | None:
    covered = now.view == "overview"
    if now.open is not None and not covered and now.open not in on_page(now):
        return "a card is open for a word that the audience does not see"
    if now.preview is not None:
        same = now.preview[0] == now.at[0]
        if same and now.preview_open != now.open:
            return "the two windows show different cards"
        if not same and now.preview_open is not None:
            return "the preview shows the card of another slide"
        if now.preview_card is not None and now.preview_card not in shown_at(
            now.preview
        ):
            return "the preview shows a card beside a word that it does not show"
        here = now.open in shown_at(now.at)
        if now.preview == now.at and here and now.preview_card != now.open:
            return "the preview is up to date and still lacks the card"
    if now.open is not None:
        closing = {name for name, after in next_states(now) if after.open is None}
        seeing = {"audience"} if not covered else set()
        if now.preview is not None and not now.preview_overview:
            seeing.add("presenter")
        if missing := {
            who for who in seeing if f"the {who} presses Esc" not in closing
        }:
            return f"the {missing.pop()} cannot close the card"
    if now.open is None and not covered:
        opened = []
        after = settled(now, asked("I", None, shown_at(now.at), on_page(now), -1))
        while after.open is not None and len(opened) <= len(WORDS):
            opened.append(after.open)
            word = asked("I", after.open, shown_at(now.at), on_page(now), -1)
            after = settled(after, word)
        if opened != sorted(shown_at(now.at)):
            return f"I opens the words {opened} of {sorted(shown_at(now.at))}"
    return None


def check_windows() -> str | None:
    """Return the shortest way to a broken promise."""
    start = Windows()
    paths: dict[Windows, tuple[str, ...]] = {start: ()}
    queue = deque([start])
    while queue:
        now = queue.popleft()
        if problem := broken_promise(now):
            return f"{problem}\n  after: {' -> '.join(paths[now])}\n  {now}"
        for action, after in next_states(now):
            word = int(action.split()[-1]) if "clicks" in action else None
            stale = word is not None and word not in on_page(now)
            if stale and after.open != now.open:
                return (
                    "a click on a word that the audience does not see changes its card"
                    f"\n  after: {' -> '.join((*paths[now], action))}\n  {now}"
                )
            if after not in paths:
                paths[after] = (*paths[now], action)
                queue.append(after)
    print(f"{len(paths)} states of the two windows keep every promise.")
    return None


# ---- Which pages a PDF has ----


def check_pages() -> str | None:
    """Try every slide with up to three steps and three words."""
    count = 0
    for last in range(4):
        steps = range(last + 1)
        times = [
            set(chosen)
            for size in range(1, last + 2)
            for chosen in combinations(steps, size)
        ]
        for size in range(4):
            for shown in product(times, repeat=size):
                for notes in product("abc"[:size], repeat=size):
                    count += 1
                    if problem := wrong_pages(last, shown, notes):
                        return f"{problem}\n  words shown at {shown}, notes {notes}"
    print(f"{count} slides print the right pages.")
    return None


def wrong_pages(
    last: int, shown: Sequence[set[int]], notes: Sequence[str]
) -> str | None:
    words = list(zip(notes, shown, strict=True))
    result = pages(
        [[note for note, at in words if step in at] for step in range(last + 1)]
    )
    if [step for step, note in result if note is None] != list(range(last + 1)):
        return "not one page for each step"
    first = {
        note: min(min(at) for other, at in words if other == note) for note in notes
    }
    if sorted((note, step) for step, note in result if note) != sorted(first.items()):
        return "not one page for each note at the first step that shows it"
    if [step for step, _ in result] != sorted(step for step, _ in result):
        return "a page out of order"
    for step, note in result:
        if note and not any(other == note and step in at for other, at in words):
            return "a page that no talk can show"
    return None


def main() -> int:
    for check in (check_windows, check_pages):
        if problem := check():
            print(f"BROKEN: {problem}")
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
