"""The hyperspace tunnel's near-wall detail: a small block of billows and wisps that tiles every
way, made in Houdini, for the march to read near the camera only, where the solved gas's cells
are hundreds of pixels across at 4K (src/components/hyperspace3d/tunnelVolume.js).

Clouds seen up close, as current games draw them: the big shapes from the solve, and a small
tiling volume of detail eating into their edges, carried along with the flow. Every field here is
periodic on the block (Worley and Perlin noise with whole periods), so it repeats with no seam.
Nothing in it is drawn out: puffs and wisps, never streaks (the owner, 17 December 2026: "I don't
like the white streaks"; the standard: nothing longer than about five times its width).

Writes <out>/detail-<n>.png, one slice atlas as the tunnel's cube is (src/lib/three/sliceAtlas.js:
n slices of n x n, `cols` across), its red the detail, linear (value / top, so its mean is kept
through the mips), and detail-<n>.json: size, cols, rows, top, mean and the seed.

  hython -j 4 scripts/houdini/ships/hyperspace_detail.py --out <dir> [--n 128] [--seed 7]
"""

import argparse
import json
import math
import os
import struct
import time
import zlib

import hou
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("--out", required=True)
ap.add_argument("--n", type=int, default=128)
ap.add_argument("--seed", type=int, default=7)
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
N = args.n
t0 = time.time()
say = lambda *a: print(f"[{time.time() - t0:6.1f}s]", *a, flush=True)

geo = hou.node("/obj").createNode("geo", "detail")
vol = geo.createNode("volume", "block")
vol.parm("name").set("density")
vol.parmTuple("size").set((1, 1, 1))
vol.parmTuple("t").set((0.5, 0.5, 0.5))
vol.parm("uniformsamples").set("xyz")
vol.parmTuple("samplediv").set((N, N, N))

wr = geo.createNode("volumewrangle", "billows")
wr.setInput(0, vol)
wr.parm("snippet").set(f"""
int seed = {args.seed};
// billows: puffs at two sizes, each a cell of periodic Worley noise, rounded
float puff(vector p; int k; int s) {{
    int sd = s; float f1, f2;
    wnoise(p * k, sd, f1, f2, k, k, k);
    return 1.0 - smooth(0.0, 0.9, f1);
}}
// wisps: periodic Perlin, three octaves, eating into the puffs' edges
float wisp(vector p; int k; int s) {{
    float a = 0, w = 0.5;
    for (int o = 0; o < 3; o++) {{
        int kk = k << o;
        a += w * (pnoise(p * kk + set(s * 1.7, s * 3.1, s * 5.3), kk, kk, kk) - 0.5);
        w *= 0.5;
    }}
    return a;
}}
vector p = @P;
float b = 0.6 * puff(p, 4, seed) + 0.4 * puff(p, 8, seed + 11);
float e = wisp(p, 8, seed + 23);
f@density = smooth(0.18, 0.72, b + 0.55 * e);
""")
geo_out = wr.geometry()
prim = next(p for p in geo_out.prims() if isinstance(p, hou.Volume))
res = prim.resolution()
say("cooked", res)
a = np.array(prim.allVoxels(), np.float32).reshape(res[2], res[1], res[0])  # (z, y, x): x fastest
mean = float(a.mean())
top = float(np.quantile(a, 0.999)) or 1.0
say(f"mean {mean:.3f}, top {top:.3f}, empty share {(a < 0.02).mean():.2f}")

cols = 1 << math.ceil(math.log2(math.sqrt(N)))
rows = math.ceil(N / cols)
atlas = np.zeros((rows * N, cols * N, 4), np.uint8)
enc = np.clip(np.rint(np.clip(a / top, 0, 1) * 255), 0, 255).astype(np.uint8)
for z in range(N):
    c, r = z % cols, z // cols
    tile = atlas[r * N:(r + 1) * N, c * N:(c + 1) * N]
    tile[..., 0] = enc[z]
    tile[..., 1] = enc[z]
    tile[..., 2] = enc[z]
    tile[..., 3] = 255


def write_png(path, rgba):
    h, w, _ = rgba.shape
    raw = b"".join(b"\x00" + rgba[y].tobytes() for y in range(h))
    chunk = lambda tag, data: struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(raw, 6)))
        f.write(chunk(b"IEND", b""))


write_png(os.path.join(args.out, f"detail-{N}.png"), atlas)
meta = {"size": N, "cols": cols, "rows": rows, "top": top, "mean": mean, "seed": args.seed, "houdini": hou.applicationVersionString(), "from": "scripts/houdini/ships/hyperspace_detail.py"}
with open(os.path.join(args.out, f"detail-{N}.json"), "w") as f:
    json.dump(meta, f, indent=1)
# a middle slice, to look at
mid = enc[N // 2]
write_png(os.path.join(args.out, f"detail-{N}-slice.png"), np.stack([mid, mid, mid, np.full(mid.shape, 255, np.uint8)], -1))
say("wrote", f"detail-{N}.png", meta)
