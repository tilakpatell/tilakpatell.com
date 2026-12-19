#!/usr/bin/env python3
"""References for the characters with no voice of their own to clone: the site's invented
villagers and the like. Their sources say how they sound ({"design": "an elderly, warm..."}),
Qwen3-TTS VoiceDesign says a few of their own lines in that voice several times over, and the
judge keeps the take it hears best (every word there, natural) as refs/<who>.wav, with the
words in refs/<who>.txt. generate.py then clones from it like any other reference.

    python scripts/voices/design.py                 every designed voice with no reference yet
    python scripts/voices/design.py --only nana     just these
    python scripts/voices/design.py --refresh       make them all again

Runs the VoiceDesign model in the qwen engine's venv (engines/README.md).
"""

import argparse
import json
import subprocess
import sys

from common import CACHE, HERE, REFS, console, read, speakable, write

import engines
from grab import configs

DESIGN = CACHE / "design"
# a passage of the voice's own lines this long: long enough to learn the voice from, short
# enough (under 11.5 s) for every engine to take whole
LEAST, MOST = 18, 30
# what to say when a voice has no lines yet
STANDIN = "Well, hello there. I didn't see you come in. Sit down, if you like, and tell me what brings you all the way out here today."


def passage(lines):
    """Some of a voice's own lines, whole, LEAST to MOST words in all, or the stand-in."""
    said = []
    for text in sorted({speakable(t) for t in lines}, key=len):
        if len(" ".join(said + [text]).split()) <= MOST:
            said.append(text)
        if len(" ".join(said).split()) >= LEAST:
            break
    return " ".join(said) if len(" ".join(said).split()) >= LEAST // 2 else STANDIN


def score(meant, wav, judge, max_wer=0.15, min_s=3.0, max_s=11.5):
    heard = judge.hear(wav)
    w = judge.wer(meant, heard)
    mos = judge.naturalness(wav)
    seconds = len(wav) / 16000
    ok = w <= max_wer and min_s <= seconds <= max_s
    return {"heard": heard, "wer": round(w, 3), "utmos": round(mos, 2), "seconds": round(seconds, 2), "score": round(mos - 3 * w, 3) if ok else None}


def pick_take(scored, relaxed=False):
    """Best passing take, or when relaxed=True the cleanest accented take within 2.5-13 s and WER <= 0.28."""
    good = sorted([t for t in scored if t[2]["score"] is not None], key=lambda t: -t[2]["score"])
    if good:
        return good[0]
    if not relaxed:
        return None
    soft = [t for t in scored if t[2]["wer"] <= 0.28 and 2.5 <= t[2]["seconds"] <= 13.0]
    if not soft:
        return None
    best = max(soft, key=lambda t: t[2]["utmos"] - 3 * t[2]["wer"])
    return (best[0], best[1], {**best[2], "score": round(best[2]["utmos"] - 3 * best[2]["wer"], 3)})


def run_batch(python, voices, items):
    DESIGN.mkdir(parents=True, exist_ok=True)
    jobs = DESIGN / "jobs.json"
    jobs.write_text(json.dumps({"voices": {w: {"wav": "", "design": d} for w, d in voices.items()}, "items": items}), encoding="utf-8")
    with open(DESIGN / "design.log", "a", encoding="utf-8") as log:
        r = subprocess.run([python, str(HERE / "engines" / "design.py"), str(jobs)], stdout=subprocess.PIPE, stderr=log, text=True, encoding="utf-8", errors="replace", cwd=str(HERE / "engines"))
    for line in r.stdout.splitlines():
        if line.startswith("fail"):
            print(f"  ({line.split(chr(9), 2)[-1]})")


def main():
    console()
    ap = argparse.ArgumentParser(description="Make the designed voices' references.")
    ap.add_argument("--only", help="just these voices, comma-separated")
    ap.add_argument("--takes", type=int, default=6, help="takes to choose each reference from")
    ap.add_argument("--refresh", action="store_true", help="make references that are there already again")
    args = ap.parse_args()

    only = set(args.only.split(",")) if args.only else None
    designs = {w: c["design"] for w, c in configs().items() if c.get("design") and (not only or w in only)}
    todo = {w: d for w, d in designs.items() if args.refresh or not (REFS / f"{w}.wav").exists()}
    if not todo:
        print("Every designed voice has its reference (--refresh makes them again).")
        return
    python = engines.python("qwen")
    if not python:
        sys.exit("The qwen engine's venv isn't set up: see scripts/voices/engines/README.md")
    lines_file = HERE / "lines.json"
    lines = json.loads(lines_file.read_text(encoding="utf-8")) if lines_file.exists() else []
    texts = {w: passage([l["text"] for l in lines if l["who"] == w]) for w in todo}
    items = [{"who": w, "text": texts[w], "out": str(DESIGN / w / f"{k}.wav"), "seed": 7000 + k} for w in todo for k in range(args.takes)]
    print(f"Designing {len(todo)} voices, {args.takes} takes each")
    run_batch(python, todo, items)

    import judge

    REFS.mkdir(parents=True, exist_ok=True)
    missed = {}
    for w, d in todo.items():
        takes = [(k, DESIGN / w / f"{k}.wav") for k in range(args.takes)]
        scored = [(k, f, score(texts[w], read(f), judge)) for k, f in takes if f.exists()]
        chosen = pick_take(scored)
        if not chosen:
            missed[w] = (d, scored)
            continue
        k, f, s = chosen
        write(REFS / f"{w}.wav", read(f, 24000), 24000)
        (REFS / f"{w}.txt").write_text(texts[w] + "\n", encoding="utf-8")
        (REFS / f"{w}.json").write_text(json.dumps({"design": d, "take": k, **s}, indent=1), encoding="utf-8")
        print(f"{w}: take {k}, UTMOS {s['utmos']}, WER {s['wer']}, {s['seconds']} s: “{texts[w]}”")

    if missed:
        retry_voices = {w: d for w, (d, _) in missed.items()}
        retry_items = [{"who": w, "text": STANDIN, "out": str(DESIGN / w / f"standin-{k}.wav"), "seed": 7100 + k} for w in retry_voices for k in range(max(args.takes, 8))]
        print(f"Retrying {len(retry_voices)} voice(s) on plain passage: {', '.join(sorted(retry_voices))}")
        run_batch(python, retry_voices, retry_items)
        for w, (d, prev) in missed.items():
            takes = [(f"standin-{k}", DESIGN / w / f"standin-{k}.wav") for k in range(max(args.takes, 8))]
            scored = [(k, f, score(STANDIN, read(f), judge)) for k, f in takes if f.exists()]
            chosen = pick_take(scored, relaxed=True) or pick_take(prev, relaxed=True)
            if not chosen:
                worst = min(scored + prev, key=lambda t: t[2]["wer"])[2] if (scored or prev) else None
                why = f" (best: WER {worst['wer']}, {worst['seconds']} s)" if worst else ""
                print(f"{w}: no take came out right (cache/design/{w}/){why}; try --takes 12, or a shorter passage")
                continue
            k, f, s = chosen
            said = STANDIN if str(k).startswith("standin-") else texts[w]
            write(REFS / f"{w}.wav", read(f, 24000), 24000)
            (REFS / f"{w}.txt").write_text(said + "\n", encoding="utf-8")
            (REFS / f"{w}.json").write_text(json.dumps({"design": d, "take": k, **s}, indent=1), encoding="utf-8")
            print(f"{w}: take {k}, UTMOS {s['utmos']}, WER {s['wer']}, {s['seconds']} s: “{said}”")


if __name__ == "__main__":
    main()
