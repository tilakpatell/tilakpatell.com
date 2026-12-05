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
    def test_a_song_in_the_folder_gets_its_timings(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            x, _, _ = test_analyse.song(128, 32, loud=lambda bar: 0.35 if bar < 16 else 2.0)
            pcm = (np.clip(x / np.abs(x).max(), -1, 1) * 32000).astype("<i2")
            with wave.open(str(tmp / "song.wav"), "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(test_analyse.RATE)
                w.writeframes(pcm.tobytes())
            music = tmp / "music"
            music.mkdir()
            subprocess.run(["ffmpeg", "-v", "error", "-i", str(tmp / "song.wav"), str(music / "01 - A Song.m4a")], check=True)
            (tmp / "tracks.json").write_text(json.dumps({"v": 1, "tracks": [{"id": "abcdefghijk", "title": "A Song", "who": "Nobody", "secs": 62}]}))
            out = tmp / "beats.json"
            r = subprocess.run(
                [sys.executable, str(HERE / "beats.py"), "--folder", str(music), "--tracks", str(tmp / "tracks.json"), "--out", str(out), "--no-speech"],
                capture_output=True,
                text=True,
            )
            self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
            got = json.loads(out.read_text())["tracks"]["abcdefghijk"]
            self.assertAlmostEqual(got["bpm"], 128, delta=1)
            self.assertEqual(len(got["energy"]), len(got["bars"]))
            self.assertIn("d", [k for _, k in got["sections"]])
            self.assertEqual(len(list(music.iterdir())), 1)  # (nothing downloaded)


if __name__ == "__main__":
    unittest.main()
