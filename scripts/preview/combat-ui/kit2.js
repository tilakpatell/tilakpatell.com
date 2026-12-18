// The fight's kit, part two, drawn by its own code for the manager's frames (kit2.html says how to open it): names at
// places in calm, the bay's three rings over a mouth's outline, a tablet's arc for a fight both ways up, and the
// Falcon's scope as today's show beside the kit's plot at its true pixels. Nothing here draws a mark of its own.
import { lookOf } from '../../../src/runtime/hud/fight/look.js';
import { paint } from '../../../src/runtime/hud/fight/paint.js';
import { namesOf } from '../../../src/runtime/hud/fight/names.js';
import { ringsOf } from '../../../src/runtime/hud/fight/rings.js';
import { touchArcOf } from '../../../src/runtime/hud/fight/touchArc.js';
import { plotOf } from '../../../src/runtime/hud/fight/plot.js';
import { drawPlot } from '../../../src/runtime/hud/fight/cockpitDraw.js';
import { scope } from '../../../src/components/cockpit/vehicles/falconScreens.js';

const q = new URLSearchParams(location.search);
const part = q.get('part') ?? 'names';
const [W, H] = (q.get('size') ?? '1920x1080').split('x').map(Number);
const stage = document.getElementById('stage');
const words = document.getElementById('words');
stage.style.width = `${W}px`;
stage.style.height = `${H}px`;
const canvas = document.getElementById('kit');
const dpr = window.devicePixelRatio || 1;
canvas.width = W * dpr;
canvas.height = H * dpr;
const ctx = canvas.getContext('2d');
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
const look = lookOf({ skin: q.get('skin') ?? 'xwing', scale: 1 });
const say = (cls, [x, y], html, style = '') => words.insertAdjacentHTML('beforeend', `<span class="${cls}" style="left:${x}px;top:${y}px;${style}">${html}</span>`);
const note = (text) => say('note', [0, 0], text, 'top:auto');

const names = () => {
  const list = [
    { id: 'Relay station', at: [520, 380], picked: false, docks: true, range: 40 },
    { id: 'Ice moon', at: [1380, 300], picked: false, range: 90 },
    { id: 'Gate', at: [1500, 640], picked: true, range: 120 },
    { id: 'Wreck field', at: [700, 760], picked: false, range: 60 },
    { id: 'Home', at: null, bearing: 250, range: 400 },
    { id: 'Trader', at: null, bearing: 70, range: 300 },
    { id: 'Too near the sight', at: [990, 560], range: 10 },
  ].map((r) => ({ name: r.id, bearing: null, docks: false, picked: false, ...r }));
  for (const n of namesOf(list, { view: { w: W, h: H, safe: { top: 0, right: 0, bottom: 0, left: 0 } }, sight: [W / 2, H / 2], state: 'calm' })) {
    paint(ctx, n.mark, look, { at: n.at });
    say('fight-word', n.text, n.name, `translate:${n.align === 'right' ? '-100%' : '0'} -50%`);
  }
  note('the kit’s names.js in calm: six of seven places named, two at the frame’s edge on their bearing; the one by the sight yields');
};

const rings = () => {
  const pass = (q.get('pass') ?? 'speed,angle,off').split(',');
  const mouth = { at: [W / 2, H * 0.45], width: 520, height: 290 };
  ctx.strokeStyle = 'rgb(255 255 255 / 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mouth.at[0] - mouth.width / 2 - 40, mouth.at[1] - mouth.height / 2 - 30, mouth.width + 80, mouth.height + 60);
  const t = (k) => ({ value: pass.includes(k) ? 1 : 3, max: 2 });
  paint(ctx, ringsOf({ mouth, speed: t('speed'), angle: t('angle'), off: t('off') }), look, { at: mouth.at, u: 1 });
  note(`the kit’s rings.js over a mouth’s outline (no plate yet): passing ${pass.join(', ') || 'none'}`);
};

const tablet = () => {
  const fight = q.get('fight') ?? 'flight';
  const safe = { top: 24, right: 20, bottom: 20, left: 20 };
  const a = touchArcOf(fight, { width: W, height: H, scale: 1, safe });
  ctx.fillStyle = 'rgb(255 255 255 / 0.05)';
  ctx.fillRect(a.stick.x0, a.stick.y0, a.stick.x1 - a.stick.x0, a.stick.y1 - a.stick.y0);
  for (const c of a.controls) {
    say('ring', [c.x, c.y], '', `width:${c.d}px;height:${c.d}px`);
    say('cap', [c.x, c.y + c.d / 2 + 4], c.verb, 'translate:-50% 0');
  }
  if (fight !== 'duel') paint(ctx, plotOf({ hull: 'xwing', damage: {}, shields: 1, contacts: [], state: 'fight' }), look, { at: a.plot, u: 1 });
  else say('cap', a.plot, 'your own lines ride here', 'translate:-50% -50%');
  say('cap', [a.stick.x0 + 8, a.stick.y0 + 8], 'the stick appears here');
  note(`the kit’s touchArc.js: ${fight}, ${W} × ${H}, safe area ${safe.top}/${safe.right}/${safe.bottom}/${safe.left}; ${a.controls.length} controls`);
};

const scopeSide = () => {
  // (each at its true pixels, 256 × 207 as falcon.js's first screen has them, then shown four times for the eye)
  const make = (x, label, draw) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 207;
    draw(c.getContext('2d'), 256, 207);
    c.style.cssText = `position:absolute;left:${x}px;top:120px;width:${256 * 3}px;height:${207 * 3}px;image-rendering:pixelated`;
    stage.append(c);
    say('cap', [x, 90], label);
  };
  make(60, 'today: falconScreens.js’s scope, a show', (g, w, h) => scope(g, w, h, 1.3));
  make(1000, 'the kit: drawPlot, the Falcon’s own hull hurt, shields at half, two contacts', (g, w, h) =>
    drawPlot(g, w, h, { hull: 'falcon', damage: { engines: 0.4, wings: 1, guns: 1, shields: 1 }, shields: 0.5, contacts: [{ b: 30, r: 0.6, side: 'foe' }, { b: 200, r: 0.3, side: 'friend' }], state: 'fight' }, '#7dffa8'),
  );
  note('the Falcon’s first console screen at its true 256 × 207 pixels, shown three times their size');
};

const run = async () => {
  const plate = window.__plateData ?? null;
  const img = document.getElementById('plate');
  if (plate) {
    img.src = plate;
    await img.decode();
  } else img.style.visibility = 'hidden';
  ({ names, rings, tablet, scope: scopeSide })[part]();
  document.body.dataset.ready = '';
};
run();
