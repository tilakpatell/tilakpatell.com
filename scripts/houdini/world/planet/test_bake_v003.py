"""Checks of bake_v003.py: batches in rows, the ledger (a torn line repaired, the last event wins), atomic tiles equal
to publish_v003's, the set-in box test, heights from a P0b block by position, and a whole run on synthetic ground
(no landform: --fake) with an injected failure and a crash retried, coarsening, a resume after a file is spoiled,
and verify. The last test derives one synthetic tile twice with the planet's real inputs: the bytes are equal.

    python -I <M>/planet/work/tools/capped.py 900 -- python -m pytest -q -p no:cacheprovider test_bake_v003.py
"""
import json
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bake_v003 as B  # noqa: E402
import publish_v003 as P  # noqa: E402
import v003  # noqa: E402

T = v003.TILE


def test_batches_in_rows():
    tiles = [(0, ti, tj) for tj in (113, 112) for ti in (77, 74, 75, 76)] + [(4, 127, 83), (0, 0, 83)]
    bs = B.batches_of(tiles, 3)
    assert bs[0] == [(0, 0, 83)]                                       # face, then row tj, then ti
    assert bs[1] == [(0, 74, 112), (0, 75, 112), (0, 76, 112)] and bs[2] == [(0, 77, 112)]
    assert bs[3] == [(0, 74, 113), (0, 75, 113), (0, 76, 113)]
    assert bs[-1] == [(4, 127, 83)]
    assert B.batches_of([(0, 1, 5), (0, 3, 5)], 8) == [[(0, 1, 5)], [(0, 3, 5)]]   # a gap cuts a batch
    assert list(B.parse_range("74:78")) == [74, 75, 76, 77] and B.parse_name("7/0/112_75") == (7, 0, 75, 112)


def test_ledger_torn_line_and_state(tmp_path):
    lg = B.Ledger(tmp_path)
    lg.append(dict(event="tile", tile="7/0/1_1", n=1))
    with open(lg.path, "ab") as f:
        f.write(b'{"event":"tile","tile":"7/0/1_2","n"')           # a writer killed mid-line
    lg.append(dict(event="fail", tile="7/0/1_2"))
    lg.append(dict(event="gaveup", tile="7/0/1_2"))
    lg.append(dict(event="tile", tile="7/0/1_1", n=2))
    recs, end = lg.read(0)
    assert [r["event"] for r in recs] == ["tile", "fail", "gaveup", "tile"]
    assert end == lg.path.stat().st_size
    last, gaveup = B.ledger_state(recs)
    assert last["7/0/1_1"]["n"] == 2 and "7/0/1_2" in gaveup and "7/0/1_2" not in last
    more, end2 = lg.read(end)
    assert more == [] and end2 == end


def synthetic_coded(seed=3):
    rng = np.random.default_rng(seed)
    ch = {}
    for n in P.CHANNELS:
        if n == "height":
            ch[n] = rng.uniform(-200, 3000, (T, T))
        elif n == "flow":
            ch[n] = 10 ** rng.uniform(4.8, 11, (T, T))
        elif n in v003.CATEGORICAL:
            ch[n] = rng.integers(0, len(v003.CATEGORICAL[n]), (T, T)).astype(np.int16)
        elif n.startswith("wind"):
            ch[n] = rng.uniform(-20, 20, (T, T))
        elif n == "sand_depth":
            ch[n] = rng.uniform(0, 200, (T, T))
        else:
            ch[n] = rng.uniform(0, 1, (T, T))
    return P.encode_tile(ch)


def test_atomic_tile_is_publish_v003s(tmp_path):
    coded = synthetic_coded()
    a = P.write_tile(tmp_path / "a", 7, 0, 112, 75, coded)
    b, size = B.write_tile_atomic(tmp_path / "b", 7, 0, 112, 75, coded)
    assert a == b and set(size) == set(v003.FILES)
    assert not list((tmp_path / "b").rglob(".*"))                     # no temporary left
    rec = dict(level=7, face=0, tj=112, ti=75, files=b, pin=dict(landform="x", recipe="y"))
    assert B.is_done(tmp_path / "b", rec, dict(landform="x", recipe="y"))
    assert not B.is_done(tmp_path / "b", rec, dict(landform="z", recipe="y"))       # another pin
    p = tmp_path / "b" / v003.tile_name(7, 0, 112, 75, "x.png")
    p.write_bytes(p.read_bytes()[:-1] + b"\0")
    assert not B.is_done(tmp_path / "b", rec, dict(landform="x", recipe="y"))       # a spoiled file


def test_meets_box_and_heights_crop(tmp_path):
    box = dict(face=0, box=[19075, 19383, 28589, 28961])
    assert B.meets_box(0, 75, 112, box) and B.meets_box(0, 74, 111, box)
    assert not B.meets_box(0, 76, 112, box) and not B.meets_box(4, 75, 112, box) and not B.meets_box(0, 75, 110, box)
    assert B.meets_box(0, 76, 112, dict(face=0, box=[19454, 19460, 28700, 28710]))   # its halo reaches
    # a block of 384 (tile 256 + halo 64) about tile (0, 127, 64), heights its global index
    d = tmp_path / "blocks" / "f0_c64_127"
    d.mkdir(parents=True)
    i0, j0, n = 127 * T - 64, 64 * T - 64, 384
    I, J = np.meshgrid(np.arange(i0, i0 + n), np.arange(j0, j0 + n))
    h = (I + 1e-3 * J).astype(np.float32)
    np.savez(d / "block.npz", height=h)
    import hashlib
    (d / "block.json").write_text(json.dumps(dict(index=dict(face=0, i0=i0, j0=j0, faceN=32768), shapes=dict(height=[n, n]),
                                                  sha256=dict(height=hashlib.sha256(h.tobytes()).hexdigest()))))
    idx = B.heights_index(tmp_path / "blocks")
    crop, rec = B.heights_crop(idx, 0, 127, 64)
    assert crop.shape == (T + 2 * B.HALO,) * 2 and rec["block"] == "f0_c64_127"
    assert crop[0, 0] == np.float32(127 * T - B.HALO + 1e-3 * (64 * T - B.HALO))   # by position
    with pytest.raises(ValueError):
        B.heights_crop(idx, 0, 126, 64)


def run_args(out, work, *extra):
    return ["run", "--out", str(out), "--work", str(work), "--fake", "--face", "0", "--ti", "10:12", "--tj", "20:22",
            "--workers", "2", "--cap", "450", "--batch", "2", *extra]


def test_fake_run_retries_resumes_coarsens_verifies(tmp_path, monkeypatch):
    out, work = tmp_path / "bake", tmp_path / "work"
    monkeypatch.setenv("BAKE_FAULT", "0/20_11=fail,0/21_10=crash")     # attempt 1 only
    with pytest.raises(SystemExit) as e:
        B.main(run_args(out, work))
    assert e.value.code == 0
    recs, _ = B.Ledger(out).read(0)
    ev = [(r["event"], r.get("tile"), r.get("attempt")) for r in recs]
    assert ("fail", "7/0/20_11", 1) in ev and ("tile", "7/0/20_11", 2) in ev           # failed, retried alone
    assert ("start", "7/0/21_10", 1) in ev and ("tile", "7/0/21_10", 2) in ev          # died under it, retried
    assert ("tile", "7/0/21_11", 1) in ev                                              # its batch-mate, untouched, made
    last, _ = B.ledger_state(recs)
    assert sorted(last) == ["6/0/10_5", "7/0/20_10", "7/0/20_11", "7/0/21_10", "7/0/21_11"]
    before = {n: r["files"] for n, r in last.items()}
    # resume: spoil one tile's file; the next run remakes only it, to the same bytes
    p = out / v003.tile_name(7, 0, 21, 11, "m.png")
    p.write_bytes(b"spoiled")
    monkeypatch.delenv("BAKE_FAULT")
    with pytest.raises(SystemExit):
        B.main(run_args(out, work))
    recs2, _ = B.Ledger(out).read(0)
    new = recs2[len(recs):]
    assert [r["tile"] for r in new if r["event"] == "tile"] == ["7/0/21_11"]
    assert not [r for r in new if r["event"] == "coarse"]                              # its children's bytes are as before
    last2, _ = B.ledger_state(recs2)
    assert {n: r["files"] for n, r in last2.items()} == before
    rep = B.verify(out, chunk=4)
    assert rep["passes"], rep["fails"]
    assert rep["joinPairs"] == dict(within=4, faceEdge=0) and rep["decoded"] == 5


needs_inputs = pytest.mark.skipif(not (P.R4096 / "sand.npy").exists() or not (P.PHYSICS_DIR / "tile_physics.py").exists(),
                                  reason="the planet's 2 km fields or the physics lane not on this machine")


@needs_inputs
def test_publish_tile_is_deterministic():
    I = P.Inputs(P.load_recipe())
    rec = B.fake_record(0, 76, 112)
    a = P.publish_tile(P.as_tile(rec, 0), None, I)
    b = P.publish_tile(P.as_tile(B.fake_record(0, 76, 112), 0), None, I)
    for kind in v003.FILES:
        assert np.array_equal(a[0][kind], b[0][kind]), kind
    assert a[1]["samples"]["generated"] == T * T


def test_snapshot_names_its_commit(tmp_path):
    p = B.snapshot(tmp_path, "HEAD")
    assert p.exists() and (p.parent / "landform.py").exists() and (p.parent.parent / "recipes" / "tatooine" / "planet.json").exists()
    commit = (p.parent / "COMMIT").read_text().strip()
    assert len(commit) == 40 and B.snapshot(tmp_path, "HEAD") == p                # a second call finds it


def test_set_in_edge_tells_the_region_edge_from_a_seam():
    # tiles (tj 1, ti 0) over (tj 0, ti 0) on face 0; region v002 sets in ledge 0.6 north of j = 256 in columns 0..99
    A, Bt = (0, 1, 0), (0, 0, 0)
    a = np.zeros((T, T))
    a[:, :100] = 0.6
    dec = {A: dict(ledge=a), Bt: dict(ledge=np.zeros((T, T)))}
    jn = [j for j in P.find_joins({A, Bt}, sides=("+i", "-i", "+j", "-j")) if {j[0], j[1]} == {A, Bt}][0]
    st, ok = B.local_test(*B.channel_edges(dec, jn, "ledge"), False, 1 / 255.0)
    assert not ok                                                     # a sharp step: its own test fails
    pub = np.zeros((13, 100, 12))
    pub[6:, :, 1 + P.GI["ledge"]] = 0.6                               # rows j 250..262: 0.6 from j 256
    patch = dict(face=0, i0=0, j0=250, pub=pub, source=np.where(np.arange(13)[:, None] >= 6, 2, 1) * np.ones((1, 100), int))
    se = B.set_in_edge(dec, jn, "ledge", patch)
    assert se is not None and se["setIn"] == 100 and se["patchStepThere"] == 0.6      # the patch's own step
    dec[Bt]["ledge"][:, :100] = 0.3                                   # a tile that does not carry the patch: a seam
    assert B.set_in_edge(dec, jn, "ledge", patch) is None
