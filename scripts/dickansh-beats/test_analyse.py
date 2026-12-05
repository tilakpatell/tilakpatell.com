"""analyse.py on made-up songs: clicks at a known tempo, a quiet stretch and
a loud one, so where the beats, bars and the drop should fall is known."""

import unittest

import numpy as np

import analyse

RATE = 22050


def song(bpm, bars, loud=None, offset=0.25, seed=1):
    """A kick on every beat (harder on the bar's first), a hat between, and a
    bar's loudness from loud(bar) (1 if not given)."""
    rng = np.random.default_rng(seed)
    beat = 60.0 / bpm
    n = int((offset + bars * 4 * beat + 1) * RATE)
    x = rng.normal(0, 0.002, n).astype(np.float32)
    t = np.arange(int(0.12 * RATE)) / RATE
    kick = np.sin(2 * np.pi * 55 * t) * np.exp(-t * 30)
    hat = rng.normal(0, 1, int(0.03 * RATE)) * np.exp(-np.arange(int(0.03 * RATE)) / RATE * 200)
    for b in range(bars * 4):
        g = loud(b // 4) if loud else 1.0
        at = int((offset + b * beat) * RATE)
        x[at : at + kick.size] += g * (1.0 if b % 4 == 0 else 0.55) * kick
        h = int((offset + (b + 0.5) * beat) * RATE)
        x[h : h + hat.size] += g * 0.2 * hat
        if g > 1.5:  # a drop: a pad under it all
            end = min(n, at + int(beat * RATE))
            x[at:end] += 0.15 * np.sin(2 * np.pi * 220 * np.arange(end - at) / RATE)
    return x, offset, beat


class Tempo(unittest.TestCase):
    def test_finds_the_tempo(self):
        for bpm in (96, 120, 128, 140):
            x, _, _ = song(bpm, 24)
            got = analyse.timings(x, RATE)["bpm"]
            self.assertAlmostEqual(got, bpm, delta=1.0, msg=f"{bpm} read {got}")

    def test_the_beats_fall_on_the_clicks(self):
        x, offset, beat = song(128, 24)
        beats = np.array(analyse.timings(x, RATE)["beats"])
        clicks = offset + beat * np.arange(24 * 4)
        near = np.abs(beats[:, None] - clicks[None, :]).min(axis=1)
        self.assertGreater(beats.size, 80)
        self.assertLess(np.median(near), 0.03)

    def test_a_bar_starts_on_the_hard_kick(self):
        x, offset, beat = song(120, 24)
        bars = np.array(analyse.timings(x, RATE)["bars"])
        phase = ((bars - offset) / beat) % 4
        phase = np.minimum(phase, 4 - phase)
        self.assertLess(np.median(phase), 0.1)


class Sections(unittest.TestCase):
    def test_finds_the_drop(self):
        # 16 quiet bars, then the drop at 16
        x, _, _ = song(128, 32, loud=lambda bar: 0.35 if bar < 16 else 2.0)
        out = analyse.timings(x, RATE)
        drops = [b for b, k in out["sections"] if k == "d"]
        self.assertTrue(drops, out["sections"])
        self.assertLessEqual(abs(drops[0] - 16), 1)
        builds = [b for b, k in out["sections"] if k == "b"]
        self.assertTrue(builds and builds[0] < drops[0])

    def test_energy_is_a_digit_a_bar(self):
        x, _, _ = song(128, 16)
        out = analyse.timings(x, RATE)
        self.assertEqual(len(out["energy"]), len(out["bars"]))
        self.assertTrue(all(0 <= e <= 9 for e in out["energy"]))

    def test_a_flat_song_has_no_drop(self):
        self.assertEqual([s for s in analyse.sections([5] * 32) if s[1] == "d"], [])

    def test_a_quiet_stretch_is_a_break(self):
        e = [7] * 16 + [1] * 8 + [7] * 16
        self.assertIn([16, "r"], analyse.sections(e))


class Silence(unittest.TestCase):
    def test_silence_gives_no_beats(self):
        out = analyse.timings(np.zeros(RATE * 5, dtype=np.float32), RATE)
        self.assertEqual(out["bars"], [])


if __name__ == "__main__":
    unittest.main()
