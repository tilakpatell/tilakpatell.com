"""The galaxy bake's own checks, on small counts: python -I -m unittest discover -s scripts/houdini/space/galaxies"""

from __future__ import annotations

import math
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

from galaxy_family import KINDS, member, sim_setup  # noqa: E402
from galaxy_maps import blur, decode, deposit, encode, globulars, layers, sersic_unit_light, splat  # noqa: E402
from galaxy_preview import render  # noqa: E402
from galaxy_sim import Disc, GasSetup, Grid, Pattern, StarSetup, simulate  # noqa: E402


class Mesh(unittest.TestCase):
    def test_deposit_keeps_mass(self):
        rng = np.random.default_rng(1)
        x, y = rng.uniform(-0.9, 0.9, (2, 5000))
        self.assertAlmostEqual(Grid(64, 1.1).deposit(x, y, np.ones(5000)).sum(), 5000, places=6)

    def test_blur_and_splat_keep_light(self):
        img = np.zeros((64, 64))
        img[32, 20] = 3.0
        self.assertAlmostEqual(blur(img, 2.5).sum(), 3.0, places=6)
        rng = np.random.default_rng(2)
        x, y = rng.uniform(-0.5, 0.5, (2, 300))
        out = splat(x, y, np.ones(300), rng.uniform(0.6, 6, 300), 128)
        self.assertAlmostEqual(out.sum(), 300, delta=0.05)  # (clamping the FFT's rounding below zero adds a trace)

    def test_read_gives_back_a_smooth_field(self):
        g = Grid(64, 1.1)
        c = (np.arange(64) + 0.5) * g.cell - 1.1
        f = np.add.outer(c, 2 * c)  # rows y, columns x: f = y + 2x
        self.assertAlmostEqual(float(g.read(f, np.array([0.3]), np.array([-0.2]))[0]), -0.2 + 0.6, places=6)


class Patterns(unittest.TestCase):
    def test_spiral_arms_trail(self):
        p = Pattern("spiral", m=2, pitch=math.radians(20), r_scale=0.1)
        # where the ridge (angle 0) lies at two radii: further out it lies further back (clockwise)
        r = np.array([0.3, 0.6])
        phi = -(p.m * np.log(r) / math.tan(p.pitch)) / p.m
        self.assertTrue(np.allclose(p.angle(r, phi, 0.0), 0.0))
        self.assertLess(phi[1], phi[0])

    def test_bar_pull_peaks_at_its_radius(self):
        p = Pattern("bar", eps=0.2, r_scale=0.25)
        r = np.linspace(0.01, 1, 400)
        self.assertAlmostEqual(r[np.argmin(p.amplitude(r))], 0.25, delta=0.01)
        self.assertAlmostEqual(float(p.amplitude(np.array([0.25]))[0]), -0.2, places=6)

    def test_the_closed_form_pull_is_the_potentials_slope(self):
        rng = np.random.default_rng(9)
        x, y = rng.uniform(-1.0, 1.0, (2, 400))
        h = 1e-5
        for p in (Pattern("spiral", m=2, eps=0.05, pitch=math.radians(18), r_scale=0.15, phase=0.4),
                  Pattern("bar", eps=0.2, r_scale=0.25, phase=0.3)):
            gx, gy = p.gradient(x, y, 0.7)
            fx = (p.potential(x + h, y, 0.7) - p.potential(x - h, y, 0.7)) / (2 * h)
            fy = (p.potential(x, y + h, 0.7) - p.potential(x, y - h, 0.7)) / (2 * h)
            self.assertLess(float(np.max(np.abs(gx - fx))), 1e-5, p.kind)
            self.assertLess(float(np.max(np.abs(gy - fy))), 1e-5, p.kind)

    def test_flat_rotation(self):
        v = Disc().vcirc(np.array([0.5, 0.9]))
        self.assertTrue(np.all(np.abs(v - 1) < 0.01))


class Simulation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        kw = dict(seed=3, t_end=2.4, dt=0.012, mesh=48)
        gas = GasSetup(count=3000, gravity=0.0)
        cls.smooth = simulate(Disc(patterns=[]), gas, StarSetup(), **kw)
        cls.waved = simulate(Disc(patterns=[Pattern("spiral", eps=0.08, omega=1.4, r_scale=0.15)], ramp=0.8),
                             GasSetup(count=3000, gravity=0.0), StarSetup(efficiency=2.0, threshold=1.5), **kw)

    def test_the_disc_holds_together(self):
        r = np.hypot(self.smooth.gas["x"], self.smooth.gas["y"])
        self.assertGreater(np.mean(r < 1.0), 0.97)

    def test_a_wave_gathers_the_gas_into_arms(self):
        def contrast(res):
            img = Grid(32, 1.1).deposit(res.gas["x"], res.gas["y"], np.ones(res.gas["x"].size))
            ring = img[(img > 0)]
            return float(np.percentile(ring, 95) / max(np.median(ring), 1e-9))

        self.assertGreater(contrast(self.waved), 1.15 * contrast(self.smooth))

    def test_stars_are_born_and_age(self):
        cl = self.waved.clusters
        self.assertGreater(cl["x"].size, 0)
        self.assertTrue(np.all(cl["age"] >= 0))
        self.assertTrue(np.all(cl["age"] <= self.waved.time + 1e-9))

    def test_the_newborn_take_the_oldest_places_once_the_ring_is_full(self):
        disc = Disc(patterns=[Pattern("spiral", eps=0.08, omega=1.4, r_scale=0.15)], ramp=0.8)
        res = simulate(disc, GasSetup(count=3000, gravity=0.0), StarSetup(efficiency=2.0, threshold=1.5, cap=300),
                       seed=3, t_end=2.4, dt=0.012, mesh=48)
        self.assertEqual(res.clusters["x"].size, 300)
        # (the youngest are there at the end: the ring did not stop taking them)
        self.assertLess(float(res.clusters["age"].min()), 0.05)

    def test_young_clusters_break_up_their_clumps(self):
        # a disc heavy enough to fall into clumps: with feedback the densest cells hold less of the gas, and the
        # young light is less heaped on a few points
        def run(push):
            disc = Disc(patterns=[Pattern("spiral", eps=0.06, omega=1.2, r_scale=0.15)], ramp=0.6)
            return simulate(disc, GasSetup(count=20000, mass=0.12), StarSetup(efficiency=1.0, threshold=2.0, feedback=push),
                            seed=5, t_end=2.4, dt=0.008, mesh=64)

        def heaped(res, x, y, w):
            img = Grid(64, 1.1).deposit(x, y, w).ravel()
            return float(np.sort(img)[-20:].sum() / img.sum())

        off, on = run(0.0), run(0.35)
        self.assertLess(heaped(on, on.gas["x"], on.gas["y"], np.ones(on.gas["x"].size)),
                        0.85 * heaped(off, off.gas["x"], off.gas["y"], np.ones(off.gas["x"].size)))

    def test_a_dense_point_grows_no_cross(self):
        img = np.zeros((64, 64))
        img[32, 32] = 1.0
        out = blur(img, 0.6)
        # (along the row, ten pixels out, nothing: an FFT Gaussian this narrow rang there)
        self.assertLess(float(np.max(np.abs(out[32, 42:]))), 1e-9)
        self.assertAlmostEqual(float(out.sum()), 1.0, places=9)


class Maps(unittest.TestCase):
    def test_encoding_round_trips(self):
        img = np.geomspace(1e-5, 1, 4096).reshape(64, 64)
        data, scale = encode(img)
        back = decode(data, scale)
        bright = img > 1e-2
        self.assertLess(float(np.max(np.abs(back[bright] / img[bright] - 1))), 0.03)

    def test_globulars_stay_inside_and_are_counted(self):
        img, radius = globulars(500, 128, np.random.default_rng(4))
        self.assertTrue(np.all(radius < 1.1))
        self.assertGreater(np.median(radius), 0.05)
        self.assertGreater(float(img.sum()), 0.0)

    def test_sersic_light_matches_its_integral(self):
        n, re = 4.0, 0.2
        r = np.linspace(1e-5, 20, 400001)
        from galaxy_maps import sersic_b

        prof = np.exp(-sersic_b(n) * ((r / re) ** (1 / n) - 1))
        total = np.trapezoid(2 * math.pi * r * prof, r) if hasattr(np, "trapezoid") else np.trapz(2 * math.pi * r * prof, r)
        self.assertAlmostEqual(total / sersic_unit_light(n, re), 1.0, delta=0.01)

    def test_layers_from_a_small_run(self):
        m = member("spiral", 1)
        disc, gas, stars = sim_setup(m, count=3000)
        gas.gravity = 0.0
        stars.efficiency, stars.threshold = 2.0, 1.5
        res = simulate(disc, gas, stars, seed=1, t_end=1.6, dt=0.016, mesh=48)
        out = layers(m, res, 96, disc.patterns)
        for name in ("old", "young", "mid", "hii", "dust", "thick"):
            self.assertEqual(out[name].shape, (96, 96))
            self.assertTrue(np.all(np.isfinite(out[name])))
            self.assertGreaterEqual(float(out[name].min()), -1e-9)
        self.assertAlmostEqual(float(np.percentile(out["dust"][out["dust"] > 0], 99.5)), m.get("tau", 3.0), places=5)


class Preview(unittest.TestCase):
    def test_a_face_on_ray_gives_back_the_layer(self):
        n = 64
        flat = {"old": np.full((n, n), 0.5)}
        m = {"heights": {"old": 0.02, "thick": 0.06, "young": 0.007, "dust": 0.006}}
        img = render(flat, m, 0, size=16, steps=200)
        old = (1.0, 0.78, 0.55)
        self.assertAlmostEqual(float(img[8, 8, 0]), 0.5 * old[0], delta=0.01)

    def test_dust_dims_and_reddens(self):
        n = 64
        lit = {"old": np.full((n, n), 0.5), "dust": np.full((n, n), 1.0)}
        m = {"heights": {"old": 0.02, "thick": 0.06, "young": 0.007, "dust": 0.006}}
        img = render(lit, m, 0, size=16, steps=200)
        self.assertLess(float(img[8, 8, 1]), 0.5 * 0.78 * 0.8)
        # blue is dimmed more than red
        self.assertLess(img[8, 8, 2] / 0.55, img[8, 8, 0] / 1.0)


class Family(unittest.TestCase):
    def test_a_member_is_its_seed(self):
        for kind in KINDS:
            self.assertEqual(member(kind, 5), member(kind, 5))
            self.assertNotEqual(member(kind, 5), member(kind, 6))

    def test_types_differ_as_real_ones_do(self):
        s, b, l, e = (member(k, 1) for k in KINDS)
        self.assertLess(s["bulge"]["share"], l["bulge"]["share"])
        self.assertIn("bar", b)
        self.assertIsNone(sim_setup(e))
        self.assertGreater(e["globulars"], l["globulars"])
        self.assertGreater(l["globulars"], s["globulars"])


class Flow(unittest.TestCase):
    """The stars laid from the gas flow's snapshots (galaxy_flow_stars), on a made-up flow."""

    def flow(self, folder, n=128):
        import json

        x, y = np.meshgrid((np.arange(n) + 0.5) / n * 2.2 - 1.1, (np.arange(n) + 0.5) / n * 2.2 - 1.1)
        r = np.hypot(x, y)
        # a lane along the +x axis at r 0.3 to 0.8, the same in every snapshot
        ridge = np.where((np.abs(y) < 0.03) & (x > 0.3) & (x < 0.8), 20.0, 0.0)
        sigma = np.exp(-r / 0.45) * (r < 1.0) + 1e-5 + ridge * np.exp(-r / 0.45)
        times = np.arange(6.0, 8.01, 0.1)
        last = np.zeros((n, n, 4), np.float32)
        last[..., 0] = sigma
        np.savez(Path(folder) / "flow.npz", sigma=np.stack([sigma] * times.size).astype(np.float16),
                 velocity=np.zeros((times.size, 2, n, n), np.float16), times=times, last=last)
        cfg = {"omega": 1.25, "rc": 0.06, "m": 2, "tanp": math.tan(math.radians(20)), "r_scale": 0.15, "r_out": 0.95,
               "phase": 0.0}
        (Path(folder) / "flow.json").write_text(json.dumps({"config": cfg}))

    def test_stars_are_born_in_the_lane_and_carried_downstream(self):
        import tempfile

        from galaxy_flow_stars import layers_from_flow, radius_ly

        with tempfile.TemporaryDirectory() as d:
            self.flow(d)
            m = member("spiral", 1)
            out, stats = layers_from_flow(m, d, 128, radius_ly("spiral"), knot_count=500)
        n = 128
        young = out["young"]
        x, y = np.meshgrid((np.arange(n) + 0.5) / n * 2.2 - 1.1, (np.arange(n) + 0.5) / n * 2.2 - 1.1)
        ring = (np.hypot(x, y) > 0.4) & (np.hypot(x, y) < 0.7)
        ahead = ring & (y > 0.05) & (x > 0)  # inside corotation the stars outrun the pattern: counter-clockwise
        behind = ring & (y < -0.05) & (x > 0)
        self.assertGreater(young[ahead].sum(), 3 * young[behind].sum())
        self.assertEqual(stats["knots"], 500)
        self.assertTrue(25 <= stats["knot_ly"][0] and stats["knot_ly"][1] <= 260)
        # no rim: the old disc is nothing at the map's edge and falls smoothly to it
        self.assertLess(out["old"][n // 2, -1], 1e-3 * out["old"].max())
        for name in ("old", "young", "mid", "hii", "dust", "gas"):
            self.assertTrue(np.all(np.isfinite(out[name])) and out[name].min() >= -1e-9, name)

    def test_a_reference_radius_is_the_photographs(self):
        from galaxy_flow_stars import radius_ly

        self.assertAlmostEqual(radius_ly("spiral"), 45863, delta=50)
        self.assertAlmostEqual(radius_ly("elliptical"), 56876, delta=50)


if __name__ == "__main__":
    unittest.main()
