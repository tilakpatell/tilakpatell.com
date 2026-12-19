/* global window, OfflineAudioContext, AudioBufferSourceNode */
// Each ship's engine, flown through one scripted run and rendered offline
// through the site's own modules (src/components/universe/sounds.js's
// shipEngine and boostSound, lib/audio.js's master chain), so what it measures
// is what a visitor hears, without a speaker: Chromium's OfflineAudioContext
// stands in for the page's AudioContext, and the run's inputs are set at each
// thirtieth of a second, as a frame would.
//
// The run (24 s): idle, full throttle from rest, a boost, the boost let go, the
// throttle tapped four times, two boosts in quick succession, a hard brake, and
// coasting down to idle.
//
// Per ship it reports: the peak (dBFS, sample), the loudness (LUFS, BS.1770
// gated), the biggest jump in momentary loudness from one tenth of a second to
// the next (LU: the "pumping" of the throttle), the engine's pitch sweep
// (semitones, from its own levels()), the number of one-shot sounds started and
// how often they repeat a minute, and samples over 0 dBFS. With --out it also
// writes each run as an MP3 there, to listen to.
//
//   npx vite --port 5173 &
//   node scripts/audio/engine-render.mjs [--url http://127.0.0.1:5173] [--ships xwing,falcon] [--out dir] [--json file]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') ? true : argv[++i];
const URL_ = args.url ?? 'http://127.0.0.1:5173';
const exe = args.chromium ?? process.env.CHROMIUM ?? '/opt/pw-browsers/chromium';
const SHIPS = (args.ships ?? 'xwing,falcon,cruiser,rv,destroyer').split(',');
const SR = 48000;
const SECONDS = 24;

// the run: [from s, to s, { throttle, boost }]
export const RUN = [
  [0, 2, { throttle: 0 }],
  [2, 6, { throttle: 1 }],
  [6, 9, { throttle: 1, boost: true }],
  [9, 10, { throttle: 1 }],
  ...[0, 1, 2, 3].map((i) => [10 + i, 10.5 + i, { throttle: 1 }]),
  ...[0, 1, 2, 3].map((i) => [10.5 + i, 11 + i, { throttle: 0 }]),
  [14, 14.6, { throttle: 1, boost: true }],
  [14.6, 15.2, { throttle: 1 }],
  [15.2, 15.8, { throttle: 1, boost: true }],
  [15.8, 16, { throttle: 1 }],
  [16, 19, { throttle: -1 }],
  [19, 24, { throttle: 0 }],
];

// (in the page: the run flown, the engine and its boosts driven, the master rendered)
async function renderIn(page, kind) {
  return page.evaluate(
    async ({ kind, RUN, SR, SECONDS }) => {
      const off = new OfflineAudioContext(2, SR * SECONDS, SR);
      const go = off.resume.bind(off);
      off.resume = () => Promise.resolve(); // (the site's own wake-ups: the run resumes it, go())
      window.AudioContext = function AudioContext() {
        return off;
      };
      window.webkitAudioContext = undefined;
      // (every one-shot started: a buffer that doesn't loop)
      const shots = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...a) {
        if (!this.loop) shots.push(+(a[0] ?? off.currentTime).toFixed(2));
        return start.apply(this, a);
      };
      const audio = await import('/src/lib/audio.js');
      const s = await import('/src/components/universe/sounds.js');
      audio.audioContext();
      const engine = s.shipEngine(kind);
      // (its loops loaded before the first frame)
      const spec = s.ENGINES[kind];
      await Promise.allSettled([audio.loadBuffer(spec.src), ...['body', 'burn', 'retro'].map((l) => audio.loadBuffer(s.layerSrc(spec.cls, l))), audio.loadBuffer('/audio/clips/xwing-pass.mp3'), audio.loadBuffer('/audio/engines/thruster.mp3')]);
      await new Promise((r) => setTimeout(r, 200));
      const cruise = 3.3;
      const at = (t) => RUN.find(([a, b]) => t >= a && t < b)?.[2] ?? { throttle: 0 };
      let speed = 0;
      let rush = 0;
      let rushM = 0;
      let boosting = false;
      let boosts = 0;
      let heard = -9;
      const rates = [];
      const dt = 1 / 30;
      for (let t = dt; t < SECONDS - 0.05; t += dt) {
        off.suspend(t).then(() => {
          const inp = at(t);
          const thr = inp.throttle;
          const want = thr > 0 ? (inp.boost ? 2 * cruise : cruise * thr) : thr < 0 ? 0 : speed;
          const tau = thr < 0 ? 0.8 : thr > 0 ? (want > speed ? 1.2 : 1.5) : 6;
          speed += (want - speed) * (1 - Math.exp(-dt / tau));
          if (thr === 0) speed *= Math.exp(-dt / 6);
          const nowBoost = Boolean(inp.boost) && thr > 0 && speed > cruise * 0.7;
          const lit = nowBoost && !boosting;
          boosting = nowBoost;
          const k = 1 - Math.exp(-4 * dt);
          rushM += ((boosting ? 1 : 0) - rushM) * k;
          rush += (rushM - rush) * k;
          // (the crew's panel: a boost that lights plays its burst, once in 1.2 s)
          if (lit && t - heard > 1.2) {
            heard = t;
            s.boostSound(kind, boosts++ === 0);
          }
          const drive = Math.max(0, thr);
          engine.set({ speed, boost: boosting, on: true, throttle: thr, rush, warp: 0, burning: inp.boost ? drive : 0 });
          const l = engine.levels();
          if (l?.rate) rates.push(l.rate);
          go();
        });
      }
      const buf = await off.startRendering();
      const enc = (a) => {
        const b = new Uint8Array(a.buffer);
        let str = '';
        for (let i = 0; i < b.length; i += 0x8000) str += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
        return btoa(str);
      };
      return { L: enc(buf.getChannelData(0)), R: enc(buf.getChannelData(1)), shots, rates };
    },
    { kind, RUN, SR, SECONDS },
  );
}

const dec = (b64) => {
  const b = Buffer.from(b64, 'base64');
  return new Float32Array(b.buffer, b.byteOffset, b.length / 4);
};

// BS.1770's K-weighting at 48 kHz: a high shelf, then a high pass
function kWeight(x) {
  const stages = [
    [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
    [1.0, -2.0, 1.0, -1.99004745483398, 0.99007225036621],
  ];
  let y = Float64Array.from(x);
  for (const [b0, b1, b2, a1, a2] of stages) {
    const out = new Float64Array(y.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < y.length; i++) {
      const v = b0 * y[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = y[i]; y2 = y1; y1 = v;
      out[i] = v;
    }
    y = out;
  }
  return y;
}
const lufs = (ms) => -0.691 + 10 * Math.log10(Math.max(ms, 1e-12));

export function measure(L, R, shots, rates) {
  let peak = 0;
  let over = 0;
  for (const ch of [L, R]) for (let i = 0; i < ch.length; i++) {
    const a = Math.abs(ch[i]);
    if (a > peak) peak = a;
    if (a > 1) over++;
  }
  const kl = kWeight(L);
  const kr = kWeight(R);
  const win = 0.4 * SR;
  const hop = 0.1 * SR;
  const blocks = [];
  for (let s = 0; s + win <= kl.length; s += hop) {
    let sum = 0;
    for (let i = s; i < s + win; i++) sum += kl[i] * kl[i] + kr[i] * kr[i];
    blocks.push(sum / win);
  }
  const abs = blocks.filter((z) => lufs(z) > -70);
  const mean = (a) => a.reduce((p, q) => p + q, 0) / Math.max(1, a.length);
  const rel = lufs(mean(abs)) - 10;
  const gated = abs.filter((z) => lufs(z) > rel);
  const momentary = blocks.map(lufs);
  let jump = 0;
  let jumpAt = 0;
  for (let i = 1; i < momentary.length; i++)
    if (momentary[i] > -60 && momentary[i - 1] > -60 && Math.abs(momentary[i] - momentary[i - 1]) > jump) {
      jump = Math.abs(momentary[i] - momentary[i - 1]);
      jumpAt = (i * hop + win) / SR;
    }
  const lo = Math.min(...rates);
  const hi = Math.max(...rates);
  return {
    peakDb: +(20 * Math.log10(Math.max(peak, 1e-9))).toFixed(2),
    lufs: +lufs(mean(gated)).toFixed(1),
    loudestMomentary: +Math.max(...momentary).toFixed(1),
    quietestMomentary: +Math.min(...momentary.filter((m) => m > -70)).toFixed(1),
    jumpLu: +jump.toFixed(2),
    jumpAt: +jumpAt.toFixed(1),
    pitchSweepSemitones: rates.length ? +(12 * Math.log2(hi / lo)).toFixed(2) : null,
    oneShots: shots.length,
    oneShotsPerMinute: +((shots.length * 60) / SECONDS).toFixed(1),
    over0dB: over,
  };
}

function writeMp3(dir, name, L, R) {
  const n = L.length;
  const pcm = Buffer.alloc(n * 4);
  const q = (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  for (let i = 0; i < n; i++) {
    pcm.writeInt16LE(q(L[i]), i * 4);
    pcm.writeInt16LE(q(R[i]), i * 4 + 2);
  }
  const raw = join(dir, `${name}.raw`);
  writeFileSync(raw, pcm);
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 's16le', '-ar', String(SR), '-ac', '2', '-i', raw, '-b:a', '96k', join(dir, `${name}.mp3`)]);
  execFileSync('rm', [raw]);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const browser = await chromium.launch({ executablePath: exe, args: ['--autoplay-policy=no-user-gesture-required'] });
  const results = {};
  try {
    for (const kind of SHIPS) {
      const page = await browser.newPage();
      if (args.verbose) page.on('console', (m) => console.log('page:', m.text()));
      const errors = [];
      page.on('pageerror', (e) => errors.push(String(e)));
      await page.route(`${URL_}/__render`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>render</title>' }));
      await page.goto(`${URL_}/__render`);
      const got = await renderIn(page, kind);
      const L = dec(got.L);
      const R = dec(got.R);
      results[kind] = { ...measure(L, R, got.shots, got.rates), shotTimes: got.shots, errors };
      if (args.out) {
        mkdirSync(args.out, { recursive: true });
        writeMp3(args.out, kind, L, R);
      }
      console.log(kind, JSON.stringify(results[kind]));
      await page.close();
    }
  } finally {
    await browser.close();
  }
  if (args.json) writeFileSync(args.json, JSON.stringify(results, null, 2));
}
