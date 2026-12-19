"""Does a site camera see what the Houdini camera sees? Proved by depth, pixel for pixel.

    python scripts/tatooine/port/camera_check.py [--cameras walk,ground,wall] [--out <dir>] [--size 480x270]

For each camera of web/cameras (the shared export) it ray-marches the published 1 m land (land/mouth-v3 current, the same
heights land_tiles.py writes) from the camera as the export gives it (position, forward, up, right, focal length and sensor,
the stage frame: x east, y up, z = -north), and compares that depth with the depth.npy of the newest Houdini frame of
the same camera that was rendered on the same camera. Writes, per camera, <out>/<name>-overlay.jpg: the Houdini frame
with the edges of the heightfield's depth in red (the land the site's tiles hold) and the edges of Houdini's own depth in
cyan, so a camera that is off shows two skylines; and <name>-depth.jpg: the two depths side by side. Prints the agreement:
the share of pixels that hit land in both and whose depth agrees within 10%, and the skyline's mean difference in rows.

Houdini adds the wall meshes and ground patches over the 1 m land, so its depth is nearer than the land's where a scanned wall
or a stone stands; the skyline and the floor are the land's own, which is what a camera test needs.
"""

import argparse
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

sys.path.insert(0, str(Path(__file__).parent))
import web  # noqa: E402


def newest_depth(name, shot_eye, tol=2.0, pinned=None):
    """The newest render of this camera whose settings carry its eye (so the same camera, not an older stage's)."""
    if pinned:
        return web.SHARED / "renders" / pinned
    best = None
    for d in sorted((web.SHARED / "renders").iterdir(), key=lambda p: p.stat().st_mtime, reverse=True):
        if not re.search(rf"-{name}-morning-", d.name) or not (d / "depth.npy").exists() or not (d / "settings.json").exists():
            continue
        s = json.loads((d / "settings.json").read_text())
        eye = s.get("shotSpec", {}).get("eye")
        if not eye or abs(eye[0] - shot_eye[0]) > tol or abs(eye[1] - shot_eye[1]) > tol:
            continue
        best = d
        break
    return best


def march(cam, w, h, height, x0, north1, cell, far=6000.0, near=None, only_near=False):
    pos = np.array(cam["position"], float)
    f, r, u = (np.array(cam[k], float) for k in ("forward", "right", "up"))
    tx, ty = cam["sensorMm"][0] / 2 / cam["focalMm"], cam["sensorMm"][1] / 2 / cam["focalMm"]
    sx = (np.arange(w) + 0.5) / w * 2 - 1
    sy = 1 - (np.arange(h) + 0.5) / h * 2
    d = f[None, None, :] + r[None, None, :] * (sx[None, :, None] * tx) + u[None, None, :] * (sy[:, None, None] * ty)
    d = d.reshape(-1, 3)
    n = len(d)
    t = np.full(n, 0.05)
    hit = np.full(n, np.inf)
    alive = np.ones(n, bool)
    n_r, n_c = height.shape

    def below(idx, tt):
        p = pos[None, :] + d[idx] * tt[:, None]
        col = (p[:, 0] - x0) / cell
        row = (north1 - (-p[:, 2])) / cell
        inside = (col >= 0) & (col <= n_c - 1) & (row >= 0) & (row <= n_r - 1)
        g = map_coordinates(height, [np.clip(row, 0, n_r - 1), np.clip(col, 0, n_c - 1)], order=1, mode="nearest")
        if near is not None:  # the 0.25 m land where the ray is over it, the 1 m land elsewhere
            nh, nx0, nn1, nc = near
            nr, ncc = nh.shape
            c2, r2 = (p[:, 0] - nx0) / nc, (nn1 + p[:, 2]) / nc
            ok = (c2 >= 0) & (c2 <= ncc - 1) & (r2 >= 0) & (r2 <= nr - 1)
            if ok.any():
                g[ok] = map_coordinates(nh, [r2[ok], c2[ok]], order=1)
            if only_near:
                inside = ok
        return inside, p[:, 1] - g

    prev = t.copy()
    while alive.any():
        idx = np.nonzero(alive)[0]
        tt = t[idx]
        inside, above = below(idx, tt)
        crossed = inside & (above < 0)
        if crossed.any():
            ci = idx[crossed]
            lo, hi = prev[ci], tt[crossed]
            for _ in range(10):
                mid = 0.5 * (lo + hi)
                _, a = below(ci, mid)
                lo, hi = np.where(a > 0, mid, lo), np.where(a > 0, hi, mid)
            hit[ci] = 0.5 * (lo + hi)
            alive[ci] = False
        prev[idx] = tt
        step = np.maximum(0.25, 0.004 * tt)
        t[idx] = tt + step
        alive[idx[t[idx] > far]] = False
    return hit.reshape(h, w)


def edges(z):
    """Depth jumps: a neighbour 25% nearer or farther (or sky against land). A floor running off to the horizon has none."""
    a = np.log(np.where(np.isfinite(z), np.maximum(z, 0.05), 1e5))
    e = np.zeros(a.shape, bool)
    e[:, 1:] |= np.abs(a[:, 1:] - a[:, :-1]) > 0.25
    e[1:, :] |= np.abs(a[1:, :] - a[:-1, :]) > 0.25
    return e


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cameras", default="walk,ground,wall")
    ap.add_argument("--out")
    ap.add_argument("--size", default="480x270")
    ap.add_argument("--land", default="mouth-v3")
    ap.add_argument("--houdini", default="", help="name=render folder, comma separated, to pin the Houdini frame of a camera")
    ap.add_argument("--only-near", action="store_true", help="draw only the 0.25 m patch the materials harness loads (nothing beyond it)")
    ap.add_argument("--legacy-wall", action="store_true", help="also check stage/v3 cameras.usda wall as wall_stage_v3")
    ap.add_argument("--date", default=None)
    a = ap.parse_args()
    w, h = (int(v) for v in a.size.split("x"))
    cams = json.loads((web.WEB / "cameras" / web.pointer(web.WEB / "cameras") / "cameras.json").read_text())["cameras"]
    land = web.SHARED / "land" / a.land
    lv = land / web.pointer(land)
    meta = json.loads((lv / "meta.json").read_text())
    win = meta["window"]
    height = np.load(lv / "height.npy").astype(np.float32)
    x0, north1, cell = win["x0"], win["z0"] + win["size"], meta["cell"]
    nm = lv / "near"
    near = None
    if (nm / "height.npy").exists():
        nmeta = json.loads((nm / "meta.json").read_text())
        nw = nmeta["window"]
        near = (np.load(nm / "height.npy").astype(np.float32), nw["x0"], nw["z0"] + nw["size"], nmeta["cell"])
    pins = dict(p.split("=") for p in a.houdini.split(",") if p)
    if a.legacy_wall:
        import cameras as C
        cams["wall_stage_v3"] = C.parse((web.SHARED / "stage" / "v3" / "cameras.usda").read_text())["wall"]
    out = Path(a.out) if a.out else web.SHARED / "renders" / f"{a.date or __import__('time').strftime('%Y-%m-%d')}-camera-parity"
    out.mkdir(parents=True, exist_ok=True)
    report = {}
    tag = "-patch-only" if a.only_near else ""
    for name in a.cameras.split(","):
        cam = cams[name]
        shot = "wall" if name.startswith("wall") else name
        eye = [cam["position"][0], -cam["position"][2], cam["position"][1] - 1.7]  # shotSpec's eye: east, north, height
        src = newest_depth(shot, eye[:2], tol=2.0, pinned=pins.get(name))
        z = march(cam, w, h, height, x0, north1, cell, near=near, only_near=a.only_near)
        row = {"camera": name, "position": cam["position"], "forward": [round(v, 4) for v in cam["forward"]], "landHit": float(np.isfinite(z).mean())}
        if src is not None:
            dh = np.load(src / "depth.npy").astype(np.float32)
            dh = np.where(np.isfinite(dh) & (dh > 1e-3) & (dh < 1e8), dh, np.inf)
            fh, fw = dh.shape[:2]
            if (fh, fw) != (h, w):
                step_y, step_x = fh // h, fw // w
                dh = dh[: h * step_y : step_y, : w * step_x : step_x]
            both = np.isfinite(z) & np.isfinite(dh)
            ratio = np.abs(np.log(z[both] / dh[both]))
            sky_s, sky_h = (np.argmax(np.isfinite(m), axis=0) for m in (z, dh))
            row.update({"houdini": src.name, "bothHit": float(both.mean()), "within10pct": float((ratio < 0.0953).sum() / max(both.sum(), 1)),
                        "medianLogRatio": float(np.median(np.log(z[both] / dh[both]))) if both.any() else None,
                        "skylineMeanRows": float(np.abs(sky_s - sky_h).mean()), "houdiniSkyShare": float((~np.isfinite(dh)).mean()), "landSkyShare": float((~np.isfinite(z)).mean())})
            img = Image.open(src / "frame.png").convert("RGB").resize((w * 2, h * 2), Image.LANCZOS)
            im = np.asarray(img).copy()
            up = lambda m: np.kron(m, np.ones((2, 2), bool))
            im[up(edges(dh))] = (0, 255, 255)
            im[up(edges(z))] = (255, 0, 0)
            Image.fromarray(im).save(out / f"{name}{tag}-overlay.jpg", quality=92)
            norm = lambda m: np.clip(1 - np.log(np.where(np.isfinite(m), m, 1e5) / 1.0) / np.log(1e4), 0, 1)
            side = np.concatenate([norm(z), norm(dh)], 1)
            Image.fromarray((side * 255).astype(np.uint8)).resize((w * 4, h * 2), Image.NEAREST).save(out / f"{name}{tag}-depth.jpg", quality=92)
        report[name] = row
        print(json.dumps(row))
    (out / f"report{tag}.json").write_text(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
