"""A song's timings, from its samples: where its beats and bars fall, how
loud each bar is, and where it builds, drops and breaks. Only timings come
out of here; the party at Granby Ct plays the songs in YouTube's own player
and keeps time from these (src/components/dickansh/beats.json).

numpy only, so it runs anywhere ffmpeg can decode the audio:
  timings(samples, rate) -> { bpm, beats: [s], bars: [s], energy: [0..9 a bar],
                              sections: [[bar, 'b' | 'd' | 'r']] }
  ('b' a build into a drop, 'd' the drop, 'r' a break: the beat out, quiet)

The beats are found the usual way: an onset envelope (how much louder each
band of the spectrum got, frame to frame), the tempo from where that envelope
best repeats, then the beats by dynamic programming, each beat where the
envelope is strong and about a beat's length after the one before (Ellis,
"Beat tracking by dynamic programming", 2007). The bar's first beat is the
one of the four where the kick (the low band) hits hardest.
"""

import numpy as np

HOP = 512
FFT = 2048
LOW_HZ = 150  # the kick's band
# when a frame's onset is heard, after the frame's start, in samples: about
# mid-window and a hop on (measured on clicks: test_analyse.py)
LAG = FFT // 2 + HOP


def onsets(samples, rate):
    """The onset envelope, the low band's, and the frame rate: one value a hop."""
    x = np.asarray(samples, dtype=np.float32)
    if x.size < FFT:
        x = np.pad(x, (0, FFT - x.size))
    frames = 1 + (x.size - FFT) // HOP
    low = int(LOW_HZ * FFT / rate) + 1
    window = np.hanning(FFT).astype(np.float32)
    env, kick, rms = np.zeros(frames), np.zeros(frames), np.zeros(frames)
    prev = None
    # (a thousand frames at a time, so a long song needn't fit in memory at once)
    for a in range(0, frames, 1000):
        b = min(frames, a + 1000)
        idx = np.arange(FFT)[None, :] + HOP * np.arange(a, b)[:, None]
        chunk = x[idx]
        logs = np.log1p(np.abs(np.fft.rfft(chunk * window, axis=1)) * 10)
        rise = np.maximum(0.0, np.diff(logs, axis=0, prepend=logs[:1] if prev is None else prev))
        env[a:b] = rise.sum(axis=1)
        kick[a:b] = rise[:, :low].sum(axis=1)
        rms[a:b] = np.sqrt((chunk.astype(np.float64) ** 2).mean(axis=1))
        prev = logs[-1:]
    # (the envelope less its slow average, so a loud stretch doesn't count as onsets)
    k = max(1, int(rate / HOP))  # a second
    env = np.maximum(0.0, env - np.convolve(env, np.ones(k) / k, mode="same"))
    sd = env.std() or 1.0
    return env / sd, kick, rms, rate / HOP


def tempo(env, fps, lo=70.0, hi=180.0):
    """Beats a minute: the lag where the envelope best matches itself, weighted towards 120."""
    env = env - env.mean()
    n = env.size
    spec = np.fft.rfft(env, 2 * n)
    ac = np.fft.irfft(spec * np.conj(spec))[:n]
    lags = np.arange(1, n)
    bpm = 60.0 * fps / lags
    ok = (bpm >= lo) & (bpm <= hi)
    weight = np.exp(-0.5 * (np.log2(bpm / 120.0) / 0.9) ** 2)
    score = np.where(ok, ac[1:] * weight, -np.inf)
    lag = lags[int(np.argmax(score))]
    # (a finer lag: the peak's parabola)
    a, b, c = ac[lag - 1], ac[lag], ac[lag + 1] if lag + 1 < n else ac[lag]
    d = 0.5 * (a - c) / (a - 2 * b + c) if (a - 2 * b + c) != 0 else 0.0
    return 60.0 * fps / (lag + float(np.clip(d, -0.5, 0.5)))


def track(env, fps, bpm, tightness=100.0):
    """The frames the beats fall on, by dynamic programming."""
    period = 60.0 * fps / bpm
    n = env.size
    score = env.astype(np.float64).copy()
    back = np.full(n, -1)
    lo, hi = int(round(period / 2)), int(round(period * 2))
    offsets = np.arange(lo, hi + 1)
    cost = -tightness * np.log(offsets / period) ** 2
    for t in range(lo, n):
        prev = t - offsets
        ok = prev >= 0
        if not ok.any():
            continue
        cand = score[prev[ok]] + cost[ok]
        i = int(np.argmax(cand))
        if cand[i] > 0:
            score[t] = env[t] + cand[i]
            back[t] = prev[ok][i]
    # the last beat: the best score in the last beat's length, then back from it
    tail = max(0, n - int(round(period)))
    t = tail + int(np.argmax(score[tail:]))
    beats = []
    while t >= 0:
        beats.append(t)
        t = back[t]
    return np.array(beats[::-1])


def downbeat(beats, kick):
    """Which of the first four beats is a bar's first: where the kick lands hardest."""
    hits = kick[np.clip(beats, 0, kick.size - 1)]
    sums = [hits[k::4].mean() if hits[k::4].size else 0 for k in range(4)]
    return int(np.argmax(sums))


def sections(energy, min_gap=8):
    """Builds, drops and breaks from each bar's loudness (0 to 9)."""
    e = np.asarray(energy, dtype=float)
    out = []
    if e.size < 8:
        return out
    hi = np.percentile(e, 60)
    lo = min(np.percentile(e, 35), np.median(e) - 2)  # (well under the song's usual)
    last_drop = -min_gap
    for i in range(4, e.size - 2):
        before = e[i - 4 : i].mean()
        after = e[i : i + 4].mean()
        if after >= hi and after - before >= 1.5 and i - last_drop >= min_gap:
            start = i - 4
            while start > 0 and e[start - 1] < e[start] and i - start < 8:
                start -= 1
            out.append([start, "b"])
            out.append([i, "d"])
            last_drop = i
    # a break: four bars or more under the quiet line, outside a build
    run = 0
    for i, v in enumerate(e):
        run = run + 1 if v <= lo else 0
        if run == 4:
            start = i - 3
            if not any(s <= start < s + 8 for s, k in out if k == "b"):
                out.append([start, "r"])
    return sorted(out)


def on_the_kick(beats, kick):
    """The beats, moved half a beat if the kick falls between them: the
    envelope can lock onto the hats, which are off the beat in dance music."""
    if beats.size < 4:
        return beats
    mids = ((beats[:-1] + beats[1:]) // 2).astype(int)
    at = kick[np.clip(beats, 0, kick.size - 1)].mean()
    between = kick[np.clip(mids, 0, kick.size - 1)].mean()
    return mids if between > at * 1.3 else beats


def timings(samples, rate):
    env, kick, rms, fps = onsets(samples, rate)
    if env.max() <= 0 or rms.max() < 1e-4:
        return {"bpm": 0, "beats": [], "bars": [], "energy": [], "sections": []}
    bpm = tempo(env, fps)
    beats = on_the_kick(track(env, fps, bpm), kick)
    if beats.size < 8:
        return {"bpm": round(bpm, 2), "beats": [], "bars": [], "energy": [], "sections": []}
    # the tempo again from the beats found: the line through them, finer than a frame
    bpm = 60.0 * fps / float(np.polyfit(np.arange(beats.size), beats, 1)[0])
    first = downbeat(beats, kick)
    bar_frames = beats[first::4]
    loud = []
    for i, f in enumerate(bar_frames):
        end = bar_frames[i + 1] if i + 1 < bar_frames.size else min(rms.size, f + (f - bar_frames[i - 1] if i else 1))
        loud.append(float(np.mean(rms[f:max(end, f + 1)])))
    loud = np.array(loud)
    top = np.percentile(loud, 95) or 1.0
    energy = np.clip(np.round(9 * loud / top), 0, 9).astype(int)
    return {
        "bpm": round(bpm, 2),
        "beats": [round(float(b) / fps + LAG / rate, 3) for b in beats],
        "bars": [round(float(b) / fps + LAG / rate, 3) for b in bar_frames],
        "energy": [int(v) for v in energy],
        "sections": sections(energy),
    }
