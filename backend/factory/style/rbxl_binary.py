"""Reader for Roblox's binary place/model format (.rbxl / .rbxm).

Implements the documented chunk format (header, META/SSTR/INST/PROP/PRNT/END chunks, LZ4 or
ZSTD compression, interleaved/zigzag integer arrays, rotated-sign floats). Only the property
types needed for style extraction are decoded; every other property chunk is skipped safely,
because each PROP chunk is self-contained.

Output: a list of nodes `{"class": str, "name": str, "props": {...}}` in the same shape that
`extract_from_style_json` consumes (colours as 0-255 triples, UDim as (scale, offset)).
Cross-validated against the binary/XML pairs in rojo-rbx/rbx-test-files.
"""

from __future__ import annotations

import struct
from dataclasses import dataclass, field
from typing import Any

import lz4.block
import zstandard

MAGIC = b"<roblox!"
SIGNATURE = b"\x89\xff\r\n\x1a\n"
ZSTD_MAGIC = b"\x28\xb5\x2f\xfd"
MAX_CHUNK = 512 * 1024 * 1024


class BinaryFormatError(ValueError):
    pass


class _Reader:
    def __init__(self, data: bytes) -> None:
        self.data = data
        self.pos = 0

    def take(self, n: int) -> bytes:
        if n < 0 or self.pos + n > len(self.data):
            raise BinaryFormatError("unexpected end of chunk")
        out = self.data[self.pos : self.pos + n]
        self.pos += n
        return out

    def u8(self) -> int:
        return self.take(1)[0]

    def u16(self) -> int:
        return struct.unpack("<H", self.take(2))[0]

    def u32(self) -> int:
        return struct.unpack("<I", self.take(4))[0]

    def i32(self) -> int:
        return struct.unpack("<i", self.take(4))[0]

    def f32(self) -> float:
        return struct.unpack("<f", self.take(4))[0]

    def string(self) -> bytes:
        return self.take(self.u32())

    # Interleaved arrays: N big-endian 32-bit values stored byte-plane by byte-plane.
    def _interleaved_u32(self, n: int) -> list[int]:
        raw = self.take(4 * n)
        return [(raw[i] << 24) | (raw[n + i] << 16) | (raw[2 * n + i] << 8) | raw[3 * n + i] for i in range(n)]

    def ints(self, n: int) -> list[int]:
        return [(v >> 1) ^ -(v & 1) for v in self._interleaved_u32(n)]

    def uints(self, n: int) -> list[int]:
        return self._interleaved_u32(n)

    def floats(self, n: int) -> list[float]:
        out = []
        for v in self._interleaved_u32(n):
            bits = ((v >> 1) | (v << 31)) & 0xFFFFFFFF  # undo rotated sign bit
            out.append(struct.unpack(">f", bits.to_bytes(4, "big"))[0])
        return out

    def refs(self, n: int) -> list[int]:
        acc, out = 0, []
        for d in self.ints(n):
            acc += d
            out.append(acc)
        return out


def _decompress(compressed: bytes, size: int) -> bytes:
    if compressed[:4] == ZSTD_MAGIC:
        return zstandard.ZstdDecompressor().decompress(compressed, max_output_size=size)
    return lz4.block.decompress(compressed, uncompressed_size=size)


@dataclass
class _Class:
    name: str
    referents: list[int]


@dataclass
class BinaryModel:
    classes: dict[int, _Class] = field(default_factory=dict)
    props: dict[int, dict[str, Any]] = field(default_factory=dict)  # referent -> props
    class_of: dict[int, str] = field(default_factory=dict)
    parent: dict[int, int] = field(default_factory=dict)

    def nodes(self) -> list[dict[str, Any]]:
        out = []
        for ref, cls in self.class_of.items():
            props = dict(self.props.get(ref, {}))
            out.append(
                {
                    "class": cls,
                    "name": props.pop("Name", ""),
                    "props": props,
                    "ref": ref,
                    "parent": self.parent.get(ref, -1),
                }
            )
        return out


# Property type ids (Roblox binary format).
T_STRING, T_BOOL, T_INT32, T_FLOAT32, T_FLOAT64, T_UDIM = 0x01, 0x02, 0x03, 0x04, 0x05, 0x06
T_COLOR3, T_ENUM, T_COLORSEQ, T_COLOR3U8, T_FONT = 0x0C, 0x12, 0x16, 0x1A, 0x20

# Only these properties are decoded; everything else is skipped.
WANTED = {
    "Name": {T_STRING},
    "Source": {T_STRING},
    "BackgroundColor3": {T_COLOR3, T_COLOR3U8},
    "TextColor3": {T_COLOR3, T_COLOR3U8},
    "TextStrokeColor3": {T_COLOR3, T_COLOR3U8},
    "ImageColor3": {T_COLOR3, T_COLOR3U8},
    "BorderColor3": {T_COLOR3, T_COLOR3U8},
    "Color": {T_COLOR3, T_COLOR3U8, T_COLORSEQ},
    "BackgroundTransparency": {T_FLOAT32},
    "BorderSizePixel": {T_INT32},
    "TextSize": {T_FLOAT32},
    "TextScaled": {T_BOOL},
    "Thickness": {T_FLOAT32},
    "CornerRadius": {T_UDIM},
    "FontFace": {T_FONT},
    "Font": {T_ENUM},
}


def _decode_values(r: _Reader, type_id: int, n: int) -> list[Any] | None:
    if type_id == T_STRING:
        return [r.string() for _ in range(n)]
    if type_id == T_BOOL:
        return [b != 0 for b in r.take(n)]
    if type_id == T_INT32:
        return r.ints(n)
    if type_id == T_FLOAT32:
        return r.floats(n)
    if type_id == T_FLOAT64:
        return [struct.unpack("<d", r.take(8))[0] for _ in range(n)]
    if type_id == T_UDIM:
        scales, offsets = r.floats(n), r.ints(n)
        return list(zip(scales, offsets, strict=True))
    if type_id == T_COLOR3:
        rs, gs, bs = r.floats(n), r.floats(n), r.floats(n)
        return [(rr * 255, gg * 255, bb * 255) for rr, gg, bb in zip(rs, gs, bs, strict=True)]
    if type_id == T_COLOR3U8:
        rs, gs, bs = r.take(n), r.take(n), r.take(n)
        return list(zip(rs, gs, bs, strict=True))
    if type_id == T_ENUM:
        return r.uints(n)
    if type_id == T_COLORSEQ:
        out = []
        for _ in range(n):
            count = r.u32()
            if count > 64:
                raise BinaryFormatError("implausible ColorSequence")
            kps = [struct.unpack("<5f", r.take(20)) for _ in range(count)]
            out.append([(k[1] * 255, k[2] * 255, k[3] * 255) for k in kps])
        return out
    if type_id == T_FONT:
        out = []
        for _ in range(n):
            family = r.string().decode("utf-8", "replace")
            weight = r.u16()
            style = r.u8()
            r.string()  # cached face id
            out.append({"family": family, "weight": weight, "style": style})
        return out
    return None


def parse(data: bytes) -> BinaryModel:
    if data[:8] != MAGIC or data[8:14] != SIGNATURE:
        raise BinaryFormatError("not a Roblox binary file")
    hdr = _Reader(data)
    hdr.take(14)
    if hdr.u16() != 0:
        raise BinaryFormatError("unsupported binary format version")
    hdr.i32()  # class count
    hdr.i32()  # instance count
    hdr.take(8)
    model = BinaryModel()
    while hdr.pos < len(data):
        name = hdr.take(4)
        clen, ulen = hdr.u32(), hdr.u32()
        hdr.take(4)
        if ulen > MAX_CHUNK:
            raise BinaryFormatError("chunk too large")
        body = hdr.take(ulen) if clen == 0 else _decompress(hdr.take(clen), ulen)
        r = _Reader(body)
        if name == b"END\x00":
            break
        if name == b"INST":
            cid = r.u32()
            cname = r.string().decode("utf-8", "replace")
            r.u8()  # object format (1 = service)
            count = r.u32()
            refs = r.refs(count)
            model.classes[cid] = _Class(cname, refs)
            for ref in refs:
                model.class_of[ref] = cname
        elif name == b"PROP":
            cid = r.u32()
            pname = r.string().decode("utf-8", "replace")
            type_id = r.u8()
            cls = model.classes.get(cid)
            if cls is None or pname not in WANTED or type_id not in WANTED[pname]:
                continue
            try:
                values = _decode_values(r, type_id, len(cls.referents))
            except BinaryFormatError:
                continue  # unexpected layout for this property: skip, never guess
            if values is None:
                continue
            for ref, value in zip(cls.referents, values, strict=True):
                model.props.setdefault(ref, {})[pname] = value
        elif name == b"PRNT":
            r.u8()
            count = r.u32()
            children, parents = r.refs(count), r.refs(count)
            model.parent.update(zip(children, parents, strict=True))
    return model


def to_style_nodes(model: BinaryModel) -> tuple[list[dict[str, Any]], list[str]]:
    """Normalise decoded properties into the style-JSON node shape used by the extractor."""
    from factory.style.extract import LEGACY_FONTS, font_family_from_url

    nodes, scripts = [], []
    for node in model.nodes():
        props: dict[str, Any] = {}
        for k, v in node["props"].items():
            if k == "Source":
                scripts.append(v.decode("utf-8", "replace"))
            elif k == "FontFace":
                props["FontFamily"] = font_family_from_url(v["family"])
                props["FontWeight"] = v["weight"]
            elif k == "Font":
                if "FontFace" not in node["props"]:
                    props["FontFamily"] = LEGACY_FONTS.get(int(v), f"enum:{int(v)}")
                    if "Bold" in props["FontFamily"]:
                        props.setdefault("FontWeight", 700)
            elif k == "Color" and isinstance(v, list):
                props["GradientColors"] = v
            elif k == "Name":
                continue
            else:
                props[k] = v.decode("utf-8", "replace") if isinstance(v, bytes) else v
        nodes.append({"class": node["class"], "props": props})
    return nodes, scripts
