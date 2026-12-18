"""Bounded Houdini pilot using the production planet recipe and legacy Erode SOP."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import time

import numpy as np


CELL = 250.0
CORE = 320
HALO = 64
N = CORE + 2 * HALO
ITERATIONS = 15
CASES = {
    "face0-face5": (27.688, 45.0),
    "face5-sand-rock": (-4.07, 55.91),
}
PLANET_MODULES = ("landform.py", "backdrop.py", "causes.py", "cube.py", "geo.py", "noise.py", "places.py")


def sha256(path):
    with Path(path).open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def write_json(path, payload):
    with path.open("x", encoding="utf-8") as stream:
        json.dump(payload, stream, indent=2, allow_nan=False)
        stream.write("\n")


def write_npz(path, fields):
    scratch = path.with_suffix(".part")
    with scratch.open("xb") as stream:
        np.savez_compressed(stream, **fields)
    if path.exists():
        raise FileExistsError(path)
    scratch.rename(path)


def stat(fields):
    report = {}
    for name, field in fields.items():
        finite = field[np.isfinite(field)]
        report[name] = {
            "shape": list(field.shape),
            "dtype": str(field.dtype),
            "nonfinite": int(field.size - finite.size),
            "min": finite.min().item() if finite.size else None,
            "max": finite.max().item() if finite.size else None,
        }
    return report


def sources(p, out):
    dest = out / "source"
    dest.mkdir()
    mappings = {name: p.planet / name for name in PLANET_MODULES}
    mappings["planet.json"] = p.planet.parent / "recipes" / "tatooine" / "planet.json"
    for name in ("tatooine_region.py", "terrain_lib.py"):
        mappings[name] = p.legacy / name
    mappings["pilot.py"] = Path(__file__)
    records = {}
    for key, src in mappings.items():
        copy = dest / key
        shutil.copy2(src, copy)
        records[key] = {"path": src.as_posix(), "sha256": sha256(copy)}
        if records[key]["sha256"] != sha256(src):
            raise ValueError(f"Source changed during snapshot: {src}")
    for src in (p.map / "meta.json", p.map / "planet" / "height.npy",
                p.map / "planet" / "masks.npy", p.flow):
        records[src.name] = {"path": src.as_posix(), "sha256": sha256(src)}
    return records


def prepare(p):
    sys.path.insert(0, str(p.output / "source"))
    import landform as terrain

    recipe = terrain.load_recipe(p.output / "source" / "planet.json")
    seed = recipe["map"]["seed"]
    radius = recipe["body"]["radiusKm"] * 1000.0
    src = terrain.Map(p.map)
    src.flow = np.load(p.flow, mmap_mode="r")
    coordinates = (np.arange(N) + 0.5 - N / 2) * CELL
    xe, yn = np.meshgrid(coordinates, coordinates)
    for name, (lat, lon) in CASES.items():
        print(f"{name} source build", flush=True)
        start = time.perf_counter()
        case = p.output / name
        case.mkdir()
        dirs = terrain.Chart(lat, lon, radius).dirs(xe, yn)
        areas = terrain.areas_at(dirs, src, recipe)
        parent = terrain.parent_at(dirs, src, recipe, areas)
        before = terrain.generate(dirs, CELL, parent, areas, recipe, seed)
        face, s, t = terrain.cube.face_of(dirs)
        fields = {
            "height_before_m": before["height"],
            "parent_height_m": parent["height"].astype(np.float32),
            "pre_ground": before["ground"],
            "pre_bed_id": before["bed"],
            "pre_area_id": before["area"],
            "pre_slope": before["slope"],
            "pre_drained_m2": before["drained"].astype(np.float32),
            "pre_parent_masks": parent["masks"],
            "face": face.astype(np.uint8),
            "face_s": s,
            "face_t": t,
            "east_m": coordinates,
            "north_m": coordinates,
        }
        report = stat(fields)
        if any(value["nonfinite"] for value in report.values()):
            raise ValueError(f"Nonfinite source fields in {name}: {report}")
        path = case / "prepared.npz"
        write_npz(path, fields)
        write_json(case / "prepared.json", {
            "seed": seed, "radius_m": radius,
            "chart": {"projection": "azimuthal equidistant", "lat_deg": lat, "lon_deg": lon,
                      "metres_per_sample": CELL, "sample_convention": "cell centre",
                      "first_east_north_m": float(coordinates[0]), "axis_order": "north row, east column",
                      "height_datum": "published v002 radial metres", "source_face_cells": int(src.H.shape[1]),
                      "core_slice": [HALO, HALO + CORE], "halo_cells": HALO},
            "ground_channels": terrain.GROUND,
            "area_classes": terrain.AREAS,
            "parent_wind_step_mps": src.wind_step,
            "fields": report, "prepared_sha256": sha256(path),
            "elapsed_s": time.perf_counter() - start,
        })
        print(f"{name} prepared {path.stat().st_size} bytes", flush=True)


def solve(p):
    sys.path.insert(0, str(p.output / "source"))
    import hou
    import tatooine_region as source

    for name in CASES:
        case = p.output / name
        prepared = case / "prepared.npz"
        meta = json.loads((case / "prepared.json").read_text(encoding="utf-8"))
        if sha256(prepared) != meta["prepared_sha256"]:
            raise ValueError(f"Prepared hash mismatch in {name}")
        with np.load(prepared, allow_pickle=False) as data:
            before = data["height_before_m"]
        source.SEED = meta["seed"]
        print(f"{name} Houdini {hou.applicationVersionString()}: {N} squared, seed {source.SEED}", flush=True)
        start = time.perf_counter()
        layers, version = source.houdini_erode(
            before, {"mask": np.ones_like(before)}, CELL, ITERATIONS, source.PASSES["rock"],
        )
        after = layers["height"]
        fields = {f"houdini_{key}": value for key, value in layers.items()}
        fields["height_after_m"] = after
        fields["height_delta_m"] = after - before
        dn, de = np.gradient(after, CELL)
        fields["post_slope_degrees"] = np.degrees(np.arctan(np.hypot(de, dn))).astype(np.float32)
        report = stat(fields)
        if any(value["nonfinite"] for value in report.values()):
            raise ValueError(f"Nonfinite Houdini fields in {name}: {report}")
        path = case / "solved.npz"
        write_npz(path, fields)
        write_json(case / "solved.json", {
            "houdini_build": version, "operator": "heightfield_erode::3.0",
            "seed": source.SEED, "iterations": ITERATIONS,
            "erosion_parameters": source.PASSES["rock"],
            "prepared_sha256": meta["prepared_sha256"],
            "solved_sha256": sha256(path), "solve_seconds": time.perf_counter() - start,
            "bytes": path.stat().st_size, "fields": report,
        })
        print(f"{name} solved {path.stat().st_size} bytes", flush=True)


def audit(p):
    sys.path.insert(0, str(p.output / "source"))
    import landform as terrain

    for name in CASES:
        case = p.output / name
        with np.load(case / "prepared.npz", allow_pickle=False) as prepared, \
                np.load(case / "solved.npz", allow_pickle=False) as solved:
            after = solved["height_after_m"]
            hydro, drained, receivers, _ = terrain.drain(after, CELL)
            receiver = receivers.reshape(after.shape)
            active = receiver >= 0
            grade = hydro.ravel()[receiver[active]] - hydro[active]
            fields = {"post_filled_height_m": hydro.astype(np.float32),
                      "post_drained_m2": drained.astype(np.float32), "post_receiver": receiver}
            first = slice(HALO, HALO + CORE)
            extent = (first, first)
            faces = prepared["face"][extent]
            delta = solved["height_delta_m"][extent]
            lat, lon = CASES[name]
            meta = json.loads((case / "prepared.json").read_text(encoding="utf-8"))
            chart = terrain.Chart(lat, lon, meta["radius_m"])
            if name == "face0-face5":
                left = slice(HALO, N // 2 + 8)
                right = slice(N // 2 - 8, HALO + CORE)
                field = after[first, :]
                west = field[:, left]
                east = field[:, right]
                overlap = west[:, -16:] - east[:, :16]
                same_ids = np.arange(N)[left][-16:] == np.arange(N)[right][:16]
                proof = {"overlap_columns": 16, "overlap_cells": int(overlap.size),
                         "shared_global_column_ids": bool(same_ids.all()),
                         "max_shared_grid_residual_m": float(np.abs(overlap).max()),
                         "description": "duplicate extraction from one common Houdini domain"}
                west_path = case / "face0-extract.npz"
                east_path = case / "face5-extract.npz"
                for path, columns in ((west_path, left), (east_path, right)):
                    write_npz(path, {"height_after_m": after[first, columns],
                                     "height_before_m": prepared["height_before_m"][first, columns],
                                     "face": prepared["face"][first, columns],
                                     "face_s": prepared["face_s"][first, columns],
                                     "face_t": prepared["face_t"][first, columns],
                                     "east_m": prepared["east_m"][columns],
                                     "north_m": prepared["north_m"][first]})
                proof["extract_sha256"] = {path.name: sha256(path) for path in (west_path, east_path)}
            else:
                d = terrain.cube.dirs_of(5, (2 * np.array([480, 512]) + 1) / 4096 - 1,
                                         np.full(2, (2 * 1824 + 1) / 4096 - 1))
                theta = np.arccos(np.clip(d @ chart.c, -1, 1))
                factor = chart.R * theta / np.sin(theta)
                xy = np.stack((factor * (d @ chart.e), factor * (d @ chart.n)), axis=-1)
                proof = {"v002_source_ji": [[1824, 480], [1824, 512]],
                         "witness_chart_east_north_m": xy.tolist(),
                         "witnesses_inside_core": bool((np.abs(xy) < CORE * CELL / 2).all())}
            path = case / "drainage.npz"
            write_npz(path, fields)
            write_json(case / "audit.json", {
                "hydrology": {"algorithm": "producer priority fill plus D8 recomputed on Houdini height",
                              "receiver_index": "row-major full chart, -1 outlet", "receivers": int(active.sum()),
                              "flow_to_higher_filled_height": int((grade > 0).sum()),
                              "drainage_sha256": sha256(path)},
                "core": {"chart_bounds_m": [-CORE * CELL / 2, CORE * CELL / 2],
                         "samples": int(faces.size), "sampled_faces": np.unique(faces).tolist(),
                         "nominal_area_km2": float((CORE * CELL / 1000) ** 2),
                         "delta_min_m": float(delta.min()), "delta_max_m": float(delta.max()),
                         "changed_samples": int(np.count_nonzero(delta))},
                "case_proof": proof,
            })


def run(p):
    p.output.mkdir(parents=True, exist_ok=False)
    start = time.perf_counter()
    disk_before = shutil.disk_usage(p.output).free
    records = sources(p, p.output)
    write_json(p.output / "inputs.json", records)
    environment = dict(os.environ, NUMBA_CACHE_DIR=str(p.output / "numba-cache"),
                       PYTHONDONTWRITEBYTECODE="1", OMP_NUM_THREADS="4",
                       OPENBLAS_NUM_THREADS="4", MKL_NUM_THREADS="4", NUMBA_NUM_THREADS="4")
    args = ["--output", str(p.output), "--map", str(p.map), "--flow", str(p.flow)]
    script = p.output / "source" / "pilot.py"
    for stage, interpreter in (("prepare", sys.executable), ("solve", str(p.hython)), ("audit", sys.executable)):
        print(f"P0a {stage} started", flush=True)
        subprocess.run([interpreter, str(script), stage, *args], env=environment, check=True)
    for name in ("height.npy", "masks.npy", "flow.npy", "meta.json"):
        input_record = records[name]
        if sha256(input_record["path"]) != input_record["sha256"]:
            raise ValueError(f"Parent changed during pilot: {name}")
    artifacts = sorted(path for path in p.output.glob("*/*") if path.is_file() and path.suffix in (".npz", ".json"))
    write_json(p.output / "manifest.json", {
        "version": p.output.name, "parent": "v002", "scope": "isolated solve pilot",
        "wall_seconds": time.perf_counter() - start, "disk_free_before_bytes": disk_before,
        "disk_free_after_bytes": shutil.disk_usage(p.output).free,
        "evidence_bytes": sum(path.stat().st_size for path in artifacts),
        "artifacts": {path.relative_to(p.output).as_posix(): sha256(path) for path in artifacts},
        "limitations": ["single shared erosion domain per witness; no independent tiled closure",
                        "pre-solve landform masks are carried as inputs; final texture fields pending",
                        "bounded drainage outlets and no full catchment or whole-face proof"],
    })


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stage", choices=("run", "prepare", "solve", "audit"))
    for option in ("output", "map", "flow", "planet", "legacy", "hython"):
        parser.add_argument("--" + option, type=Path)
    args = parser.parse_args()
    {"run": run, "prepare": prepare, "solve": solve, "audit": audit}[args.stage](args)


if __name__ == "__main__":
    main()
