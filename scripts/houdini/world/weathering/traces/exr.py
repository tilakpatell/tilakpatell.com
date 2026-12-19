"""OpenEXR files from numpy alone: scanline, ZIP compression, half or float.

The PC's own Python has numpy and nothing for EXR, and hython is too slow to
start for every map. This writes what Karma, Houdini and Nuke read: a
scanline file, 16 lines a chunk, compressed with zlib after OpenEXR's byte
split and predictor (compression 3, ZIP_COMPRESSION). It can be written a
band of rows at a time, so a 2 mm map of 20 m never has to sit in memory
whole.

    w = Writer(path, width, height, ("A", "B", "G", "R"), half=True)
    w.write_rows(rows)       # rows: (n, width, channels), top row first
    w.close()

    write(path, {"R": r, "G": g})        # small maps, in one call
    read(path) -> {"R": array, ...}      # this module's own files, for tests

Channels are stored in alphabetical order, as the format wants; give them in
any order and the writer sorts them. Row 0 is the top (north) row, which is
EXR's own order (increasing y).
"""
import struct
import zlib

import numpy as np

LINES = 16  # ZIP_COMPRESSION packs 16 scanlines a chunk
HALF, FLOAT = 1, 2


def _attr(name, kind, data):
    return name.encode() + b"\0" + kind.encode() + b"\0" + struct.pack("<i", len(data)) + data


def _header(width, height, names, pixel_type):
    chl = b"".join(n.encode() + b"\0" + struct.pack("<iBBBBii", pixel_type, 0, 0, 0, 0, 1, 1)
                   for n in names) + b"\0"
    box = struct.pack("<iiii", 0, 0, width - 1, height - 1)
    head = struct.pack("<ii", 20000630, 2)  # magic, version 2, scanline, short names
    head += _attr("channels", "chlist", chl)
    head += _attr("compression", "compression", bytes([3]))
    head += _attr("dataWindow", "box2i", box)
    head += _attr("displayWindow", "box2i", box)
    head += _attr("lineOrder", "lineOrder", bytes([0]))
    head += _attr("pixelAspectRatio", "float", struct.pack("<f", 1.0))
    head += _attr("screenWindowCenter", "v2f", struct.pack("<ff", 0.0, 0.0))
    head += _attr("screenWindowWidth", "float", struct.pack("<f", 1.0))
    return head + b"\0"


def _pack(block):
    """OpenEXR's ZIP: split bytes even/odd, then delta-code, then zlib."""
    raw = np.frombuffer(block, dtype=np.uint8)
    split = np.concatenate([raw[0::2], raw[1::2]])
    pred = split.copy()
    if len(split) > 1:
        pred[1:] = (split[1:].astype(np.int16) - split[:-1].astype(np.int16) + 384) & 255
    out = zlib.compress(pred.tobytes(), 6)
    return out if len(out) < len(block) else block


def _unpack(data, size):
    if len(data) == size:
        return data
    pred = np.frombuffer(zlib.decompress(data), dtype=np.uint8)
    split = np.empty_like(pred)
    acc = int(pred[0])
    split[0] = acc
    d = pred[1:].astype(np.int64) - 128
    split[1:] = ((acc + np.cumsum(d)) & 255).astype(np.uint8)
    half = (len(split) + 1) // 2
    raw = np.empty_like(split)
    raw[0::2] = split[:half]
    raw[1::2] = split[half:]
    return raw.tobytes()


class Writer:
    def __init__(self, path, width, height, names, half=True):
        self.path, self.w, self.h = path, int(width), int(height)
        self.order = sorted(range(len(names)), key=lambda i: names[i])
        self.names = [names[i] for i in self.order]
        self.dtype = np.float16 if half else np.float32
        self.f = open(path, "wb")
        self.f.write(_header(self.w, self.h, self.names, HALF if half else FLOAT))
        self.chunks = (self.h + LINES - 1) // LINES
        self.table_at = self.f.tell()
        self.f.write(b"\0" * 8 * self.chunks)
        self.offsets = []
        self.pending = np.zeros((0, self.w, len(names)), self.dtype)
        self.y = 0

    def write_rows(self, rows):
        rows = np.asarray(rows)
        if rows.ndim == 2:
            rows = rows[:, :, None]
        assert rows.shape[1] == self.w, (rows.shape, self.w)
        self.pending = np.concatenate([self.pending, rows.astype(self.dtype)], axis=0)
        while len(self.pending) >= LINES or (len(self.pending) and self.y + len(self.pending) >= self.h):
            n = min(LINES, len(self.pending))
            self._chunk(self.pending[:n])
            self.pending = self.pending[n:]

    def _chunk(self, rows):
        # per line: every channel's pixels in turn, channels sorted by name
        block = np.ascontiguousarray(rows[:, :, self.order].transpose(0, 2, 1)).tobytes()
        data = _pack(block)
        self.offsets.append(self.f.tell())
        self.f.write(struct.pack("<ii", self.y, len(data)) + data)
        self.y += len(rows)

    def close(self):
        if len(self.pending):
            self._chunk(self.pending)
            self.pending = self.pending[:0]
        assert self.y == self.h, f"{self.path}: wrote {self.y} rows of {self.h}"
        self.f.seek(self.table_at)
        self.f.write(struct.pack(f"<{len(self.offsets)}Q", *self.offsets))
        self.f.close()


def write(path, channels, half=True):
    """channels: {name: (height, width) array}. Row 0 is the top row."""
    names = list(channels)
    stack = np.stack([np.asarray(channels[n], dtype=np.float32) for n in names], axis=-1)
    w = Writer(path, stack.shape[1], stack.shape[0], names, half=half)
    for y in range(0, stack.shape[0], 256):
        w.write_rows(stack[y:y + 256])
    w.close()


def read(path):
    """Reads files this module wrote (scanline, ZIP or none, half or float)."""
    with open(path, "rb") as f:
        buf = f.read()
    assert struct.unpack_from("<i", buf, 0)[0] == 20000630
    at, attrs = 8, {}
    while buf[at] != 0:
        e = buf.index(b"\0", at)
        name = buf[at:e].decode()
        e2 = buf.index(b"\0", e + 1)
        size = struct.unpack_from("<i", buf, e2 + 1)[0]
        attrs[name] = buf[e2 + 5:e2 + 5 + size]
        at = e2 + 5 + size
    at += 1
    chl, chans, i = attrs["channels"], [], 0
    while chl[i] != 0:
        e = chl.index(b"\0", i)
        chans.append((chl[i:e].decode(), struct.unpack_from("<i", chl, e + 1)[0]))
        i = e + 1 + 16
    x0, y0, x1, y1 = struct.unpack("<iiii", attrs["dataWindow"])
    w, h = x1 - x0 + 1, y1 - y0 + 1
    comp = attrs["compression"][0]
    lines = {0: 1, 3: 16}[comp]
    n = (h + lines - 1) // lines
    offs = struct.unpack_from(f"<{n}Q", buf, at)
    out = {c: np.zeros((h, w), np.float32) for c, _ in chans}
    for o in offs:
        y, size = struct.unpack_from("<ii", buf, o)
        rows = min(lines, h - (y - y0))
        bpp = sum(2 if t == HALF else 4 for _, t in chans)
        raw = _unpack(buf[o + 8:o + 8 + size], rows * w * bpp)
        p = 0
        for r in range(rows):
            for c, t in chans:
                dt, nb = (np.float16, 2) if t == HALF else (np.float32, 4)
                out[c][y - y0 + r] = np.frombuffer(raw, dt, w, p)
                p += w * nb
    return out
