"""Hangul syllable composition (Unicode chapter 3.12)."""

from __future__ import annotations

SYLLABLE_BASE = 0xAC00
SYLLABLE_LAST = 0xD7A3
JUNG_COUNT = 21
JONG_COUNT = 28  # includes "no final" at index 0


def compose(cho_index: int, jung_index: int, jong_index: int | None) -> str:
    """Compose a precomposed syllable. ``jong_index`` is the 0-based index into the 27 finals, or None."""
    t = 0 if jong_index is None else jong_index + 1
    if not (0 <= cho_index < 19 and 0 <= jung_index < JUNG_COUNT and 0 <= t < JONG_COUNT):
        raise ValueError("jamo index out of range")
    return chr(SYLLABLE_BASE + (cho_index * JUNG_COUNT + jung_index) * JONG_COUNT + t)


def decompose(syllable: str) -> tuple[int, int, int | None]:
    """Inverse of :func:`compose`."""
    code = ord(syllable) - SYLLABLE_BASE
    if not (0 <= code <= SYLLABLE_LAST - SYLLABLE_BASE):
        raise ValueError(f"{syllable!r} is not a precomposed Hangul syllable")
    cho, rest = divmod(code, JUNG_COUNT * JONG_COUNT)
    jung, t = divmod(rest, JONG_COUNT)
    return cho, jung, (None if t == 0 else t - 1)
