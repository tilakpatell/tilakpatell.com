"""beats.py from a song already in the folder to its line in beats.json: no
download (the file is there), ffmpeg to decode it, the timings kept small."""

import json
import subprocess
import sys
import tempfile
import unittest
import wave
from pathlib import Path

import numpy as np

import beats
import test_analyse

HERE = Path(__file__).resolve().parent


class Compact(unittest.TestCase):
    def test_bars_are_the_first_then_the_gaps(self):
        c = beats.compact({"bpm": 120.0, "bars": [0.25, 2.25, 4.251], "energy": [3, 9, 0], "sections": [[1, "d"]]})
        self.assertEqual(c, {"bpm": 120.0, "bars": [250, 2000, 2001], "energy": "390", "sections": [[1, "d"]]})

    def test_a_file_name_every_computer_takes(self):
        self.assertEqual(beats.safe('Raga of Revenge (From "DC") / v2?'), "Raga of Revenge (From DC)  v2")


@unittest.skipUnless(beats.shutil.which("ffmpeg"), "needs ffmpeg")
class Run(unittest.TestCase):
    # a made-up song already in the folder, as if downloaded; the script run on it
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        tmp = Path(self.dir.name)
        x, _, _ = test_analyse.song(128, 32, loud=lambda bar: 0.35 if bar < 16 else 2.0)
        pcm = (np.clip(x / np.abs(x).max(), -1, 1) * 32000).astype("<i2")
        with wave.open(str(tmp / "song.wav"), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(test_analyse.RATE)
            w.writeframes(pcm.tobytes())
        self.music = tmp / "music"
        self.music.mkdir()
        subprocess.run(["ffmpeg", "-v", "error", "-i", str(tmp / "song.wav"), str(self.music / "01 - A Song.m4a")], check=True)
        self.tracks = tmp / "tracks.json"
        self.tracks.write_text(json.dumps({"v": 1, "tracks": [{"id": "abcdefghijk", "title": "A Song", "who": "Nobody", "secs": 62}]}))
        self.out = tmp / "beats.json"

    def tearDown(self):
        self.dir.cleanup()

    def run_it(self, *more):
        cmd = [sys.executable, str(HERE / "beats.py"), "--folder", str(self.music), "--tracks", str(self.tracks), "--out", str(self.out), "--no-speech", *more]
        r = subprocess.run(cmd, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
        return r.stdout

    def test_without_keeping_the_audio_nothing_is_left_and_nothing_fetched_again(self):
        self.run_it("--no-keep")
        self.assertIn("abcdefghijk", json.loads(self.out.read_text())["tracks"])
        self.assertEqual(list(self.music.iterdir()), [])
        again = self.run_it("--no-keep")
        self.assertNotIn("couldn't download", again)
        self.assertEqual(list(self.music.iterdir()), [])

    def test_a_song_in_the_folder_gets_its_timings(self):
        self.run_it()
        got = json.loads(self.out.read_text())["tracks"]["abcdefghijk"]
        self.assertAlmostEqual(got["bpm"], 128, delta=1)
        self.assertEqual(len(got["energy"]), len(got["bars"]))
        self.assertIn("d", [k for _, k in got["sections"]])
        self.assertEqual(len(list(self.music.iterdir())), 1)  # (nothing downloaded, and the song kept)


if __name__ == "__main__":
    unittest.main()
