/* global window, navigator */
// The character's film on Tatooine's path (#/tatooine?path), for path-film.mjs
// --ground tatooine --path: strips on the flat, up a 20° dune and over its
// crest, and on a slip face; a walk, a run, a sprint, a start and a stop; a turn
// on the spot; each by keys and again by a standard controller (one put in the
// page, the browser having none); and one with reduced motion. Every game frame
// (the page's clock moved on 16 ms at a time) is read from the page's hook and
// measured by character.mjs; a frame in ten is kept for the strip's sheet. Where
// a strip starts is put by the hook (`path.put`), and its row says so.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { eye, held, joints, played, shake, strides, verdict } from './character.mjs';

const FRAME = 16; // ms of game time a frame
const EVERY = 10; // a picture every this many frames
// places on the baked land (public/tatooine/land/), found by its own sample: x, z, and the
// world's view's yaw in degrees (it looks along sin, −cos), the body facing that way
export const PLACES = Object.freeze({
  flat: { x: -200, z: 0, yaw: 90, words: 'the salt pan, under 2°' },
  dune: { x: -7936, z: 6544, yaw: 199, words: 'a sand dune, 19° to 23° up its face, then its crest' },
  slip: { x: -7984, z: -5792, yaw: 179, words: 'a sand slip face, 33° to 35°, past the sand’s 32°' },
});

const key = (at, code, how) => ({ at, run: (page) => page.keyboard[how](code) });
const axes = (at, a) => ({ at, run: (page) => page.evaluate((v) => (window.__pad.axes = v), a) });
const button = (at, i, down) => ({ at, run: (page) => page.evaluate(([k, d]) => (window.__pad.buttons[k] = { pressed: d, value: d ? 1 : 0 }), [i, down]) });

/** The strips, each by keys and by a controller. */
export function pathStrips() {
  return [
    { id: 'flat-keys', place: 'flat', hand: 'keys', title: 'walk (Alt+W), run (W), sprint (Shift+W), stop', span: 10500, acts: [key(200, 'AltLeft', 'down'), key(200, 'KeyW', 'down'), key(3200, 'AltLeft', 'up'), key(6200, 'ShiftLeft', 'down'), key(9200, 'ShiftLeft', 'up'), key(9200, 'KeyW', 'up')] },
    { id: 'flat-pad', place: 'flat', hand: 'controller', title: 'walk (stick half), run (stick full), sprint (L3), stop', span: 10500, acts: [axes(200, [0, -0.575, 0, 0]), axes(3200, [0, -1, 0, 0]), button(6200, 10, true), button(6300, 10, false), axes(9200, [0, 0, 0, 0])] },
    { id: 'turn-keys', place: 'flat', hand: 'keys', title: 'a turn on the spot: Z held, the camera turned by ←', span: 3000, acts: [key(200, 'KeyZ', 'down'), key(400, 'ArrowLeft', 'down'), key(1000, 'ArrowLeft', 'up'), key(2900, 'KeyZ', 'up')] },
    { id: 'turn-pad', place: 'flat', hand: 'controller', title: 'a turn on the spot: LT held, the right stick', span: 3000, acts: [button(200, 6, true), axes(400, [0, 0, -1, 0]), axes(900, [0, 0, 0, 0]), button(2900, 6, false)] },
    { id: 'dune-keys', place: 'dune', hand: 'keys', title: 'up the dune at a run (W) and over its crest', span: 7500, acts: [key(200, 'KeyW', 'down'), key(7300, 'KeyW', 'up')] },
    { id: 'dune-pad', place: 'dune', hand: 'controller', title: 'up the dune at a run (stick full) and over its crest', span: 7500, acts: [axes(200, [0, -1, 0, 0]), axes(7300, [0, 0, 0, 0])] },
    { id: 'slip-keys', place: 'slip', hand: 'keys', title: 'into the slip face at a run (W)', span: 4500, acts: [key(200, 'KeyW', 'down'), key(4000, 'KeyW', 'up')] },
    { id: 'slip-pad', place: 'slip', hand: 'controller', title: 'into the slip face at a run (stick full)', span: 4500, acts: [axes(200, [0, -1, 0, 0]), axes(4000, [0, 0, 0, 0])] },
    { id: 'reduced', place: 'flat', hand: 'keys', title: 'reduced motion: a run (W) with the camera turned (→)', span: 3600, reduced: true, acts: [key(200, 'KeyW', 'down'), key(1000, 'ArrowRight', 'down'), key(2000, 'ArrowRight', 'up'), key(3200, 'KeyW', 'up')] },
  ];
}

async function sheet(page, plan, tag, s, shots) {
  const p = await page.context().newPage();
  const cols = Math.min(6, shots.length), tw = 320, th = Math.round((tw * plan.height) / plan.width);
  const cells = shots.map(([t, b]) => `<figure><img src="data:image/jpeg;base64,${b.toString('base64')}"><figcaption>${(t / 1000).toFixed(2)} s · tatooine?path · ${s.id} · ${s.hand} · ${plan.quality}</figcaption></figure>`).join('');
  await p.setViewportSize({ width: cols * (tw + 4) + 8, height: 200 });
  await p.setContent(`<style>body{margin:4px;background:#111;color:#ddd;font:11px system-ui}h1{font-size:13px;margin:2px 0 4px}main{display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:4px}figure{margin:0}img{width:${tw}px;height:${th}px;display:block}figcaption{padding:1px 2px}</style><h1>${s.id} · ${s.title} · ${tag} · start put by the hook at ${PLACES[s.place].words}, then by ${s.hand}</h1><main>${cells}</main>`);
  const file = `${tag}-${s.id}.jpg`;
  await p.screenshot({ path: join(plan.out, file), fullPage: true, type: 'jpeg', quality: 80 });
  await p.close();
  return file;
}

/** Plays and measures every strip; writes the sheets and `<tag>.json`; returns the rows. */
export async function filmPath(page, plan, log) {
  const tag = `tatooine-path-${plan.quality}`;
  await page.evaluate(() => {
    window.__pad = { id: 'film', index: 0, mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.__pad];
  });
  const clips = await page.evaluate(() => window.__tatooine__.path.read().clips);
  const rows = [];
  for (const s of pathStrips().filter((x) => !plan.only || plan.only.includes(x.id))) {
    const at = PLACES[s.place];
    await page.emulateMedia({ reducedMotion: s.reduced ? 'reduce' : 'no-preference' });
    await page.evaluate((p) => window.__tatooine__.path.put(p.x, p.z, p.yaw), at);
    await page.clock.runFor(FRAME * 30); // half a second to stand and settle the camera
    const frames = [], shots = [];
    const todo = [...s.acts].sort((a, b) => a.at - b.at);
    for (let t = 0, n = 0; t <= s.span; t += FRAME, n++) {
      while (todo.length && todo[0].at <= t) await todo.shift().run(page);
      await page.clock.runFor(FRAME);
      const f = await page.evaluate(() => window.__tatooine__.path.read());
      frames.push({ t, body: f.body, gait: f.gait, figure: f.figure, camera: f.camera, underfoot: f.underfoot });
      if (n % EVERY === 0) shots.push([t, await page.screenshot({ type: 'jpeg', quality: 72, timeout: 600000 })]);
    }
    for (const a of todo) await a.run(page);
    const numbers = { held: held(frames), strides: strides(frames, clips), joints: joints(frames), eye: eye(frames), played: played(frames), shake: s.reduced ? shake(frames) : null };
    const row = { id: s.id, title: s.title, hand: s.hand, how: `start put by the hook at ${at.words}; then by ${s.hand}`, ground: [...new Set(frames.map((f) => f.underfoot))], climbed: +(frames.at(-1).body.at[1] - frames[0].body.at[1]).toFixed(2), ...numbers, breaks: verdict(numbers), sheet: await sheet(page, plan, tag, s, shots), raw: frames.filter((_, i) => i % 4 === 0).map((f) => ({ t: f.t, at: f.body.at, v: f.body.velocity, rate: f.gait.rate, weights: f.figure?.weights, one: f.figure?.one })) };
    rows.push(row);
    console.log(`${s.id.padEnd(10)} ${row.breaks.length ? 'BREAK' : 'ok   '} slip ${row.held.slipCm} cm · sole ${row.held.soleCm} cm · stride ${JSON.stringify(row.strides)} · joint ${row.joints.mostDeg}° (holding adds ${row.joints.addedDeg}°) · eye ≥ ${row.eye.leastM} m · ${row.played.ones.join(', ') || 'no one-shot'}${row.shake ? ` · jolt ${row.shake.mostCm} cm` : ''}`);
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  writeFileSync(join(plan.out, `${tag}.json`), JSON.stringify({ plan, clips, log, rows }, null, 1));
  return { tag, rows };
}
