"""The tile tool: tiles of one chart agree at every shared sample, and the check refuses a broken tile.

    C:/Users/tilak/houdini-terrain/venv/Scripts/python.exe -I -m pytest scripts/houdini/world/planet/test_tile.py -q -s

Five tiles of the land's chart in the jundland west of the heartland, 1 km at 4 m unless said: a; its east and north
neighbours (one edge in common); one of 2 km over a and east; one shifted off the windows' lattice (500 m east, 252 m
north) over a, east and north. Every field (heights, the eleven masks and dunes, bed, flow, shelter, block, wind, the
wear, the ground class) is compared over each pair's whole overlap at identical chart positions, within TOL; the
numbers go to seams.json beside the tiles and are printed. Then the check: the good tile passes; a missing layer, a
NaN, land unbound or bound to a look that does not resolve, rock with no instances and a missing tile.usd all fail.

Needs map v002 under the master folder, the wear, physics and placement lanes' worktrees, and Houdini's python313
(pxr, no licence) for the USD. Windows come from the tool's cache (TAT_TILE_TEST_CACHE to use another): about ten
minutes when they must be made, under a minute when they are there.
"""
import os
import shutil
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tile  # noqa: E402

SPOT = (33.5851, 7.6387)                  # jundland: walls, talus, ledges, sand (the demo tile's windows)
SIZE = 1000.0
CELL = 4.0
N = int(SIZE / CELL) + 1
MASKS = tile.GROUND + ["dunes"]
WEARS = [f"weather_{k}" for k in tile.WEAR]
FIELDS = ["height", "bed", "flow", "shelter", "block", "wind"] + MASKS + WEARS + ["ground_class"]
# what two tiles may differ by at one place: heights in metres, masks, wear, flow and shelter as 0..1 values, the bed and
# the ground class not at all (share of samples that differ)
TOL = dict(height=1e-3, wind=1e-4, block=1e-4, flow=1e-5, shelter=1e-5, bed=0.0, ground_class=0.0, **{k: 1e-5 for k in MASKS + WEARS})
PAIRS = [("a", "east"), ("a", "north"), ("a", "big"), ("east", "big"), ("a", "shift"), ("east", "shift"), ("north", "shift"), ("big", "shift")]
REPORT = {}

pytestmark = [pytest.mark.skipif(not (tile.MASTER / "planet" / "map" / "v002").exists(), reason="no map v002"),
              # its ground windows are 1,289 samples a side (1.66 million) and need more than 1.6 GB, over a lane's 2 GiB
              pytest.mark.skipif(os.environ.get("TAT_HEAVY_TESTS") != "1", reason="heavy (over 1.6 GB): set TAT_HEAVY_TESTS=1")]


@pytest.fixture(scope="module")
def tiles(tmp_path_factory):
    root = tmp_path_factory.mktemp("tiles")
    snap = root / "planet.json"                     # one recipe for all five, though planet.json is edited meanwhile
    snap.write_bytes(tile.landform.RECIPE.read_bytes())
    recipe = tile.landform.load_recipe(snap)
    clat, clon, ox, oz, x0, z0 = tile.place(recipe, CELL, SIZE, *SPOT)
    assert (clat, clon) == tile.ANCHOR
    base = dict(x0=x0, z0=z0, size_km=SIZE / 1000, cell=CELL, recipe=str(snap),
                cache=os.environ.get("TAT_TILE_TEST_CACHE", str(tile.CACHE)))
    raster = ("ground", "wear", "physics")
    tile.make(root / "a", base, tile.STEPS)
    tile.make(root / "east", dict(base, x0=x0 + SIZE), raster)                      # neighbours: one edge in common
    tile.make(root / "north", dict(base, z0=z0 + SIZE), raster)
    tile.make(root / "big", dict(base, size_km=2 * SIZE / 1000), raster)           # another size over a and east
    tile.make(root / "shift", dict(base, x0=x0 + 500.0, z0=z0 + 252.0), raster)    # off the windows' lattice, over all
    yield root
    import json
    (root / "seams.json").write_text(json.dumps(REPORT, indent=1))
    print("\nseams (max |d|, mean |d|, share of samples beyond the tolerance), by pair and field:")
    for pair, rows in REPORT.items():
        worst = max(rows.items(), key=lambda kv: kv[1]["max"])
        print(f"  {pair}: {rows['height']['samples']} shared samples; worst {worst[0]} max {worst[1]['max']:.3g}; height max {rows['height']['max']:.3g}")


def get(folder, name):
    return np.load(Path(folder) / f"{name}.npy")


def overlap(fa, fb):
    """Slices of two tiles' rasters (rows north first) that hold the same chart samples."""
    ma, mb = tile.read_meta(fa), tile.read_meta(fb)
    (xa, za, ca, na), (xb, zb, cb, nb) = tile.frame_of(ma), tile.frame_of(mb)
    assert ca == cb and ma["blend"]["key"] == mb["blend"]["key"]
    lo_x, hi_x = max(xa, xb), min(xa + (na - 1) * ca, xb + (nb - 1) * cb)
    lo_z, hi_z = max(za, zb), min(za + (na - 1) * ca, zb + (nb - 1) * cb)
    assert hi_x >= lo_x and hi_z >= lo_z, "the tiles do not overlap"

    def sl(x0, z0, n):
        c0, c1 = round((lo_x - x0) / ca), round((hi_x - x0) / ca)
        r0, r1 = n - 1 - round((hi_z - z0) / ca), n - 1 - round((lo_z - z0) / ca)
        return (Ellipsis, slice(r0, r1 + 1), slice(c0, c1 + 1))
    return sl(xa, za, na), sl(xb, zb, nb)


def test_neighbours_share_their_corner_lattice(tiles):
    a, e = tile.read_meta(tiles / "a"), tile.read_meta(tiles / "east")
    assert e["window"]["x0"] - a["window"]["x0"] == SIZE and e["window"]["z0"] == a["window"]["z0"]
    assert a["blend"]["key"] == e["blend"]["key"]


@pytest.mark.parametrize("pair", PAIRS, ids=["-".join(p) for p in PAIRS])
def test_overlapping_tiles_agree_at_every_shared_sample(tiles, pair):
    """Every field, the whole overlap, at identical chart positions, within TOL."""
    A, B = pair
    sa, sb = overlap(tiles / A, tiles / B)
    rows, bad = {}, []
    for name in FIELDS:
        a, b = get(tiles / A, name)[sa], get(tiles / B, name)[sb]
        assert a.shape == b.shape and a.size
        d = np.abs(a.astype(np.float64) - b.astype(np.float64))
        over = float((d > TOL[name]).mean())
        rows[name] = dict(samples=int(a.shape[-1] * a.shape[-2]), max=float(d.max()), mean=float(d.mean()), beyond=over, tol=TOL[name])
        if over > 0:
            bad.append(f"{name}: max |d| {d.max():.4g}, {over:.2%} of samples beyond {TOL[name]}")
    REPORT["-".join(pair)] = rows
    assert not bad, f"{A} and {B} disagree: " + "; ".join(bad)


def test_the_shifted_tile_overlaps_three_others(tiles):
    for other in ("a", "east", "north"):
        sa, sb = overlap(tiles / "shift", tiles / other)
        assert get(tiles / "shift", "height")[sa].size >= 64 * 126          # north: 252 m x 500 m of overlap


def test_the_good_tile_passes(tiles):
    out = tile.check(tiles / "a")
    assert out["passed"], out["failures"]
    assert out["usd"]["meshes"] and all(m["material"] == "/World/Looks/land_mouth" for m in out["usd"]["meshes"].values())
    assert all(v["images"] > 0 and not v["missing"] for v in out["usd"]["looks"].values())


def broken(tiles, tmp_path, how):
    d = tmp_path / "broken"
    shutil.copytree(tiles / "a", d)
    how(d)
    out = tile.check(d)
    assert not out["passed"]
    return " | ".join(out["failures"])


def test_check_fails_a_missing_layer(tiles, tmp_path):
    assert "weather_dust.npy missing" in broken(tiles, tmp_path, lambda d: (d / "weather_dust.npy").unlink())


def test_check_fails_nan(tiles, tmp_path):
    def nan(d):
        h = get(d, "height")
        h[10, 10] = np.nan
        np.save(d / "height.npy", h)
    assert "NaN" in broken(tiles, tmp_path, nan)


def test_check_fails_untextured_land(tiles, tmp_path):
    def unbind(d):
        t = (d / "tile.usd").read_text()
        assert "material:binding" in t
        (d / "tile.usd").write_text("\n".join(x for x in t.splitlines() if "material:binding" not in x))
    assert "untextured land is refused" in broken(tiles, tmp_path, unbind)


def test_check_fails_a_broken_look(tiles, tmp_path):
    def lose(d):
        t = (d / "tile.usd").read_text()
        (d / "tile.usd").write_text(t.replace("binding_mouth-v3.usd", "binding_nowhere.usd"))
    assert "land_mouth" in broken(tiles, tmp_path, lose)


def test_check_fails_rock_without_instances(tiles, tmp_path):
    def rock(d):
        r = get(d, "rock")
        r[50:120, 50:120] = 1.0
        np.save(d / "rock.npy", r)
        empty = {k: np.zeros(0) for k in ("x", "z", "base", "scale", "proto", "D", "sink")}
        np.savez(d / "placement" / "rocks.npz", orient=np.zeros((0, 4)), **empty)
    assert "no rocks though" in broken(tiles, tmp_path, rock)


def test_check_fails_a_missing_usd(tiles, tmp_path):
    assert "tile.usd missing" in broken(tiles, tmp_path, lambda d: (d / "tile.usd").unlink())
