"""Download the party's songs to this computer and write down when their beats fall.

The party at Granby Ct plays Sai's playlist for Dickansh in YouTube's own
player and keeps its lights, crowd and bursts on each song's beat. It can't
hear the player, so it reads each song's timings from
src/components/dickansh/beats.json, which this script writes. Run it on your
own computer: YouTube refuses downloads from cloud machines. Only the timings
go into the repo; the audio stays in your Downloads folder (or, with
--no-keep, each song is deleted as soon as it's read: a few MB at a time).

It needs no copy of the repo: this file, analyse.py and tracks.json in one
folder will do, with --tracks tracks.json --out beats.json.

  pip install pytubefix numpy        (and ffmpeg: brew install ffmpeg)
  python scripts/dickansh-beats/beats.py
    --folder DIR   where the audio goes (default ~/Downloads/dickansh_music)
    --only ID ...  just these songs (YouTube ids from tracks.json)
    --again        analyse songs that already have timings
    --no-speech    skip downloading his graduation speech
    --no-keep      delete each song once its timings are saved (and skip the speech)
    --tracks, --out  another track list and timings file (the tests')

A song already in the folder isn't downloaded again; a song with timings isn't
analysed again (without --again). It saves after every song, so stopping it
half way loses nothing. Then commit src/components/dickansh/beats.json.

beats.json: { v: 1, tracks: { id: { bpm, bars, energy, sections } } }
  bars      the bars' first beats: the first in ms, then each the ms after the last
  energy    a digit a bar, 0 quiet to 9 loudest
  sections  [[bar, 'b' | 'd' | 'r']]: a build, the drop, a break (analyse.py)
"""

import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

import analyse

ROOT = Path(__file__).resolve().parents[2]
TRACKS = ROOT / "src/components/dickansh/tracks.json"
BEATS = ROOT / "src/components/dickansh/beats.json"
SPEECH = ("saQ8tPK61o8", "Eekansh's speech at Graduation - GMHS class of 2023")
RATE = 22050
CLIENTS = ("WEB", "MWEB", "ANDROID_VR", "IOS", "TV")


def safe(name):
    """A file name every computer accepts."""
    return re.sub(r'[\\/:*?"<>|\x00-\x1f]', "", name).strip(" .")[:120]


def download(vid, path):
    """The video's audio to path (an .m4a), by the first client YouTube answers."""
    from pytubefix import YouTube

    last = None
    for client in CLIENTS:
        try:
            yt = YouTube(f"https://www.youtube.com/watch?v={vid}", client=client)
            stream = yt.streams.get_audio_only("mp4") or yt.streams.get_audio_only()
            if stream is None:
                raise RuntimeError("no audio stream")
            part = stream.download(output_path=str(path.parent), filename=path.name + ".part")
            Path(part).rename(path)
            return
        except Exception as err:  # (each client fails its own way; try the next)
            last = err
    raise RuntimeError(f"no client could fetch it: {last}")


def decode(path):
    """The audio as mono floats at RATE, by ffmpeg."""
    out = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"],
        capture_output=True,
        check=True,
    )
    return np.frombuffer(out.stdout, dtype=np.float32)


def compact(t):
    """analyse.timings, as beats.json keeps it."""
    ms = [round(b * 1000) for b in t["bars"]]
    return {
        "bpm": t["bpm"],
        "bars": ms[:1] + [b - a for a, b in zip(ms, ms[1:])],
        "energy": "".join(str(e) for e in t["energy"]),
        "sections": t["sections"],
    }


def save(beats, out):
    tracks = beats["tracks"]
    lines = [f"{json.dumps(k)}:{json.dumps(tracks[k], separators=(',', ':'))}" for k in tracks]
    out.write_text('{"v":1,"tracks":{\n' + ",\n".join(lines) + "\n}}\n", encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--folder", default=str(Path.home() / "Downloads" / "dickansh_music"))
    ap.add_argument("--only", nargs="*", default=None)
    ap.add_argument("--again", action="store_true")
    ap.add_argument("--no-speech", action="store_true")
    ap.add_argument("--no-keep", action="store_true")
    ap.add_argument("--tracks", default=str(TRACKS))
    ap.add_argument("--out", default=str(BEATS))
    args = ap.parse_args()
    out = Path(args.out)

    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg isn't installed: brew install ffmpeg (macOS), winget install ffmpeg (Windows), apt install ffmpeg (Linux)")
    folder = Path(args.folder).expanduser()
    folder.mkdir(parents=True, exist_ok=True)
    tracks = json.loads(Path(args.tracks).read_text(encoding="utf-8"))["tracks"]
    beats = json.loads(out.read_text(encoding="utf-8")) if out.exists() else {"v": 1, "tracks": {}}
    have = {p.stem.split(" - ", 1)[0]: p for p in folder.glob("*.m4a")}

    if not args.no_speech and not args.no_keep and "00" not in have:
        print("his speech ...", flush=True)
        try:
            download(SPEECH[0], folder / f"00 - {safe(SPEECH[1])}.m4a")
        except Exception as err:
            print(f"  couldn't download it: {err}")

    failed = []
    for n, t in enumerate(tracks, 1):
        vid = t["id"]
        if args.only is not None and vid not in args.only:
            continue
        tag = f"{n:02d}"
        path = have.get(tag) or folder / f"{tag} - {safe(t['title'])}.m4a"
        print(f"{tag} {t['title']}", flush=True)
        done = vid in beats["tracks"] and not args.again
        if done and args.no_keep:
            continue  # (its timings are in; nothing to fetch for a song not kept)
        if not path.exists():
            try:
                download(vid, path)
            except Exception as err:
                print(f"  couldn't download it: {err}")
                failed.append(t["title"])
                continue
        if done:
            continue
        try:
            timing = analyse.timings(decode(path), RATE)
        except Exception as err:
            print(f"  couldn't analyse it: {err}")
            failed.append(t["title"])
            continue
        finally:
            if args.no_keep:
                path.unlink(missing_ok=True)
        beats["tracks"][vid] = compact(timing)
        drops = sum(1 for _, k in timing["sections"] if k == "d")
        print(f"  {timing['bpm']} bpm, {len(timing['bars'])} bars, {drops} drops", flush=True)
        save(beats, out)

    save(beats, out)
    print(f"\n{len(beats['tracks'])} of {len(tracks)} songs have timings, in {out}")
    print("the audio wasn't kept" if args.no_keep else f"the audio is in {folder}")
    if failed:
        print("these didn't work (run it again to retry):\n  " + "\n  ".join(failed))


if __name__ == "__main__":
    main()
