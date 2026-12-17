"""Publish the planet's map: a new version folder under planet/map/, then current.json swapped to it.

    python publish.py <recipe planet.json> <refined map dir> <near dir> <planet/map dir>

Writes planet/map/vNNN/ (NNN one past the newest there) and never touches an older one:
  planet/height.npy        (6, N, N) float32, metres over the datum (the refined map, N = 4096: 2 km)
  planet/masks.npy         (6, N, N, 8) uint8: meta.masks names the channels (0..255 is 0..1)
  near/height.npy          (n, n) float32, the window round the region at 125 m (near.py)
  near/masks.npy           (n, n, 8) uint8, the same channels
  tiles/<L>/<face>/<tj>_<ti>.h.bin    raw uint16 little-endian, 256 x 256, row 0 first: h = heightMinM + v * heightStepM
  tiles/<L>/<face>/<tj>_<ti>.m.png    RGBA: rock, sand cover, salt, gravel
  tiles/<L>/<face>/<tj>_<ti>.w.png    RGBA: dunes, wind east, wind north (128 + v / windStepMS), province
  meta.json
Level L of the tiles has 256 * 2^L samples a face (the engine's lattice level L + 3, src/astra/planet/
lattice.js, N = 32). Levels 0 to 4 cover every face; 5 to 8 only the tiles that touch the near window,
filled from the window where it reaches and from the 2 km map (bilinear) where it does not.
Then planet/map/current.json is replaced (os.replace) to name the new version.
"""
import argparse
import json
import os
import shutil
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cube  # noqa: E402
from near import sample_face, ss  # noqa: E402

T0 = time.time()
CH = ["rock", "sand_cover", "salt", "gravel", "dunes", "wind_east", "wind_north", "province"]


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


def masks_planet(F, P):
    cover = ss(P["coverFromM"], P["coverToM"], F["sand"])
    salt = np.clip(F["salt"], 0, 1)
    prov = F["province"]
    rock = np.clip(np.maximum(F["rock"] * (1 - cover), np.isin(prov, (4, 6)) * 0.8), 0, 1) * (1 - salt)
    gravel = np.clip(1 - rock - cover - salt, 0, 1) * np.isin(prov, (1, 6, 7))
    dunes = cover * (F["dune"] > 0)
    return encode(rock, cover, salt, gravel, dunes, F["wind_east"], F["wind_north"], prov, P)


def encode(rock, cover, salt, gravel, dunes, we, wn, prov, P):
    u8 = lambda x: np.clip(np.round(x * 255), 0, 255).astype(np.uint8)
    w8 = lambda x: np.clip(np.round(128 + x / P["windStepMS"]), 0, 255).astype(np.uint8)
    return np.stack([u8(rock), u8(cover), u8(salt), u8(gravel), u8(dunes), w8(we), w8(wn), prov.astype(np.uint8)], axis=-1)


def box(a, k):
    if k == 1:
        return a
    s = a.shape
    return a.reshape(s[0] // k, k, s[1] // k, k, *s[2:]).mean(axis=(1, 3))


def write_tile(dirp, tj, ti, h, m, P):
    dirp.mkdir(parents=True, exist_ok=True)
    v = np.clip(np.round((h - P["heightMinM"]) / P["heightStepM"]), 0, 65535).astype(np.uint16)
    # raw little-endian uint16, row 0 first: a browser reads it as is (a canvas would cut a 16-bit PNG to 8 bits)
    (dirp / f"{tj}_{ti}.h.bin").write_bytes(v.astype("<u2").tobytes())
    Image.fromarray(np.ascontiguousarray(m[..., :4]), "RGBA").save(dirp / f"{tj}_{ti}.m.png", compress_level=6)
    Image.fromarray(np.ascontiguousarray(m[..., 4:]), "RGBA").save(dirp / f"{tj}_{ti}.w.png", compress_level=6)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("recipe")
    ap.add_argument("map")
    ap.add_argument("near")
    ap.add_argument("dest")
    a = ap.parse_args()
    recipe = json.loads(Path(a.recipe).read_text(encoding="utf-8"))
    P = recipe["publish"]
    T = P["tile"]
    src, nsrc, dest = Path(a.map), Path(a.near), Path(a.dest)
    dest.mkdir(parents=True, exist_ok=True)
    have = sorted(int(p.name[1:]) for p in dest.glob("v[0-9][0-9][0-9]") if p.is_dir())
    ver = f"v{(have[-1] + 1 if have else 1):03d}"
    tmp = dest / f".{ver}.partial"
    if tmp.exists():
        shutil.rmtree(tmp)
    (tmp / "planet").mkdir(parents=True)
    (tmp / "near").mkdir(parents=True)
    pmeta = json.loads((src / "meta.json").read_text())
    nmeta = json.loads((nsrc / "meta.json").read_text())
    N = pmeta["faceSamples"]

    F = {k: np.load(src / f"{k}.npy") for k in ("height", "sand", "salt", "rock", "province", "dune", "wind_east", "wind_north")}
    H = F["height"].astype(np.float32)
    M = masks_planet(F, P)
    np.save(tmp / "planet" / "height.npy", H)
    np.save(tmp / "planet" / "masks.npy", M)
    log("planet fields written")
    G = {k: np.load(nsrc / f"{k}.npy") for k in ("height", "rock", "sand_cover", "salt", "gravel", "dunes", "wind_east", "wind_north", "province")}
    nh = G["height"].astype(np.float32)
    nm = encode(G["rock"], G["sand_cover"], G["salt"], G["gravel"], np.clip(np.abs(G["dunes"]) / 50.0, 0, 1),
                G["wind_east"], G["wind_north"], G["province"], P)
    np.save(tmp / "near" / "height.npy", nh)
    np.save(tmp / "near" / "masks.npy", nm)
    log("near fields written")

    # tiles: levels 0..Lg over every face
    Lg = int(np.log2(N // T))
    count, size = 0, 0
    for L in range(Lg + 1):
        k = 2 ** (Lg - L)
        for f in range(6):
            hL = box(H[f], k)
            mL = box(M[f].astype(np.float32), k)
            mL[..., 7] = M[f][k // 2::k, k // 2::k, 7]
            mL = np.round(mL).astype(np.uint8)
            n = hL.shape[0] // T
            for tj in range(n):
                for ti in range(n):
                    write_tile(tmp / "tiles" / str(L) / str(f), tj, ti, hL[tj * T:(tj + 1) * T, ti * T:(ti + 1) * T], mL[tj * T:(tj + 1) * T, ti * T:(ti + 1) * T], P)
                    count += 1
        log(f"tiles level {L}: {6 * (2 ** L) ** 2}")
    # levels past it, round the near window
    face, NF, i0, j0, nn = nmeta["face"], nmeta["faceSamples"], nmeta["i0"], nmeta["j0"], nmeta["size"]
    Ln = Lg + int(np.log2(NF // N))
    for L in range(Lg + 1, Ln + 1):
        NL = T * 2 ** L
        k = NF // NL
        hw, mw = box(nh, k), box(nm.astype(np.float32), k)
        mw[..., 7] = nm[k // 2::k, k // 2::k, 7]
        mw = np.round(mw).astype(np.uint8)
        a0, b0 = i0 // k, j0 // k  # the window's first sample at this level
        w = nn // k
        cs = cube.centres(NL)
        for tj in range(b0 // T, (b0 + w - 1) // T + 1):
            for ti in range(a0 // T, (a0 + w - 1) // T + 1):
                S, Tt = np.meshgrid(cs[ti * T:(ti + 1) * T], cs[tj * T:(tj + 1) * T])
                ht = sample_face(H[None, face] if False else H, face, S, Tt)
                mt = np.stack([sample_face(M[..., c].astype(np.float32), face, S, Tt) for c in range(8)], axis=-1)
                mt[..., 7] = sample_face(M[..., 7], face, S, Tt, nearest=True)
                mt = np.round(mt).astype(np.uint8)
                # paste the window where it reaches
                y0, y1 = max(tj * T, b0), min((tj + 1) * T, b0 + w)
                x0, x1 = max(ti * T, a0), min((ti + 1) * T, a0 + w)
                ht[y0 - tj * T:y1 - tj * T, x0 - ti * T:x1 - ti * T] = hw[y0 - b0:y1 - b0, x0 - a0:x1 - a0]
                mt[y0 - tj * T:y1 - tj * T, x0 - ti * T:x1 - ti * T] = mw[y0 - b0:y1 - b0, x0 - a0:x1 - a0]
                write_tile(tmp / "tiles" / str(L) / str(face), tj, ti, ht, mt, P)
                count += 1
        log(f"tiles level {L} round the window")
    for p in (tmp / "tiles").rglob("*.*"):
        size += p.stat().st_size
    orbit = sum(p.stat().st_size for L in (0, 1) for p in (tmp / "tiles" / str(L)).rglob("*.*"))

    meta = {
        "what": "Tatooine's planet map, published (scripts/houdini/world/planet/publish.py): the whole planet at 2 km, the region's surroundings at 125 m, the land lane's region set in",
        "version": ver, "written": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "by": "tat-planet",
        "radiusM": pmeta["radiusM"], "radiusSource": recipe["body"]["radiusSource"],
        "planet": {"faceSamples": N, "medianCellKm": pmeta["medianCellKm"], "layout": pmeta["layout"], "latlon": pmeta["latlon"],
                   "height": "planet/height.npy, metres over the datum", "masks": "planet/masks.npy"},
        "near": {k: nmeta[k] for k in ("face", "faceSamples", "i0", "j0", "size", "cellM", "layout", "seam", "dunes")},
        "masks": {"channels": CH, "scale": "0..255 is 0..1, except wind_east and wind_north (m/s = (v - 128) * windStepMS) and province (the kind, as provinces)",
                  "windStepMS": P["windStepMS"], "provinces": pmeta["province"],
                  "how": {"rock": "bare rock: bedded rock not under sand, the ranges and badlands, steep ground (near)", "sand_cover": f"sand over {P['coverFromM']} to {P['coverToM']} m deep",
                          "salt": "salt crust", "gravel": "reg and gravel plain, old sea floor and badland fans not under rock, sand or salt",
                          "dunes": "planet: sand cover where the map has dunes; near: dune relief / 50 m"}},
        "tiles": {"tile": T, "levels": f"0..{Lg} every face, {Lg + 1}..{Ln} round the near window", "engineLevel": "L + 3 (src/astra/planet/lattice.js, N = 32)",
                  "name": "tiles/<L>/<face>/<tj>_<ti>.h.bin (uint16 LE), .m.png, .w.png", "heightMinM": P["heightMinM"], "heightStepM": P["heightStepM"],
                  "count": count, "bytes": size, "orbitBytes": orbit},
        "heightRangeM": pmeta["heightRangeM"], "oldSeaLevelM": pmeta.get("oldSeaLevelM"), "shares": pmeta.get("shares"),
        "region": pmeta.get("region"),
        "sources": {"map": str(src.as_posix()), "near": str(nsrc.as_posix()), "places": "planet/places.json", "wind": "planet/wind.json", "sizes": "planet/sizes.json"},
        "manifest": {"planet": pmeta.get("manifest"), "near": nmeta.get("manifest")},
    }
    meta["sphere"] = pmeta.get("sphere")
    (tmp / "meta.json").write_text(json.dumps(meta, indent=1), encoding="utf-8")
    sph = pmeta.get("sphere") or {}
    (tmp / "heights.json").write_text(json.dumps({
        "anchor": {"latDeg": sph.get("anchorLatDeg"), "lonDeg": sph.get("anchorLonDeg")},
        "radiusM": pmeta["radiusM"],
        "chart": "planet and near: cube-sphere faces (cube.py, src/astra/planet/cubeface.js), not a flat chart; the land lane's region and tiles: azimuthal equidistant about the anchor, x east, z true north, metres of arc. Both give radial heights over the same datum",
        "heights": "radial metres over the sphere of radiusM; the land lane's region datum",
        "tiles": [{"name": "planet", "file": "planet/height.npy", "faceSamples": N},
                  {"name": "near", "file": "near/height.npy", "face": face, "faceSamples": NF, "i0": i0, "j0": j0, "size": nn}],
    }, indent=1), encoding="utf-8")
    final = dest / ver
    os.replace(tmp, final)
    cur = dest / "current.new.json"
    cur.write_text(json.dumps({"version": ver, "path": f"{ver}/", "meta": f"{ver}/meta.json", "written": meta["written"]}, indent=1), encoding="utf-8")
    for _ in range(60):
        try:
            os.replace(cur, dest / "current.json")
            break
        except PermissionError:
            time.sleep(1)
    log(f"published {final}: {count} tiles, {size / 1e6:.0f} MB, orbit levels {orbit / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
