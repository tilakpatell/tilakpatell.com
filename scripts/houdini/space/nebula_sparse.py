"""A brick's fine tier stored sparse: only the tiles that hold dust or a front.

    py -3.12 scripts/houdini/space/nebula_sparse.py <bake dir>/<member> --size 768 [--tile 8] [--floor 6]

Reads atlas-<size>.png (the dense tier the bake wrote) and writes beside it:

- sparse-<size>-tiles.png: the kept tiles, each (tile + 1) voxels a side (the
  extra voxel is its neighbour's first, so a sample between two tiles filters
  as the dense volume does), packed in a cube of slots, slots^3 >= the tiles
  kept, as an ordinary slice atlas (sliceAtlas.js reads it unchanged);
- sparse-<size>-index.png: a cube of size / tile texels, one a tile: the slot
  it is stored in (r, g, b) or 255, 255, 255 where nothing is kept, and the
  march reads the bake's coarse tier there (its faint gas, at a few voxels);

and adds `sparse` to meta.json. A tile is kept where any of its voxels (its
apron's too) holds gas or dust above `floor` (of 255, the stored sqrt). Every
kept voxel is stored exactly; it checks so, and that nothing left out is
above the floor, and prints the share kept.
"""
import argparse
import json
import math
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))


def atlas_grid(n):
    """(nebula_lib.atlas_grid, without importing hou's side of it)"""
    cols = 1 << math.ceil(math.log2(math.sqrt(n)))
    return cols, math.ceil(n / cols)


def read_cube(png, n):
    a = np.asarray(Image.open(png).convert("RGBA"))
    cols, _ = atlas_grid(n)
    out = np.empty((n, n, n, 4), np.uint8)
    for z in range(n):
        r, c = divmod(z, cols)
        out[z] = a[r * n:(r + 1) * n, c * n:(c + 1) * n]
    return out


def write_cube(cube, png):
    n = cube.shape[0]
    cols, rows = atlas_grid(n)
    img = np.zeros((rows * n, cols * n, 4), np.uint8)
    img[..., 3] = 255
    for z in range(n):
        r, c = divmod(z, cols)
        img[r * n:(r + 1) * n, c * n:(c + 1) * n] = cube[z]
    Image.fromarray(img, "RGBA").save(png, compress_level=6)


def pack(vol, tile, floor):
    """vol [z, y, x, 4] -> (store, index, kept): the kept tiles and where each went."""
    n = vol.shape[0]
    t = n // tile
    side = tile + 1
    # (each tile reads one voxel past its high faces: the last tile's is its own edge again)
    pad = np.concatenate([vol, vol[-1:]], 0)
    pad = np.concatenate([pad, pad[:, -1:]], 1)
    pad = np.concatenate([pad, pad[:, :, -1:]], 2)
    loud = (np.maximum(pad[..., 0], pad[..., 1]) > floor)
    keep = np.zeros((t, t, t), bool)
    for z in range(t):
        for y in range(t):
            # (a tile's voxels and its apron, along x: its own run and the next tile's first)
            line = loud[z * tile:z * tile + side, y * tile:y * tile + side].any(axis=(0, 1))
            keep[z, y] = line[:n].reshape(t, tile).any(axis=1) | line[tile::tile][:t]
    kept = int(keep.sum())
    slots = max(1, math.ceil(kept ** (1 / 3) - 1e-9))
    while slots ** 3 < kept:
        slots += 1
    store = np.zeros((slots * side,) * 3 + (4,), np.uint8)
    store[..., 3] = 255
    index = np.full((t, t, t, 4), 255, np.uint8)
    for k, (z, y, x) in enumerate(zip(*np.nonzero(keep))):
        sz, rest = divmod(k, slots * slots)
        sy, sx = divmod(rest, slots)
        store[sz * side:(sz + 1) * side, sy * side:(sy + 1) * side, sx * side:(sx + 1) * side] = \
            pad[z * tile:z * tile + side, y * tile:y * tile + side, x * tile:x * tile + side]
        index[z, y, x, :3] = (sx, sy, sz)
    return store, index, keep, slots


def check(vol, store, index, keep, tile, floor):
    """Every voxel read back from the store as the dense volume has it; nothing left out above the floor."""
    n = vol.shape[0]
    side = tile + 1
    for z, y, x in zip(*np.nonzero(keep)):
        sx, sy, sz = (int(v) for v in index[z, y, x, :3])
        got = store[sz * side:sz * side + tile, sy * side:sy * side + tile, sx * side:sx * side + tile]
        want = vol[z * tile:(z + 1) * tile, y * tile:(y + 1) * tile, x * tile:(x + 1) * tile]
        if not np.array_equal(got, want):
            raise SystemExit(f"tile {z},{y},{x}: stored differs")
    t = n // tile
    lost = vol.reshape(t, tile, t, tile, t, tile, 4)[..., :2].max(axis=(1, 3, 5, 6))
    if (lost[~keep] > floor).any():
        raise SystemExit("a tile above the floor was left out")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("folder")
    ap.add_argument("--size", type=int, required=True)
    ap.add_argument("--tile", type=int, default=8)
    ap.add_argument("--floor", type=int, default=6)
    a = ap.parse_args()
    if a.size % a.tile:
        raise SystemExit(f"{a.size} is not a whole number of {a.tile}-voxel tiles")
    if a.size // a.tile > 255:
        raise SystemExit("too many tiles for an 8-bit index")
    vol = read_cube(os.path.join(a.folder, f"atlas-{a.size}.png"), a.size)
    store, index, keep, slots = pack(vol, a.tile, a.floor)
    if slots > 255:
        raise SystemExit("too many slots for an 8-bit index")
    check(vol, store, index, keep, a.tile, a.floor)
    tiles = f"sparse-{a.size}-tiles.png"
    idx = f"sparse-{a.size}-index.png"
    write_cube(store, os.path.join(a.folder, tiles))
    write_cube(index, os.path.join(a.folder, idx))
    meta_path = os.path.join(a.folder, "meta.json")
    with open(meta_path) as f:
        meta = json.load(f)
    t = a.size // a.tile
    meta["sparse"] = {"size": a.size, "tile": a.tile, "index": t, "slots": slots, "store": store.shape[0],
                      "kept": int(keep.sum()), "floor": a.floor, "tiles": tiles.replace(".png", ".webp"),
                      "indexFile": idx.replace(".png", ".webp")}
    with open(meta_path, "w") as f:
        json.dump(meta, f, indent=1)
    dense = a.size ** 3 * 4
    held = store.nbytes + index.nbytes
    print(json.dumps({"kept": round(float(keep.mean()), 4), "tiles": int(keep.sum()), "slots": slots,
                      "store": store.shape[0], "denseMB": round(dense / 2 ** 20), "sparseMB": round(held / 2 ** 20)}))


if __name__ == "__main__":
    main()
