"""Pack map v003's loose tile files into .t3tile (version 4 site-canonical #3527 16-byte header; v3 kept for parity).

    python pack_v003_t3tile_v4.py pack --input <dir>/tiles/7/0/111_74 --output 111_74.t3tile [--version 4] [--horizon ao.png] [--raw]
    python pack_v003_t3tile_v4.py test --tiles <bake dir> [--count 8] [--site <checkout of tilakpatell.com>]

Conventions match origin/main src/tatooine/land/v003Tile.js and scripts/world-factory/packV003.mjs (#3527):
- v3 header (12 B, <IBBHI):     magic T3TL; version u8 (3); codec u8 (0 raw / 1 Zstd); size u16 LE; raw bytes u32 LE.
- v4 header (16 B, <IBBHIB3s):  v3 12 B + flags u8 (bit 0 = wind, bit 1 = wear; default 0x03) + 3 reserved zero bytes.
- All half-resolution streams are size / 2 by a 2x2 box mean rounding halves up (Math.round).

    stream          ch  res   v3 / v4 (#3527 canonical, v4 raw = exact 1,048,576 B = 1.00 MiB)
    height           1  full  uint16 LE (h.bin)                                         131,072 B
    albedo           3  full  a.png RGB (sRGB bytes)                                    196,608 B
    masks0           4  half  m.png rock, sand, salt, gravel                             65,536 B
    masks1           4  half  n.png talus, pavement, silt, deposit                       65,536 B
    weatherWear      4  half  v.r varnish, v.b ledge, wind1 speed, e.r wear_dust         65,536 B  (PRESERVED in v4!)
    horizonAO        4  half  land-light RGBA (or open sky [255,255,128,128])            65,536 B
    categoricalId    1  full  areaId << 4 | physicsId (1..7 each)                        65,536 B
    scatterDensity   4  full  x.png sand depth, stones, boulders, plants                262,144 B
    wind (v4 bit 0)  4  half  w.png wind1 e, n, wind2 e, n                               65,536 B
    wear (v4 bit 1)  4  half  e.r wear_dust, e.g wear_streak, e.b wear_drift, v.g fresh  65,536 B
"""
import argparse
import glob
import os
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

try:
    import zstandard
except ImportError:                     # raw (codec 0) still works
    zstandard = None

MAGIC = 0x4C543354                      # "T3TL" little endian
HEADER_V3 = struct.Struct("<IBBHI")     # 12 B: magic, version, codec, size, raw bytes
HEADER_V4 = struct.Struct("<IBBHIB3s")  # 16 B: + flags u8 (0x03 = wind|wear) + 3 reserved zero bytes
HEADER = HEADER_V3                      # backward-compat alias for v3 tests
FLAG_WIND = 0x01
FLAG_WEAR = 0x02
FLAG_ALL_V4 = FLAG_WIND | FLAG_WEAR     # 0x03
ZSTD_LEVEL = 6
TILE = 256
V3 = (
    ("height", 2, False),
    ("albedo", 3, False),
    ("masks0", 4, True),
    ("masks1", 4, True),
    ("weatherWear", 4, True),
    ("horizonAO", 4, True),
    ("categoricalId", 1, False),
    ("scatterDensity", 4, False),
)
V4_OPT = (("wind", 4, True, FLAG_WIND), ("wear", 4, True, FLAG_WEAR))
LAYOUTS = {3: V3, 4: V3 + tuple((n, c, h) for n, c, h, _ in V4_OPT)}
OPEN_SKY = (255, 255, 128, 128)


def layout(version, size, flags=FLAG_ALL_V4):
    if version not in (3, 4):
        raise ValueError(f"unsupported .t3tile version {version}")
    if not (2 <= size <= TILE) or size % 2:
        raise ValueError(f"invalid .t3tile size {size}")
    if version == 4 and (flags & ~FLAG_ALL_V4):
        raise ValueError(f"unsupported .t3tile v4 flags {flags:#x}")
    streams = list(V3)
    if version == 4:
        for name, ch, half, bit in V4_OPT:
            if flags & bit:
                streams.append((name, ch, half))
    for name, ch, half in streams:
        w = size // 2 if half else size
        yield name, ch, w, w * w * ch   # height's "ch" is its bytes a sample


def box_half(a):
    """(H, W, C) uint8 -> (H/2, W/2, C): packV003.mjs boxHalf, Math.round of the 2 x 2 mean."""
    h, w = a.shape[0] // 2, a.shape[1] // 2
    q = a.reshape(h, 2, w, 2, -1).astype(np.uint16)
    return ((q.sum(axis=(1, 3)) + 2) // 4).astype(np.uint8)


def categorical(area, physics):
    for a in (area, physics):
        if np.any((a < 1) | (a > 7)):
            raise ValueError("invalid .t3tile categorical ID (0 is missing, above 7 unknown)")
    return ((area << 4) | physics).astype(np.uint8)


def streams_from_loose(prefix, version=4, horizon=None):
    """The loose files <prefix>.h.bin and <prefix>.{m,n,v,w,a,e,x}.png to the streams of one version."""
    def png(path):
        im = Image.open(path)
        if im.mode != "RGBA" or im.size != (TILE, TILE):
            raise ValueError(f"{path}: want {TILE} x {TILE} RGBA, got {im.size} {im.mode}")
        return np.asarray(im, np.uint8)

    h = Path(f"{prefix}.h.bin").read_bytes()
    if len(h) != TILE * TILE * 2:
        raise ValueError(f"{prefix}.h.bin: {len(h)} bytes")
    m, n, v, w, a, e, x = (png(f"{prefix}.{k}.png") for k in "mnvwaex")
    # Preserve v3 weatherWear in BOTH v3 and v4: [v.r varnish, v.b ledge, wind1 speed, e.r wear_dust]
    speed = np.minimum(255, np.floor(np.hypot(w[..., 0] - 128.0, w[..., 1] - 128.0) * 2.0 + 0.5)).astype(np.uint8)
    weather_wear = np.stack([v[..., 0], v[..., 2], speed, e[..., 0]], -1)
    ao = box_half(png(horizon)) if horizon else np.tile(np.array(OPEN_SKY, np.uint8), (TILE // 2, TILE // 2, 1))
    s = dict(
        height=np.frombuffer(h, "<u2").reshape(TILE, TILE),
        albedo=a[..., :3],
        masks0=box_half(m),
        masks1=box_half(n),
        weatherWear=box_half(weather_wear),
        horizonAO=ao,
        categoricalId=categorical(a[..., 3], e[..., 3]),
        scatterDensity=x,
    )
    if version == 4:
        wear4 = np.stack([e[..., 0], e[..., 1], e[..., 2], v[..., 1]], -1)
        s["wind"] = box_half(w)
        s["wear"] = box_half(wear4)
    return s


def encode(streams, version=4, size=TILE, compress=True, level=ZSTD_LEVEL):
    flags = 0
    if version == 4:
        if "wind" in streams and streams["wind"] is not None:
            flags |= FLAG_WIND
        if "wear" in streams and streams["wear"] is not None:
            flags |= FLAG_WEAR
    parts = []
    for name, ch, w, nbytes in layout(version, size, flags=flags):
        a = np.asarray(streams[name])
        want = np.uint16 if name == "height" else np.uint8
        if a.dtype.kind != "u" or a.dtype.itemsize != np.dtype(want).itemsize or a.nbytes != nbytes:
            raise ValueError(f"invalid {name} stream ({nbytes} bytes of {want.__name__} required, got {a.nbytes} {a.dtype})")
        if name == "categoricalId":
            categorical(a >> 4, a & 15)
        parts.append(np.ascontiguousarray(a, "<u2" if name == "height" else np.uint8).tobytes())
    raw = b"".join(parts)
    body, codec = raw, 0
    if compress and zstandard is not None:
        z = zstandard.ZstdCompressor(level=int(level), write_content_size=True).compress(raw)
        if len(z) < len(raw):
            body, codec = z, 1
    if version == 4:
        head = HEADER_V4.pack(MAGIC, version, codec, size, len(raw), flags, b"\x00\x00\x00")
    else:
        head = HEADER_V3.pack(MAGIC, version, codec, size, len(raw))
    return head + body


def decode(blob):
    if len(blob) < HEADER_V3.size:
        raise ValueError("truncated .t3tile header")
    magic, version, codec, size, nraw = HEADER_V3.unpack_from(blob)
    if magic != MAGIC or version not in (3, 4):
        raise ValueError("unsupported .t3tile format")
    if codec > 1:
        raise ValueError("unsupported .t3tile codec")
    flags = 0
    hdr_len = HEADER_V3.size
    if version == 4:
        if len(blob) < HEADER_V4.size:
            raise ValueError("truncated .t3tile header")
        _, _, _, _, _, flags, _res = HEADER_V4.unpack_from(blob)
        if flags & ~FLAG_ALL_V4:
            raise ValueError("unsupported .t3tile streams")
        hdr_len = HEADER_V4.size
    lay = list(layout(version, size, flags=flags))
    if nraw != sum(x[3] for x in lay):
        raise ValueError("invalid .t3tile payload length")
    body = blob[hdr_len:]
    raw = zstandard.ZstdDecompressor().decompress(body, max_output_size=nraw) if codec == 1 else body
    if len(raw) != nraw:
        raise ValueError("invalid .t3tile decoded length")
    out, off = dict(version=version, size=size, flags=flags), 0
    for name, ch, w, nbytes in lay:
        a = np.frombuffer(raw, "<u2" if name == "height" else np.uint8, count=nbytes // (2 if name == "height" else 1), offset=off)
        out[name] = a.reshape((w, w) if name in ("height", "categoricalId") else (w, w, ch))
        off += nbytes
    categorical(out["categoricalId"] >> 4, out["categoricalId"] & 15)
    return out


# ------------------------------------------------------------------------------------------------ test
def _sample(root, count):
    ps = sorted(glob.glob(os.path.join(root, "tiles", "7", "*", "*.h.bin")))
    if not ps:
        raise SystemExit(f"no level-7 tiles under {root}")
    return [p[:-len(".h.bin")] for p in ps[::max(1, len(ps) // count)]][:count]


def _site_parity(site, prefixes):
    """Verify byte-exact v3 AND v4 parity against site packV003.mjs and Zstd L6 parseV003Tile() round-trip."""
    mjs = Path(site) / "scripts" / "world-factory" / "packV003.mjs"
    tile_js = Path(site) / "src" / "tatooine" / "land" / "v003Tile.js"
    with tempfile.TemporaryDirectory() as d:
        js = Path(d) / "p.mjs"
        lines = [
            f"import {{ packV003 }} from {mjs.as_uri()!r}",
            f"import {{ parseV003Tile }} from {tile_js.as_uri()!r}",
            "import { readFile } from 'node:fs/promises'",
        ]
        for i, p in enumerate(prefixes):
            out3 = str(Path(d) / f"v3_{i}.t3tile")
            out4 = str(Path(d) / f"v4_{i}.t3tile")
            py4_z = str(Path(d) / f"py_v4z_{i}.t3tile")
            Path(py4_z).write_bytes(encode(streams_from_loose(p, 4), 4, compress=True))
            lines.append(f"await packV003({{ input: {p!r}, output: {out3!r}, version: 3, compress: false }})")
            lines.append(f"await packV003({{ input: {p!r}, output: {out4!r}, version: 4, compress: false }})")
            lines.append(f"const r3_{i} = await parseV003Tile(await readFile({out3!r}))")
            lines.append(f"const r4_{i} = await parseV003Tile(await readFile({out4!r}))")
            lines.append(f"const pz_{i} = await parseV003Tile(await readFile({py4_z!r}))")
            lines.append(f"if (pz_{i}.size !== 256 || pz_{i}.wind.length !== 65536 || pz_{i}.wear.length !== 65536) throw new Error('v4 zstd mismatch')")
            lines.append(f"for (const k of ['height','albedo','masks0','masks1','weatherWear','horizonAO','categoricalId','scatterDensity','wind','wear']) {{")
            lines.append(f"  if (r4_{i}[k].length !== pz_{i}[k].length) throw new Error('len mismatch ' + k)")
            lines.append(f"  for (let j = 0; j < r4_{i}[k].length; j++) if (r4_{i}[k][j] !== pz_{i}[k][j]) throw new Error('val mismatch ' + k + '@' + j)")
            lines.append("}")
        lines.append("console.log('SITE_V3_V4_ZSTD_PARITY_OK')")
        js.write_text("\n".join(lines), encoding="utf-8")
        r = subprocess.run(["node", str(js)], capture_output=True, text=True, timeout=120)
        if r.returncode:
            raise SystemExit("node failed: " + r.stderr[-1200:])
        for i, p in enumerate(prefixes):
            for ver, tag in ((3, "v3"), (4, "v4")):
                a = (Path(d) / f"{tag}_{i}.t3tile").read_bytes()
                b = encode(streams_from_loose(p, ver), ver, compress=False)
                assert a == b, f"v{ver} bytes differ from packV003.mjs on {p}: {len(a)} vs {len(b)} B"
        assert "SITE_V3_V4_ZSTD_PARITY_OK" in r.stdout, r.stdout
        print(f"site parity: {len(prefixes)} tiles byte-exact to packV003.mjs (v3 12B + v4 16B) and Zstd L{ZSTD_LEVEL} parsed by parseV003Tile()")


def test(root, count, site=None):
    prefixes = _sample(root, count)
    sizes = []
    for p in prefixes:
        s = streams_from_loose(p, 4)
        for compress in (False, True):
            blob = encode(s, 4, compress=compress)
            assert len(blob) >= 16 and blob[4] == 4 and blob[12] == FLAG_ALL_V4 and blob[13:16] == b"\x00\x00\x00"
            d = decode(blob)
            assert d["version"] == 4 and d["size"] == TILE and d["flags"] == FLAG_ALL_V4
            for name, *_ in layout(4, TILE):
                assert np.array_equal(d[name], s[name]), f"{p}: {name} differs after the round trip"
        sizes.append(len(blob))
        # Verify every channel independently against loose PNGs
        e, v, w = (np.asarray(Image.open(f"{p}.{k}.png"), np.float64) for k in "evw")
        half = lambda a: np.floor(a.reshape(128, 2, 128, 2).mean(axis=(1, 3)) + 0.5)   # noqa: E731
        speed = np.minimum(255, np.floor(np.hypot(w[..., 0] - 128.0, w[..., 1] - 128.0) * 2.0 + 0.5))
        for k, src in enumerate((v[..., 0], v[..., 2], speed, e[..., 0])):
            assert np.array_equal(d["weatherWear"][..., k], half(src)), f"{p}: weatherWear {k}"
        for k in range(4):
            assert np.array_equal(d["wind"][..., k], half(w[..., k])), f"{p}: wind {k}"
        for k, src in enumerate((e[..., 0], e[..., 1], e[..., 2], v[..., 1])):
            assert np.array_equal(d["wear"][..., k], half(src)), f"{p}: wear {k}"
    for bad, why in (
        (b"T3TL", "truncated"),
        (HEADER_V3.pack(MAGIC, 5, 0, 256, 0), "version"),
        (HEADER_V4.pack(MAGIC, 4, 0, 256, 0, 0x04, b"\x00\x00\x00"), "unknown flags"),
        (encode(streams_from_loose(prefixes[0], 4), 4, compress=False)[:-1], "short payload"),
    ):
        try:
            decode(bad)
            raise AssertionError(f"accepted a {why} file")
        except ValueError:
            pass
    s = streams_from_loose(prefixes[0], 4)
    s["categoricalId"] = s["categoricalId"].copy()
    s["categoricalId"][0, 0] = 0
    try:
        encode(s)
        raise AssertionError("accepted a missing class")
    except ValueError:
        pass
    raw = sum(x[3] for x in layout(4, TILE))
    assert raw == 1_048_576, f"expected exact 1,048,576 B raw, got {raw}"
    print(f"round trip: {len(prefixes)} tiles, 10 streams equal (raw and zstd L{ZSTD_LEVEL}={zstandard is not None}); "
          f"header 16 B (flags=0x03), raw payload {raw} B (1.00 MiB), file {min(sizes)}..{max(sizes)} B; bad inputs refused")
    if site:
        _site_parity(site, prefixes)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sp = ap.add_subparsers(dest="cmd", required=True)
    p = sp.add_parser("pack")
    p.add_argument("--input", required=True, help="path of the loose tile without .h.bin / .m.png ...")
    p.add_argument("--output", required=True)
    p.add_argument("--version", type=int, choices=(3, 4), default=4)
    p.add_argument("--horizon")
    p.add_argument("--raw", action="store_true")
    p.add_argument("--level", type=int, default=ZSTD_LEVEL)
    t = sp.add_parser("test")
    t.add_argument("--tiles", required=True)
    t.add_argument("--count", type=int, default=8)
    t.add_argument("--site")
    a = ap.parse_args()
    if a.cmd == "pack":
        blob = encode(streams_from_loose(a.input, a.version, a.horizon), a.version, compress=not a.raw, level=a.level)
        Path(a.output).write_bytes(blob)
        codec = f"zstd-L{a.level}" if blob[5] else "raw" + ("" if a.raw or zstandard else " (zstandard is not installed)")
        print(f"{a.output}: v{a.version} ({16 if a.version == 4 else 12}B hdr), {codec}, {len(blob)} B")
    else:
        test(a.tiles, a.count, a.site)


if __name__ == "__main__":
    sys.exit(main())
