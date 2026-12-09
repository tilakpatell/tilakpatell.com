/* global window */
// The ship's and the fight's sounds, in a browser (src/components/universe/
// sounds.js, fightSounds.js, recordings.js): decodes each of the films'
// recordings the fight and Artoo play (their length, channels and peak, so
// a file served as a page or cut to silence fails), then plays each sound
// through the site's own master output and measures what comes out of it
// (its loudest RMS over 1.2 s), with the sounds they stand over beside them
// for the mix. It needs the dev server, whose modules it imports by path:
//
//   npx vite --port 5173 &
//   node scripts/sounds-check.mjs [--url http://127.0.0.1:5173] [--chromium /path/to/chrome]
//
// Exit 1 if a clip won't decode or is silent, a sound that should be heard
// isn't, the made zap is louder than it was, or the page logs an error.
// Nobody can listen from here: a cut that is the wrong sound passes. Listen.
import { chromium } from 'playwright-core';

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[i + 1]?.startsWith('--') ? true : argv[++i];
const URL_ = args.url ?? 'http://127.0.0.1:5173';
const exe = args.chromium ?? process.env.CHROMIUM ?? '/opt/pw-browsers/chromium';

const CLIPS = ['xwingCannon', 'falconCannon', 'tieCannon', 'blasterHit', 'shipExplosion', 'explosionBig', 'r2Phrases'];
// [what, how it's played, whether something should be heard]
const PLAYS = [
  ['the X-wing’s cannon', "s.fireSound('xwing')", true],
  ['the Falcon’s quad laser', "s.fireSound('falcon')", true],
  ['Chewie’s turret', "s.powerSound('odds', 'shot')", true],
  ['a TIE hunter’s cannon', "f.hunterShotSound('empire')", true],
  ['an X-wing hunter’s cannon', "f.hunterShotSound('rebellion')", true],
  ['a DEA hunter’s zap (made)', "f.hunterShotSound('dea')", true],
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
  async ({ CLIPS, PLAYS }) => {
    const a = await import('/src/lib/audio.js');
    const c = await import('/src/lib/clips.js');
    const s = await import('/src/components/universe/sounds.js');
    const f = await import('/src/components/universe/fightSounds.js');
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
    for (const [what, code, heard] of PLAYS) {
      await new Promise((r) => setTimeout(r, 900)); // (the last one's tail gone)
      new Function('s', 'f', 'c', code)(s, f, c);
      plays.push({ what, heard, rms: await loudest(1200) });
    }
    return { state: ac.state, clips, plays };
  },
  { CLIPS, PLAYS },
);
await browser.close();

const fails = [];
if (got.state !== 'running') fails.push(`the audio context is ${got.state}`);
for (const [id, c] of Object.entries(got.clips)) {
  console.log(`${id.padEnd(14)} ${c.error ?? `${c.seconds} s, ${c.channels} ch, peak ${c.peak}`}`);
  if (c.error || !(c.seconds > 0.2) || !(c.peak > 0.05)) fails.push(`${id} won’t decode or is silent`);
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
