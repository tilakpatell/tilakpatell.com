"""Read-only T35 Mos Eisley East-Ring Land provider extractor & SurfaceOracle verifier.

Closes the 290.44 m^2 uncovered portion of T35 east box X[-1226,-1207] Z[-2257,-2240]
by extracting the exact registered F481 Land quad mesh from pinned read-only USD layers
(registration.usdc + cuts.usdc), exporting t35-east-land-f481.{json,usdc}, and proving
0.0 m^2 uncovered + 0 internal open edges + live SurfaceOracle coverage.
"""
from __future__ import annotations

import hashlib
import json
import os
from pathlib import Path
import sys
import time

os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")
os.environ.setdefault("PXR_WORK_THREAD_LIMIT", "1")

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, Vt

OUT_DIR = Path(__file__).resolve().parent
MASTER = OUT_DIR.parents[1]
W = MASTER / "renders/2026-12-18-world-W001"
POINTS = W / "r002/registration.usdc"
CUTS = MASTER / "land/work/mgr-land-town-cuts/cuts.usdc"
META = MASTER / "placement/work/mgr-land-towns/t30-v001/native-terrain-t6u-metadata-v002.json"
TOWN_RING = MASTER / "town/work/mgr-town-T35/support-v001/town-ring.json"
REGISTERED = "/World/Land/region/mos_eisley/land"
N = 2049
SPLITS = {"A": ((0, 1, 2), (0, 2, 3)), "B": ((0, 1, 3), (1, 2, 3))}

CLIPS = {
    "t35-east": (-1226.0, -1207.0, -2257.0, -2240.0),
    "t30-shared-control": (-1226.0, -1218.6, -2244.4, -2240.0),
}
PINS = {
    "metadata": "920bf75190e3bcdf2a72cef8fee5ef7c67e9b02f91360d3fd69f686ae99394c4",
    "cuts": "bed72deac24d6df8a3ab45bc2ce521ecdb1a42f48faaed07517fd965626b7517",
    "town_ring": "3f00d4a788af4105189925904c0bc0f7cfb52a9469b4ea238df732ef94a8158f",
}


def sha256_file(path: Path) -> str:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def clip_area_xz(quad_pts: np.ndarray, box: tuple[float, float, float, float]) -> float:
    poly = [(float(p[0]), float(p[2])) for p in quad_pts]
    for axis, cut, sign in ((0, box[0], 1.0), (0, box[1], -1.0), (1, box[2], 1.0), (1, box[3], -1.0)):
        if not poly:
            return 0.0
        out = []
        for a, b in zip(poly, poly[1:] + poly[:1]):
            da, db = sign * (a[axis] - cut), sign * (b[axis] - cut)
            if (da >= 0.0) != (db >= 0.0):
                t = da / (da - db)
                out.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
            if db >= 0.0:
                out.append(b)
        poly = out
    if len(poly) < 3:
        return 0.0
    x0, z0 = poly[0]
    p = [(u - x0, v - z0) for u, v in poly]
    return abs(sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(p, p[1:] + p[:1]))) * 0.5


def ray_hit(rows: list[dict], x: float, z: float, split: str) -> list[dict]:
    hits = []
    for rec in rows:
        q = np.asarray(rec["worldXYZm"], dtype=np.float64)
        if not (q[:, 0].min() - 1e-9 <= x <= q[:, 0].max() + 1e-9
                and q[:, 2].min() - 1e-9 <= z <= q[:, 2].max() + 1e-9):
            continue
        for sub_idx, slots in enumerate(SPLITS[split]):
            a, b, c = q[list(slots)]
            ba, ca = b - a, c - a
            mat = np.array([[ba[0], ca[0]], [ba[2], ca[2]]], dtype=np.float64)
            det = mat[0, 0] * mat[1, 1] - mat[0, 1] * mat[1, 0]
            if abs(det) < 1e-18:
                continue
            u, v = np.linalg.solve(mat, [x - a[0], z - a[2]])
            if min(u, v, 1.0 - u - v) < -1e-9:
                continue
            n = np.cross(ba, ca)
            n = np.copysign(1.0, n[1]) * n / np.linalg.norm(n)
            hits.append({
                "face": rec["face"],
                "subtriangle": sub_idx,
                "Y": float(a[1] + u * ba[1] + v * ca[1]),
                "normal": n.tolist(),
            })
    return hits


def analyze_topology(rows: list[dict], box: tuple[float, float, float, float]) -> dict:
    """Count internal vs perimeter open edges using original point IDs."""
    edge_counts: dict[tuple[int, int], int] = {}
    pts_by_id: dict[int, list[float]] = {}
    for rec in rows:
        ids = rec["orderedPointIds"]
        for pid, xyz in zip(ids, rec["worldXYZm"]):
            pts_by_id[int(pid)] = xyz
        for a, b in zip(ids, ids[1:] + ids[:1]):
            e = (min(int(a), int(b)), max(int(a), int(b)))
            edge_counts[e] = edge_counts.get(e, 0) + 1
    x0, x1, z0, z1 = box
    internal_open = 0
    perimeter_edges = 0
    for (a, b), cnt in edge_counts.items():
        if cnt == 2:
            continue
        pa, pb = pts_by_id[a], pts_by_id[b]
        # An edge touching/crossing outside the box interior is a valid clip perimeter edge
        mid_x, mid_z = 0.5 * (pa[0] + pb[0]), 0.5 * (pa[2] + pb[2])
        inside_a = (x0 + 1e-4 < pa[0] < x1 - 1e-4) and (z0 + 1e-4 < pa[2] < z1 - 1e-4)
        inside_b = (x0 + 1e-4 < pb[0] < x1 - 1e-4) and (z0 + 1e-4 < pb[2] < z1 - 1e-4)
        inside_m = (x0 + 1e-4 < mid_x < x1 - 1e-4) and (z0 + 1e-4 < mid_z < z1 - 1e-4)
        if inside_a or inside_b or inside_m:
            internal_open += 1
        else:
            perimeter_edges += 1
    return {
        "unique_vertices": len(pts_by_id),
        "total_edges": len(edge_counts),
        "shared_interior_edges": sum(1 for c in edge_counts.values() if c == 2),
        "perimeter_clip_edges": perimeter_edges,
        "internal_open_edges": internal_open,
        "watertight_inside_box": internal_open == 0,
    }


def export_usdc(rows: list[dict], out_path: Path) -> None:
    if out_path.exists():
        out_path.unlink()
    stage = Usd.Stage.CreateNew(str(out_path))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    mesh = UsdGeom.Mesh.Define(stage, "/World/Land/region/mos_eisley/t35_east_clip")
    pid_to_local: dict[int, int] = {}
    pts: list[Gf.Vec3f] = []
    counts: list[int] = []
    indices: list[int] = []
    for rec in rows:
        counts.append(4)
        for pid, xyz in zip(rec["orderedPointIds"], rec["worldXYZm"]):
            pid = int(pid)
            if pid not in pid_to_local:
                pid_to_local[pid] = len(pts)
                pts.append(Gf.Vec3f(float(xyz[0]), float(xyz[1]), float(xyz[2])))
            indices.append(pid_to_local[pid])
    mesh.CreatePointsAttr(Vt.Vec3fArray(pts))
    mesh.CreateFaceVertexCountsAttr(Vt.IntArray(counts))
    mesh.CreateFaceVertexIndicesAttr(Vt.IntArray(indices))
    mesh.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
    mesh.CreateOrientationAttr(UsdGeom.Tokens.rightHanded)
    stage.GetRootLayer().Save()


def verify_in_surface_oracle(east_rows: list[dict], box: tuple[float, float, float, float]) -> dict:
    """Prove agy-flight-v001 SurfaceOracle transitions t35-east-gap -> REGIONAL_LAND."""
    flight_pkg = MASTER / "work/agy-flight-v001"
    if str(flight_pkg) not in sys.path:
        sys.path.insert(0, str(flight_pkg))
    from planet_spec import tatooine_spec, v_unit
    from surface_oracle import (
        DualSplitQuadMesh,
        SurfaceOracle,
        T6U_SPLITS,
        V002TileStore,
        load_t35_town_ring,
    )

    spec = tatooine_spec(MASTER)
    tiles = V002TileStore(spec, MASTER, level=4, certify_tiles=False)
    heroes, holes = load_t35_town_ring(spec, MASTER, "hardpan")
    # Control: WITHOUT t35-east provider, gap probe is UNCOVERED
    oracle_before = SurfaceOracle(spec, tiles, [], heroes, holes)
    gap_dir = v_unit(spec.usd_world_to_ecef((-1212.0, 60.6, -2250.0)))
    before_hit = oracle_before.query_dir(gap_dir)
    # Candidate: WITH t35-east provider, ALL 19x17 1 m integer centers hit REGIONAL_LAND!
    quads = [(int(r["face"]), tuple(tuple(p) for p in r["worldXYZm"])) for r in east_rows]
    east_mesh = DualSplitQuadMesh(
        spec, "land-t35-east-f481", "REGIONAL_LAND", "gravel", quads, T6U_SPLITS, box,
        cell_size_m=2.0, epoch_pin="agy-t35-east-f481-v001",
    )
    oracle_after = SurfaceOracle(spec, tiles, [east_mesh], heroes, holes)
    x0, x1, z0, z1 = box
    covered = 0
    total = 0
    max_split_gap_mm = 0.0
    for x in range(int(x0), int(x1)):
        for z in range(int(z0), int(z1)):
            d = v_unit(spec.usd_world_to_ecef((x + 0.5, 60.6, z + 0.5)))
            h = oracle_after.query_dir(d)
            total += 1
            if h.authority == "REGIONAL_LAND":
                covered += 1
                max_split_gap_mm = max(max_split_gap_mm, h.split_gap_m * 1000.0)
    return {
        "before_gap_authority": before_hit.authority,
        "after_grid_total": total,
        "after_grid_covered": covered,
        "after_grid_uncovered": total - covered,
        "max_split_gap_mm": round(max_split_gap_mm, 6),
    }


def main() -> None:
    t0 = time.perf_counter()
    assert sha256_file(META) == PINS["metadata"]
    assert sha256_file(CUTS) == PINS["cuts"]
    assert sha256_file(TOWN_RING) == PINS["town_ring"]
    meta = json.loads(META.read_text(encoding="utf-8"))
    matrix = np.asarray(meta["localToWorldRowMatrix"], dtype=np.float64)
    holes = set(int(x) for x in meta["holeIndices"])

    pts_layer = Sdf.Layer.FindOrOpen(str(POINTS))
    pts = np.asarray(pts_layer.GetAttributeAtPath(f"{REGISTERED}.points").default)
    cuts_layer = Sdf.Layer.FindOrOpen(str(CUTS))
    counts = np.asarray(cuts_layer.GetAttributeAtPath(f"{REGISTERED}.faceVertexCounts").default)
    indices = np.asarray(cuts_layer.GetAttributeAtPath(f"{REGISTERED}.faceVertexIndices").default)
    assert pts.shape == (N * N, 3) and np.all(counts == 4)
    ids = indices.reshape(-1, 4)

    results = {k: [] for k in CLIPS}
    excluded = {k: [] for k in CLIPS}
    for first in range(0, len(ids), 25000):
        batch = ids[first:first + 25000]
        xyz = pts[batch].astype(np.float64) @ matrix[:3, :3] + matrix[3, :3]
        lo, hi = xyz.min(1), xyz.max(1)
        for name, (x0, x1, z0, z1) in CLIPS.items():
            mask = (lo[:, 0] <= x1) & (hi[:, 0] >= x0) & (lo[:, 2] <= z1) & (hi[:, 2] >= z0)
            for j in np.flatnonzero(mask):
                face = first + int(j)
                rec = {
                    "face": face,
                    "orderedPointIds": [int(v) for v in batch[j]],
                    "worldXYZm": xyz[j].tolist(),
                }
                if face in holes:
                    excluded[name].append(rec)
                else:
                    results[name].append(rec)

    packets = {}
    for name, rows in results.items():
        box = CLIPS[name]
        x0, x1, z0, z1 = box
        total_area = (x1 - x0) * (z1 - z0)
        area = sum(clip_area_xz(np.asarray(r["worldXYZm"]), box) for r in rows)
        topo = analyze_topology(rows, box)
        # 3x3 split A/B witness rays
        cx, cz = 0.5 * (x0 + x1), 0.5 * (z0 + z1)
        ray_ok = 0
        ray_total = 0
        max_dy = 0.0
        for x in (x0, cx, x1):
            for z in (z0, cz, z1):
                ha, hb = ray_hit(rows, x, z, "A"), ray_hit(rows, x, z, "B")
                ray_total += 1
                if ha and hb:
                    ray_ok += 1
                    max_dy = max(max_dy, abs(ha[0]["Y"] - hb[0]["Y"]))
        ys = [p[1] for r in rows for p in r["worldXYZm"]]
        packets[name] = {
            "boundsXZ": list(box),
            "boxAreaM2": round(total_area, 6),
            "authoredLandAreaM2": round(area, 6),
            "uncoveredLandAreaM2": round(max(0.0, total_area - area), 9),
            "faceCount": len(rows),
            "excludedHoleFaces": len(excluded[name]),
            "worldYMinMaxM": [round(min(ys), 6), round(max(ys), 6)],
            "dualSplitRaysPassed": f"{ray_ok}/{ray_total}",
            "maxSplitDeltaMM": round(max_dy * 1000.0, 6),
            "topology": topo,
            "faces": rows,
        }

    # Verify exact subset containment: every t30-shared-control face appears in t35-east
    east_fids = {r["face"] for r in results["t35-east"]}
    ctrl_fids = {r["face"] for r in results["t30-shared-control"]}
    assert ctrl_fids.issubset(east_fids)

    json_out = OUT_DIR / "t35-east-land-f481.json"
    usdc_out = OUT_DIR / "t35-east-land-f481.usdc"
    packet = {
        "schema": "agy-t35-east-land-f481-v1",
        "prim": REGISTERED,
        "TC": 481,
        "pins": PINS,
        "localToWorldRowMatrix": matrix.tolist(),
        "triangulation": {k: [list(t) for t in v] for k, v in SPLITS.items()},
        "t30SubsetOfEast": True,
        "t30SharedFaceCount": len(ctrl_fids),
        "clips": packets,
    }
    json_out.write_text(json.dumps(packet, separators=(",", ":"), allow_nan=False) + "\n", encoding="utf-8")
    export_usdc(results["t35-east"], usdc_out)

    oracle_check = verify_in_surface_oracle(results["t35-east"], CLIPS["t35-east"])
    assert oracle_check["before_gap_authority"] == "UNCOVERED"
    assert oracle_check["after_grid_uncovered"] == 0

    receipt = {
        "schema": "agy-t35-east-receipt-v1",
        "elapsed_s": round(time.perf_counter() - t0, 3),
        "east_box_area_m2": packets["t35-east"]["boxAreaM2"],
        "east_authored_area_m2": packets["t35-east"]["authoredLandAreaM2"],
        "east_uncovered_area_m2": packets["t35-east"]["uncoveredLandAreaM2"],
        "east_face_count": packets["t35-east"]["faceCount"],
        "east_hole_count": packets["t35-east"]["excludedHoleFaces"],
        "east_y_minmax_m": packets["t35-east"]["worldYMinMaxM"],
        "east_dual_split_rays": packets["t35-east"]["dualSplitRaysPassed"],
        "east_max_split_delta_mm": packets["t35-east"]["maxSplitDeltaMM"],
        "east_topology": packets["t35-east"]["topology"],
        "t30_overlap_area_m2": packets["t30-shared-control"]["authoredLandAreaM2"],
        "t30_overlap_faces": len(ctrl_fids),
        "t30_subset_of_east": True,
        "previously_missing_closed_m2": round(
            packets["t35-east"]["authoredLandAreaM2"] - packets["t30-shared-control"]["authoredLandAreaM2"], 6
        ),
        "surface_oracle_live_check": oracle_check,
        "sha256": {
            "t35_east_provider.py": sha256_file(Path(__file__)),
            "t35-east-land-f481.json": sha256_file(json_out),
            "t35-east-land-f481.usdc": sha256_file(usdc_out),
        },
    }
    (OUT_DIR / "t35-east-receipt.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(receipt, indent=2))


if __name__ == "__main__":
    main()
