/* global window */
// The ship's and the fight's sounds, in a browser (src/components/universe/
// sounds.js, fightSounds.js, recordings.js): decodes each of the films'
// recordings the fight and Artoo play (their length, channels and peak, so
// a file served as a page or cut to silence fails) and each engine loop (its
// three periods whole, the step where its middle one wraps no bigger than
// the recording's own, its level beside the loop it had before), then plays each sound
// through the site's own master output and measures what comes out of it
// (its loudest RMS over 1.2 s), with the sounds they stand over beside them
// for the mix. It needs the dev server, whose modules it imports by path:
//
//   npx vite --port 5173 &
//   node scripts/sounds-check.mjs [--url http://127.0.0.1:5173] [--chromium /path/to/chrome]
//
// Exit 1 if a clip won't decode or is silent, an engine loop is short or
// clicks where it wraps, a sound that should be heard isn't, the made zap is
// louder than it was, or the page logs an error.
// Nobody can listen from here: a cut that is the wrong sound passes. Listen.
import { chromium } from 'playwright-core';

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') ? true : argv[++i];
const URL_ = args.url ?? 'http://127.0.0.1:5173';
const exe = args.chromium ?? process.env.CHROMIUM ?? '/opt/pw-browsers/chromium';

const CLIPS = ['xwingCannon', 'falconCannon', 'tieCannon', 'blasterHit', 'shipExplosion', 'explosionBig', 'r2Phrases', 'vultureCannon', 'arcCannon', 'ywingCannon', 'turbolaser', 'interceptorScream', 'portalOpen', 'rvStart'];
// [the long loop, its period, the loop it had before, that one's period] (sounds.js's ENGINES)
const LOOPS = [
  ['/audio/engines/xwing-run.mp3', 6, '/audio/engines/xwing.mp3', 0.85],
  ['/audio/engines/falcon-run.mp3', 7, '/audio/engines/falcon.mp3', 3.45],
];
// [what, how it's played, whether something should be heard, how long to
// listen in ms (1200 if not given; a fly-by's whole pass)]
const PLAYS = [
  ['the X-wing’s cannon', "s.fireSound('xwing')", true],
  ['the Falcon’s quad laser', "s.fireSound('falcon')", true],
  ['Chewie’s turret', "s.powerSound('odds', 'shot')", true],
  ['a TIE hunter’s cannon', "f.hunterShotSound('empire')", true],
  ['an X-wing hunter’s cannon', "f.hunterShotSound('rebellion')", true],
  ['a DEA hunter’s zap (made)', "f.hunterShotSound('dea')", true],
  ['a vulture droid’s cannon', "f.hunterShotSound('separatists', 'vulture')", true],
  ['an ARC-170’s cannon', "f.hunterShotSound('republic', 'arc170')", true],
  ['a Y-wing’s cannon', "f.hunterShotSound('rebellion', 'ywing')", true],
  ['a Star Destroyer’s turbolasers', "f.hunterShotSound('navy', undefined, true)", true],
  ['a TIE going past', "s.flybySound('tie')", true, 3200],
  ['a TIE Interceptor going past', "s.flybySound('interceptor')", true, 3200],
  ['the cruiser’s portal gun', "s.fireSound('cruiser')", true],
  ['a portal opening', 's.portalSound()', true, 1800],
  ['a portal shutting (designed)', "r.rickSound('portal-close')", true, 1400],
  ['through a portal (designed)', "r.rickSound('portal-through')", true, 1600],
  ['a step on a hard floor (designed)', "r.rickSound('step-hard')", true],
  ['a step on soft ground (designed)', "r.rickSound('step-soft')", true],
  ['a hit taken (designed)', "r.rickSound('hit')", true],
  ['the RV back after a crash', "s.respawnSound('rv')", true, 3600],
  ['climbing into the RV (its start)', "c.playClip('rvStart', { gain: 0.6 })", true, 3600],
  ['the X-wing’s engine at speed', "(window.__e = s.shipEngine('xwing'), setTimeout(() => window.__e.set({ speed: 8 }), 300), setTimeout(() => window.__e.stop(), 1500))", true],
  ['the Falcon’s engine at speed', "(window.__e = s.shipEngine('falcon'), setTimeout(() => window.__e.set({ speed: 8 }), 300), setTimeout(() => window.__e.stop(), 1500))", true],
  ['a bolt on your shields', 'f.shieldHitSound()', true],
  ['a TIE blown up', "f.shipDownSound('tie')", true],
  ['a pilot blown up (the pop)', "f.shipDownSound('pilot')", true],
  ['your ship going up', 'f.destroyedSound()', true],
  ['Artoo whistles', "s.speak('r2', '[a smug whistle]')", true],
  ['Artoo beeps', "s.speak('r2', '[a nervous beep]')", true],
  ['Artoo reads out', "s.speak('r2', '[The Executor’s lost its bridge.]')", true],
  ['Artoo screams', "s.speak('r2', '[a long, falling scream]')", true],
  ['before: Han’s DL-44', "c.playClip('dl44', { gain: 0.8 })", true],
  ['before: the zap', 's.enemyFireSound()', true],
  ['before: the hit', 's.hitSound()', true],
  ['before: the pop', 's.popSound()', true],
  ['before: the crash', 's.crashSound()', true],
  ['before: out of hyperspace', "c.playClip('hyperspaceExit', { duration: 2 })", true, 2000],
  ['nothing', '0', false],
];

const browser = await chromium.launch({ executablePath: exe, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && !/favicon|WebGL|GPU/i.test(m.text()) && errors.push(m.text()));
await page.goto(URL_, { waitUntil: 'domcontentloaded' });
await page.mouse.click(10, 10);
const got = await page.evaluate(
  async ({ CLIPS, LOOPS, PLAYS }) => {
    const a = await import('/src/lib/audio.js');
    const c = await import('/src/lib/clips.js');
    const s = await import('/src/components/universe/sounds.js');
    const f = await import('/src/components/universe/fightSounds.js');
    const r = await import('/src/lib/rickSounds.js');
    window.localStorage.setItem('tp-sound', 'on');
    const ac = a.audioContext();
    await ac.resume();
    const clips = {};
    for (const id of CLIPS) {
      try {
        const b = await a.loadBuffer(c.CLIPS[id].src);
        let peak = 0;
        for (const v of b.getChannelData(0)) peak = Math.max(peak, Math.abs(v));
        clips[id] = { seconds: +b.duration.toFixed(2), channels: b.numberOfChannels, peak: +peak.toFixed(3) };
      } catch (e) {
        clips[id] = { error: String(e) };
      }
    }
    // each engine loop: whole, seamless where its middle period wraps (the
    // jump from its last sample to its first, against the loop's own median
    // step), and its level (RMS) beside the loop before it
    const rms = (d) => Math.sqrt(d.reduce((m, v) => m + v * v, 0) / d.length);
    const loops = [];
    for (const [src, period, was, wasPeriod] of LOOPS) {
      try {
        const [b, o] = await Promise.all([a.loadBuffer(src), a.loadBuffer(was)]);
        const d = b.getChannelData(0);
        const i0 = Math.round(period * b.sampleRate);
        const mid = d.subarray(i0, 2 * i0);
        const steps = Array.from(mid.subarray(0, 20000), (v, i) => Math.abs(mid[i + 1] - v)).sort((x, y) => x - y);
        const od = o.getChannelData(0);
        const oi = Math.round(wasPeriod * o.sampleRate);
        loops.push({ src, seconds: +b.duration.toFixed(2), wanted: 3 * period, wrap: +(Math.abs(d[i0] - d[2 * i0 - 1]) / steps[10000]).toFixed(2), rms: +rms(mid).toFixed(4), was: +rms(od.subarray(oi, 2 * oi)).toFixed(4) });
      } catch (e) {
        loops.push({ src, error: String(e) });
      }
    }
    const tap = ac.createAnalyser();
    tap.fftSize = 2048;
    a.output().connect(tap);
    a.voiceOutput().connect(tap);
    const buf = new Float32Array(tap.fftSize);
    const loudest = async (ms) => {
      let max = 0;
      for (const end = performance.now() + ms; performance.now() < end; await new Promise((r) => setTimeout(r, 20))) {
        tap.getFloatTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += v * v;
        max = Math.max(max, Math.sqrt(sum / buf.length));
      }
      return +max.toFixed(4);
    };
    const plays = [];
    for (const [what, code, heard, ms = 1200] of PLAYS) {
      await new Promise((r) => setTimeout(r, 900)); // (the last one's tail gone)
      new Function('s', 'f', 'c', 'r', code)(s, f, c, r);
      plays.push({ what, heard, rms: await loudest(ms) });
      if (ms > 1200) await new Promise((r) => setTimeout(r, 600)); // (a long one's fade too)
    }
    return { state: ac.state, clips, loops, plays };
  },
  { CLIPS, LOOPS, PLAYS },
);
await browser.close();

const fails = [];
if (got.state !== 'running') fails.push(`the audio context is ${got.state}`);
for (const [id, c] of Object.entries(got.clips)) {
  console.log(`${id.padEnd(14)} ${c.error ?? `${c.seconds} s, ${c.channels} ch, peak ${c.peak}`}`);
  if (c.error || !(c.seconds > 0.2) || !(c.peak > 0.05)) fails.push(`${id} won’t decode or is silent`);
}
console.log('');
for (const l of got.loops) {
  console.log(`${l.src.padEnd(30)} ${l.error ?? `${l.seconds} s of ${l.wanted}, wraps at ${l.wrap}× its median step, RMS ${l.rms} (before: ${l.was})`}`);
  if (l.error || !(l.seconds >= l.wanted - 0.05)) fails.push(`${l.src} won’t decode or is short`);
  else if (l.wrap > 8) fails.push(`${l.src} clicks where it wraps (${l.wrap}× its median step)`);
}
console.log('');
for (const p of got.plays) {
  console.log(`${p.what.padEnd(30)} ${p.rms.toFixed(4)}`);
  if (p.heard && !(p.rms > 0.001)) fails.push(`${p.what}: nothing heard`);
  if (!p.heard && p.rms > 0.001) fails.push(`${p.what}: something heard`);
}
const zap = got.plays.find((p) => p.what === 'a DEA hunter’s zap (made)').rms;
if (zap > 0.01) fails.push(`the made zap is at ${zap}, louder than it was`);
for (const e of errors) fails.push(`the page: ${e}`);
if (fails.length) {
  console.log(`\n${fails.length} failed:\n  ${fails.join('\n  ')}`);
  process.exit(1);
}
console.log('\nall heard, every clip whole');
