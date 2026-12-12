"""Loads the character sets from JSON and expands them into glyph entries.

Every character the studio knows comes from ``app/data``; nothing here lists characters itself.

Identity rules
--------------
* ``glyphId`` is unique across every set and is what the template prints and the scan maps back to.
  It is built from the set's prefix and the Unicode value (``LAT-0041``, ``SYL-AC00``), plus the
  form for positional jamo (``CHO-1100-V3``), so it can always be checked against ``unicode``.
* ``unicode`` is the code point the glyph stands for. Encoded glyphs (``encoded: true``) own their
  code point: no two encoded glyphs share one. Positional jamo forms have no code point of their
  own in Unicode, so they carry their jamo's conjoining code point with ``encoded: false`` and a
  ``variant``; the font build turns them into unencoded alternates such as ``uni1100.v3``.
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from functools import lru_cache
from typing import Any

from ..config import CHARSET_DIR, DATA_DIR
from .hangul import compose

CATEGORIES = {
    "hangul-jamo": "한글 자모",
    "hangul-syllable": "한글 완성형 음절",
    "latin": "영어",
    "digit": "숫자",
    "symbol": "특수문자",
}

POSITION_LABELS = {"choseong": "초성", "jungseong": "중성", "jongseong": "종성", "none": ""}


@dataclass(frozen=True)
class Region:
    x: float
    y: float
    w: float
    h: float


@dataclass(frozen=True)
class GlyphEntry:
    glyphId: str
    character: str
    unicode: int
    unicodeHex: str
    glyphName: str
    encoded: bool
    category: str
    position: str
    charsetId: str
    variant: str | None = None
    variantLabel: str | None = None
    example: str | None = None
    region: Region | None = None
    guide: str = "box"  # how the template guides the writer: box | latin | region

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        if self.region is None:
            d["region"] = None
        return d


@dataclass(frozen=True)
class Charset:
    id: str
    name: str
    description: str
    category: str
    position: str
    order: int
    default: bool
    glyphs: tuple[GlyphEntry, ...] = field(default_factory=tuple)

    def summary(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "category": self.category,
            "categoryLabel": CATEGORIES[self.category],
            "position": self.position,
            "order": self.order,
            "default": self.default,
            "count": len(self.glyphs),
        }


class CharsetError(ValueError):
    pass


def _hex(cp: int) -> str:
    return f"{cp:04X}"


def _glyph_name(cp: int, variant: str | None = None) -> str:
    base = f"uni{_hex(cp)}" if cp <= 0xFFFF else f"u{_hex(cp)}"
    return f"{base}.{variant.lower()}" if variant else base


def _load_json(path) -> dict[str, Any]:
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def _codepoints(spec: dict[str, Any]) -> list[int]:
    cps: list[int] = []
    for start, end in spec.get("ranges", []):
        a, b = int(start, 16), int(end, 16)
        if a > b:
            raise CharsetError(f"{spec['id']}: range {start}-{end} is reversed")
        cps.extend(range(a, b + 1))
    cps.extend(ord(ch) for ch in spec.get("characters", ""))
    return cps


def _encoded_glyphs(spec: dict[str, Any]) -> list[GlyphEntry]:
    guide = "latin" if spec["category"] in ("latin", "digit", "symbol") else "box"
    out = []
    for cp in _codepoints(spec):
        out.append(
            GlyphEntry(
                glyphId=f"{spec['glyphIdPrefix']}-{_hex(cp)}",
                character=chr(cp),
                unicode=cp,
                unicodeHex=f"U+{_hex(cp)}",
                glyphName=_glyph_name(cp),
                encoded=True,
                category=spec["category"],
                position=spec.get("position", "none"),
                charsetId=spec["id"],
                guide=guide,
            )
        )
    return out


def _example(example: dict[str, Any], position: str, jamo: dict[str, Any], tables: dict[str, Any]) -> str:
    def index_of(pos: str) -> int | None:
        value = example[pos]
        if value is None:
            return None
        if value == "self":
            if pos != position:
                raise CharsetError(f"example uses 'self' for {pos} while collecting {position}")
            return jamo["index"]
        for e in tables[pos]:
            if e["compat"] == value:
                return e["index"]
        raise CharsetError(f"unknown {pos} {value!r} in hangul-layout.json")

    cho, jung, jong = index_of("choseong"), index_of("jungseong"), index_of("jongseong")
    assert cho is not None and jung is not None
    return compose(cho, jung, jong)


def _jamo_glyphs(spec: dict[str, Any], tables: dict[str, Any], layout: dict[str, Any]) -> list[GlyphEntry]:
    position = spec["jamo"]["position"]
    form = spec["jamo"]["form"]
    prefix = spec["glyphIdPrefix"]
    out: list[GlyphEntry] = []
    for jamo in tables[position]:
        cp = int(jamo["codepoint"], 16)
        common = dict(
            character=jamo["compat"],
            unicode=cp,
            unicodeHex=f"U+{_hex(cp)}",
            category=spec["category"],
            position=position,
            charsetId=spec["id"],
        )
        if form == "base":
            out.append(GlyphEntry(glyphId=f"{prefix}-{_hex(cp)}", glyphName=_glyph_name(cp), encoded=True, **common))
            continue
        if form != "variants":
            raise CharsetError(f"{spec['id']}: unknown jamo form {form!r}")
        for v in layout["variants"][position]:
            if position == "jungseong":
                region = v["regionByClass"][jamo["vowelClass"]]
            else:
                region = v["region"]
            out.append(
                GlyphEntry(
                    glyphId=f"{prefix}-{_hex(cp)}-{v['id']}",
                    glyphName=_glyph_name(cp, v["id"]),
                    encoded=False,
                    variant=v["id"],
                    variantLabel=v["label"],
                    example=_example(v["example"], position, jamo, tables),
                    region=Region(**region),
                    guide="region",
                    **common,
                )
            )
    return out


@lru_cache(maxsize=1)
def load_charsets() -> dict[str, Charset]:
    tables = _load_json(DATA_DIR / "hangul-jamo.json")
    layout = _load_json(DATA_DIR / "hangul-layout.json")
    sets: dict[str, Charset] = {}
    for path in sorted(CHARSET_DIR.glob("*.json")):
        spec = _load_json(path)
        if spec["id"] != path.stem:
            raise CharsetError(f"{path.name}: id {spec['id']!r} must match the file name")
        if spec["category"] not in CATEGORIES:
            raise CharsetError(f"{path.name}: unknown category {spec['category']!r}")
        glyphs = _jamo_glyphs(spec, tables, layout) if "jamo" in spec else _encoded_glyphs(spec)
        if not glyphs:
            raise CharsetError(f"{path.name}: no characters")
        sets[spec["id"]] = Charset(
            id=spec["id"],
            name=spec["name"],
            description=spec.get("description", ""),
            category=spec["category"],
            position=spec.get("position", "none"),
            order=spec.get("order", 999),
            default=bool(spec.get("default", False)),
            glyphs=tuple(glyphs),
        )
    _check_identity(sets)
    return dict(sorted(sets.items(), key=lambda kv: (kv[1].order, kv[0])))


def _check_identity(sets: dict[str, Charset]) -> None:
    ids: dict[str, str] = {}
    codepoints: dict[int, str] = {}
    for cs in sets.values():
        for g in cs.glyphs:
            if g.glyphId in ids:
                raise CharsetError(f"glyphId {g.glyphId} appears in {ids[g.glyphId]} and {cs.id}")
            ids[g.glyphId] = cs.id
            if g.encoded:
                if g.unicode in codepoints:
                    raise CharsetError(f"U+{_hex(g.unicode)} appears in {codepoints[g.unicode]} and {cs.id}")
                codepoints[g.unicode] = cs.id


def resolve(set_ids: list[str]) -> list[GlyphEntry]:
    """Glyphs of the given sets, in catalogue order, each once."""
    sets = load_charsets()
    unknown = [s for s in set_ids if s not in sets]
    if unknown:
        raise CharsetError(f"unknown character set(s): {', '.join(unknown)}")
    wanted = set(set_ids)
    return [g for cs in sets.values() if cs.id in wanted for g in cs.glyphs]
