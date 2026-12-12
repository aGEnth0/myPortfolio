import re
import unicodedata

import pytest

from app.services.charsets import load_charsets, resolve
from app.services.hangul import compose, decompose
from app.services.template_pdf import label_font_codepoints

SETS = load_charsets()
ALL = [g for cs in SETS.values() for g in cs.glyphs]


def test_set_sizes():
    sizes = {k: len(v.glyphs) for k, v in SETS.items()}
    assert sizes["hangul-choseong"] == 19
    assert sizes["hangul-jungseong"] == 21
    assert sizes["hangul-jongseong"] == 27
    assert sizes["hangul-choseong-variants"] == 19 * 6
    assert sizes["hangul-jungseong-variants"] == 21 * 2
    assert sizes["hangul-jongseong-variants"] == 27 * 3
    assert sizes["latin-upper"] == 26 and sizes["latin-lower"] == 26
    assert sizes["digits"] == 10
    assert sizes["symbols-ascii"] == 32


def test_syllable_sets_cover_ksx1001_exactly_once():
    syl = [g.character for k in ("hangul-syllables-core", "hangul-syllables-extended", "hangul-syllables-ksx1001")
           for g in SETS[k].glyphs]
    ks = {bytes([hi, lo]).decode("euc-kr") for hi in range(0xB0, 0xC9) for lo in range(0xA1, 0xFF)}
    assert len(syl) == len(set(syl)) == 2350
    assert set(syl) == ks


def test_ascii_symbols_are_every_printable_non_alnum():
    expected = {chr(c) for c in range(0x21, 0x7F) if not chr(c).isalnum()}
    assert {g.character for g in SETS["symbols-ascii"].glyphs} == expected


def test_glyph_ids_unique_and_encoded_codepoints_unique():
    ids = [g.glyphId for g in ALL]
    assert len(ids) == len(set(ids))
    encoded = [g.unicode for g in ALL if g.encoded]
    assert len(encoded) == len(set(encoded))


@pytest.mark.parametrize("g", ALL, ids=lambda g: g.glyphId)
def test_glyph_id_matches_unicode(g):
    m = re.fullmatch(r"(CHO|JUNG|JONG|SYL|LAT|DIG|SYM)-([0-9A-F]{4,6})(?:-(V\d))?", g.glyphId)
    assert m, g.glyphId
    assert int(m.group(2), 16) == g.unicode
    assert g.unicodeHex == f"U+{g.unicode:04X}"
    assert m.group(3) == g.variant
    assert g.encoded == (g.variant is None)
    assert g.glyphName == (f"uni{g.unicode:04X}" + (f".{g.variant.lower()}" if g.variant else ""))
    if g.category in ("latin", "digit", "symbol", "hangul-syllable"):
        assert ord(g.character) == g.unicode


def test_jamo_codepoints_follow_unicode():
    for pos, block, prefix in (("choseong", 0x1100, "CHOSEONG"), ("jungseong", 0x1161, "JUNGSEONG"),
                               ("jongseong", 0x11A8, "JONGSEONG")):
        base = [g for g in ALL if g.position == pos and g.variant is None]
        for i, g in enumerate(base):
            assert g.unicode == block + i
            name = unicodedata.name(chr(g.unicode))
            assert name.startswith(f"HANGUL {prefix} ")
            assert unicodedata.name(g.character).split()[-1] == name.split()[-1]


def test_variant_examples_contain_the_jamo():
    for g in ALL:
        if not g.variant:
            continue
        cho, jung, jong = decompose(g.example)
        idx = {"choseong": cho, "jungseong": jung, "jongseong": jong}[g.position]
        base = {"choseong": 0x1100, "jungseong": 0x1161, "jongseong": 0x11A8}[g.position]
        assert idx == g.unicode - base, g.glyphId
        r = g.region
        assert 0 <= r.x and 0 <= r.y and r.x + r.w <= 1 and r.y + r.h <= 1


def test_compose_roundtrip():
    assert compose(0, 0, None) == "가" and compose(18, 20, 26) == "힣" and compose(0, 0, 3) == "간"
    assert decompose("한") == (18, 0, 3)


def test_every_character_is_printable_with_label_font():
    cmap = label_font_codepoints()
    missing = {g.glyphId for g in ALL if ord(g.character) not in cmap or (g.example and ord(g.example) not in cmap)}
    assert not missing


def test_resolve_keeps_catalogue_order_and_rejects_unknown():
    glyphs = resolve(["latin-lower", "hangul-choseong"])
    assert glyphs[0].glyphId == "CHO-1100" and glyphs[-1].character == "z"
    with pytest.raises(ValueError):
        resolve(["nope"])
