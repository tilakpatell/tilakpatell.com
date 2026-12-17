// The combat UI design's frames drawn over a plate (index.html): one frame of frames.mjs, by the address. Every mark is
// SVG in the sight's units, drawn twice, its keel first (the dark edge, a second stroke one unit down: no filter) and
// its line over it; every word is HTML in the house sans with the keel as a text-shadow of no blur. No filter, mask,
// backdrop-filter or zoom anywhere, so a builder can lift these rules into the real HUD.
import { SKINS, frameOf, census, overBudget } from './frames.mjs';
// the fight's kit (src/runtime/hud/fight/): what was judged is what ships, so the instruments are drawn by its code
import { lookOf } from '../../../src/runtime/hud/fight/look.js';
import { paint } from '../../../src/runtime/hud/fight/paint.js';
import { plotOf } from '../../../src/runtime/hud/fight/plot.js';
import { powersOf } from '../../../src/runtime/hud/fight/powers.js';
import { hitRingOf, meterOf, helmOf, throttleOf, leadRingOf } from '../../../src/runtime/hud/fight/meter.js';
// a cap is read from the hands' table, never written from memory (the second amendment): the kit holds no key's name
import { capOf } from '../../../src/lib/input/caps.js';

const q = new URLSearchParams(location.search);
const [W, H] = (q.get('size') ?? '1920x1080').split('x').map(Number);
const hand = q.get('hand') ?? 'keys';
const skin = SKINS[q.get('skin') ?? ''] ?? null;
const frame0 = frameOf(q.get('frame') ?? 'flight-fight', hand);
// &pick=x,y: where the plate's pick stands; the pick's mark, its lead and a battery's lock move there together
const pick = q.get('pick')?.split(',').map(Number);
const dist = q.get('dist'); // (the range as the plate's own overlay wrote it: frame.js's distText, the map's units)
const frame = (() => {
  if (!pick || !frame0) return frame0;
  const lockAt = frame0.parts.find((p) => p.kind === 'lock')?.at;
  if (!lockAt) return frame0;
  const dx = pick[0] - lockAt[0];
  const dy = pick[1] - lockAt[1];
  const move = (at) => [at[0] + dx, at[1] + dy];
  return { ...frame0, parts: frame0.parts.map((p) => (p.kind === 'lock' ? { ...p, at: pick, tag: p.tag && dist ? { ...p.tag, figure: dist } : p.tag } : p.kind === 'lead' ? { ...p, at: move(p.at), from: pick } : p)) };
})();
const root = document.documentElement;
const stage = document.getElementById('stage');
const hud = document.getElementById('hud');
const lines = document.getElementById('lines');

// the HUD's scale, as flight.css's --hud-zoom steps it, and a quarter more by touch (a tablet at arm's length)
const zoom = W >= 3600 && H >= 1800 ? 2 : W >= 3000 && H >= 1500 ? 5 / 3 : W >= 2400 && H >= 1200 ? 4 / 3 : 1;
const U = zoom * (hand === 'touch' ? 1.25 : 1);
root.style.setProperty('--hud-zoom', String(zoom));
root.style.setProperty('--u', `${U}px`);
root.dataset.hand = hand;
stage.style.width = `${W}px`;
stage.style.height = `${H}px`;
lines.setAttribute('viewBox', `0 0 ${W} ${H}`);

const shipSkin = skin ?? SKINS[frame?.skin] ?? SKINS.xwing;
root.style.setProperty('--hot', frame?.accent ?? shipSkin.accent);
// the skin's text face (skins.css's --skin-face; never its title or number face): a duel wears none, the house sans
if (frame?.fight !== 'saber') root.style.setProperty('--font', shipSkin.face);

let GLYPHS = null;
const glyph = (id) => GLYPHS?.getElementById(id)?.innerHTML ?? '';
// the kit's canvas over the plate, and its look: the skin's (or a duel's blade's) accent, at the HUD's scale
const kitCanvas = document.getElementById('kit');
// (as many pixels as the screen has under it, as surface.js sizes the real one, so a four-times crop is sharp)
const dpr = window.devicePixelRatio || 1;
kitCanvas.width = W * dpr;
kitCanvas.height = H * dpr;
const kit = kitCanvas.getContext('2d');
kit.setTransform(dpr, 0, 0, dpr, 0, 0);
const skinKey = Object.keys(SKINS).find((k) => SKINS[k] === shipSkin) ?? 'xwing';
const look = { ...lookOf({ skin: skinKey, scale: U }), ...(frame?.accent ? { accent: frame.accent } : {}) };
const kitAt = (list, at) => paint(kit, list, look, { at });
const capFrom = (fight, id) => capOf(fight, id, { hand: hand === 'touch' ? 'touch' : 'keys' });
// the powers' row's actions in the hands' table, in their order: flight's three, the helm's five attacks and its target
const POWER_ACTIONS = { flight: ['power', 'ultimate', 'planetPower'], helm: ['broadside', 'ionBarrage', 'tractor', 'squadrons', 'orbitalStrike', 'ground'] };
const px = ([x, y]) => [x * W, y * H];
// the flanks, placed by the view's height: the middle ± 0.53 of it, 86% down (66% from the seat)
const flankAt = (p) => (p.flank ? [W / 2 + (p.flank === 'left' ? -1 : 1) * 0.53 * H, (p.down ?? 0.86) * H] : px(p.at));
const el = (cls, [x, y], html = '') => {
  const d = document.createElement('div');
  d.className = `part ${cls}`;
  d.style.left = `${x}px`;
  d.style.top = `${y}px`;
  d.innerHTML = html;
  hud.append(d);
  return d;
};
// a mark of radius r units: its keel, then its line
const mark = (r, body, cls = '') => `<svg class="mk ${cls}" viewBox="${-r} ${-r} ${2 * r} ${2 * r}" style="--s:${2 * r}"><g class="k">${body}</g><g class="i">${body}</g></svg>`;
const glyphAt = (id, size, cls = '', at = [0, 0]) => `<g class="${cls}" transform="translate(${at[0]} ${at[1]}) scale(${size / 24})">${glyph(id)}</g>`;
// an arc of radius r from a bearing a0 to a1 (degrees, 0 up, clockwise)
const pt = (r, a) => [r * Math.sin((a * Math.PI) / 180), -r * Math.cos((a * Math.PI) / 180)];
const arc = (r, a0, a1, cls = '') => {
  if (a1 - a0 >= 359.9) return `<circle r="${r}" class="${cls}" />`;
  const [x0, y0] = pt(r, a0);
  const [x1, y1] = pt(r, a1);
  return `<path class="${cls}" d="M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}" />`;
};
// a line across the screen (the lead's hairline, an edge's mark), in pixels, its keel under it
const hairline = (a, b, cls = '') => {
  lines.insertAdjacentHTML('beforeend', `<line class="k ${cls}" x1="${a[0]}" y1="${a[1] + U}" x2="${b[0]}" y2="${b[1] + U}" /><line class="i ${cls}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" />`);
};
const words = (cls, text) => `<span class="w ${cls}">${text}</span>`;
const cap = (k) => (k ? `<kbd class="cap">${k}</kbd>` : '');

// The sight (flight.css's, the reticle's own svg): four arcs of a ring of 13 open on the axes and a dot; "now" the ring
// whole and drawn in, four ticks in. A skin's cut adds one thing to it and changes nothing else.
const CUTS = {
  ring: '',
  quad: '<path d="M-9.2 -9.2l-2 -2M9.2 -9.2l2 -2M9.2 9.2l2 2M-9.2 9.2l-2 2" />',
  round: '<circle r="17" class="faint" />',
  notch: '<path d="M-3 17h6" />',
  wedge: '<path d="M-3.5 -19l3.5 3.5l3.5 -3.5" />',
};
const reticle = (p) => {
  const cut = CUTS[p.cut ?? shipSkin.cut] ?? '';
  const ring = p.hot ? '<circle r="9" class="acc" />' : '<circle r="13" pathLength="360" class="sight-ring" />';
  const now = p.hot ? '<path class="acc" d="M0-9v3M0 9v-3M-9 0h3M9 0h-3" />' : '<circle r="1" class="dot" />';
  const hit = p.hit ? '<path d="M10.6 10.6l3.5 3.5M-10.6 10.6l-3.5 3.5M10.6-10.6l3.5-3.5M-10.6-10.6l-3.5-3.5" />' : '';
  const kill = p.kill ? '<path d="M10.6 10.6l6.4 6.4M-10.6 10.6l-6.4 6.4M10.6-10.6l6.4-6.4M-10.6-10.6l-6.4-6.4M0-15v-9M0 15v9M-15 0h-9M15 0h9" />' : '';
  const heat = p.heat ? arc(10, -60, -60 + 120 * p.heat, p.heat > 0.8 ? 'amber' : '') : '';
  el('reticle', px(p.at), mark(28, ring + now + hit + kill + cut + heat));
};

// the pick's mark: flight.css's four corners, an arm a fifth of the side (5 to 14 units), never under 18 across
const lockHtml = (p, cls = '') => {
  const side = Math.max(18, (p.size ?? 40) + 8);
  const arm = Math.min(14, Math.max(5, side / 5));
  const tag = p.tag ? `<span class="tag">${words('name', p.tag.name)}${p.tag.figure ? words('fig', p.tag.figure) : ''}</span>` : '';
  const bear = p.bear ? `<span class="bear">${mark(p.bear * 3 + 2, Array.from({ length: p.bear }, (_, i) => `<path d="M${(i - (p.bear - 1) / 2) * 6} -2V2" />`).join(''))}</span>` : '';
  const h = side / 2;
  const w = p.line ? ` style="stroke-width:${p.line}"` : '';
  // the four corners in the sight's line (or, for a strike that cannot be blocked, the warning's diamond 24 units across)
  const body = cls.includes('diamond')
    ? `<path${w} d="M0 -12L12 0L0 12L-12 0Z" />`
    : `<path${w} d="M${-h} ${-h + arm}V${-h}H${-h + arm}M${h - arm} ${-h}H${h}V${-h + arm}M${h} ${h - arm}V${h}H${h - arm}M${-h + arm} ${h}H${-h}V${h - arm}" />`;
  return { side, html: `<div class="corners ${cls}" style="--side:${side}">${mark(h + 4, body)}${tag}${bear}</div>` };
};
const lock = (p) => {
  const { side, html } = lockHtml(p, `${p.side ?? 'foe'}${p.unblockable ? ' diamond' : ''}`);
  const d = el('lock', px(p.at), html);
  // (a battery's lead: the kit's ring, in ink while it closes and the accent once closed)
  if (p.closing != null) kitAt(leadRingOf({ side, closing: p.closing }), px(p.at));
  return d;
};

// the lead pip: two half rings of five units, apart by (1 − q) × 6; a hairline to the pick's mark when more than 24
// units lie between them (§4.1)
const lead = (p) => {
  const g = (1 - p.q) * 6;
  el('lead', px(p.at), mark(14, `<path d="M${-g} -5A5 5 0 0 0 ${-g} 5" /><path d="M${g} -5A5 5 0 0 1 ${g} 5" />`));
  const [ax, ay] = px(p.at);
  const [bx, by] = px(p.from);
  const d = Math.hypot(bx - ax, by - ay);
  if (d / U > 24) {
    const ux = (bx - ax) / d;
    const uy = (by - ay) / d;
    const side = Math.max(18, 48) * U;
    hairline([ax + ux * 8 * U, ay + uy * 8 * U], [bx - ux * side * 0.62, by - uy * side * 0.62], 'hair');
  }
};

// a hit: the arc toward it at 66 units (doubled on the hull), and the rest of the ring to the shields' share, faint;
// under 35% in the warning's colour, at nought in dashes (§4.2)
// a hit: the kit's ring (meter.js's hitRingOf), at the sight
const hitring = (p) => kitAt(hitRingOf({ bearing: p.bearing, share: p.share, hull: p.hull, since: 0 }), px(p.at));
// the plot: the kit's (plot.js's plotOf), from the frame's strokes' states read back into the rules' four systems
const HEALTH = { ok: 1, worn: 0.4, hurt: 0.1 };
const SYSTEM = { guns: 'guns', wingL: 'wings', wingR: 'wings', engines: 'engines', heart: 'shields' };
const plot = (p) => {
  const damage = {};
  const lost = [];
  for (const [k, st] of Object.entries(p.hull ?? {})) {
    if (st === 'lost') lost.push(k);
    else damage[SYSTEM[k]] = Math.min(damage[SYSTEM[k]] ?? 1, HEALTH[st] ?? 1);
  }
  const state = p.ghost ? 'calm' : frame.state;
  const hull = SKINS[frame.skin]?.hull?.replace('hull-', '') ?? look.hull;
  kitAt(plotOf({ hull, damage, lost, shields: p.share ?? 1, contacts: p.contacts ?? [], state, seat: p.radar === false }), flankAt(p));
  el('kitbox plot', flankAt(p)); // (an empty box where the kit painted it, for the four-times crop)
};
// the powers: a glyph each, a ring round it grown as it charges; ink when ready, the accent while on, dim cooling (§4.4)
// the powers: the kit's (powers.js's powersOf), each glyph in its ring along the row; caps in the page
const powers = (p) => {
  const [x0, y0] = flankAt(p);
  const acts = POWER_ACTIONS[frame.fight === 'capital' ? 'helm' : 'flight'];
  const row = powersOf(p.items.map((it, n) => ({ id: `${it.glyph}-${n}`, glyph: it.glyph, state: it.state, charge: it.charge, key: it.cap ? capFrom(frame.fight === 'capital' ? 'helm' : 'flight', acts[n]) : null })), { uses: Object.fromEntries(p.items.map((it, n) => [`${it.glyph}-${n}`, it.cap ? 0 : 3])), now: 0 });
  for (const o of row) {
    kitAt(o.strokes, [x0 + o.x * U, y0]);
    if (o.cap) el('powercap', [x0 + o.x * U, y0 + 22 * U], cap(o.cap));
  }
};
const caution = (p) => el(`caution ${p.colour}`, px(p.at), `${mark(9, glyphAt(p.shape === 'triangle' ? 'c-system' : 'c-missile', 16, p.colour))}${words('prompt', p.words)}`);
const voice = (p) => el('voice', [0, 0], `${words('who', p.who)}${words('line', p.words)}`);
const gunline = (p) => el('gunline', px(p.at), `${words('label', p.words)}${p.pips ? `<span class="pips">${'<i></i>'.repeat(p.pips)}</span>` : ''}`);
// the throttle: a short arc right of the ring, a notch at the best turn and the set mark; no number (§4.8)
// the throttle: the kit's (meter.js's throttleOf), right of the reticle's ring
const throttle = (p) => kitAt(throttleOf({ now: p.now, set: p.set, boost: p.boost }), px(p.at));
const tail = (p) => el('tail', px(p.at), mark(9, glyphAt('m-tail', 16, p.amber ? 'amber' : '')));
// at the edge, on its bearing: an open chevron (the pick's), or the warning's for what is coming at you (§4.6, §7.4)
const edge = (p) => {
  const [dx, dy] = pt(1, p.bearing);
  const k = Math.min((W / 2 - 48 * U) / Math.abs(dx || 1e-6), (H / 2 - 48 * U) / Math.abs(dy || 1e-6));
  const cls = p.what === 'tell' ? 'amber' : 'warn';
  const d = el('edge', [W / 2 + dx * k, H / 2 + dy * k], mark(12, `<path class="${cls}" d="M-6 3L0 -4L6 3" /><path class="${cls}" d="M-4 8L0 4L4 8" />`));
  d.style.rotate = `${p.bearing}deg`;
};
// the way out at rest: a pause mark 16 units tall in ink at 0.5, its hit area 44 px (ruled 17 December)
const esc = (p) => el('esc', px(p.at), mark(10, glyphAt('m-pause', 21, 'half')));
const nav = (p) => el('nav', px(p.at), `${mark(8, '<path d="M0 -6L6 0L0 6L-6 0Z" />', 'dim')}<span class="navtag">${words('name', p.words)}${words('fig', p.figure)}</span>`);
const killer = (p) => {
  const { html } = lockHtml({ size: 50 }, 'warnc');
  el('killer', px(p.at), `${html}${words('under', p.name)}`);
};
// (to fly again has no action in the hands' table yet, so its words stand alone)
const prompt = (p) => el('again', px(p.at), `${cap(p.cap ? capFrom('flight', 'again') : null)}${words('prompt', p.words)}`);
const caption = (p) => el('caption', px(p.at), `<span class="cap-row">${words('prompt', p.words)}${p.clock ? words('fig clock', p.clock) : ''}</span><span class="progress" style="--p:${p.progress}"><i></i></span>`);
const objective = (p) => el('objective', px(p.at), lockHtml({ size: p.size }, 'acc').html);
const part = (p) => el('subpart', px(p.at), lockHtml({ size: p.size }, '').html);
// the bay's three rings in the world, drawn here as the mouth's perspective: ink when its test passes, else the warning
const bay = (p) => {
  const rings = p.rings.map((r, i) => `<ellipse rx="${130 - i * 34}" ry="${(130 - i * 34) * 0.56}" class="${r.pass ? '' : 'warn'}" />`);
  el('bay', px(p.at), mark(134, rings.join('')));
};
// the helm: an arc at the foot's middle with the turn ordered and the turn she is making; a telegraph of five ticks
// the helm: the kit's arc on a chord of 160 units and its telegraph (meter.js's helmOf), the arc's centre below the foot
const helm = (p) => {
  const r = 80 / Math.sin((50 * Math.PI) / 180);
  const [x, y] = px(p.at);
  kitAt(helmOf({ ordered: (p.ordered * 2) / 50, making: (p.making * 2) / 50, telegraph: p.telegraph }), [x, y + r * 0.72 * U]);
};
const helmTeach = (p) => el('helm-teach caution', px(p.at), `${cap(p.cap ? capFrom('helm', 'wheelLeft') : null)}${words('prompt', p.words)}`);
// a battery's seat: the sight's family; heat the arc inside the ring, a bracket at the arc's edge, a bar if blocked
const battery = (p) => {
  const bracket = p.bracket ? `<path class="hair" d="${p.bracket === 'right' ? 'M24 -10h3v20h-3' : 'M-24 -10h-3v20h3'}" />` : '';
  const blocked = p.blocked ? '<path class="warn thick" d="M-16 0H16" />' : '';
  el('reticle battery', px(p.at), mark(30, `<circle r="13" pathLength="360" class="sight-ring" /><circle r="1" class="dot" />${arc(9.5, -60, -60 + 120 * p.heat, p.heat > 0.8 ? 'amber' : '')}${bracket}${blocked}`));
};
// a duel's opponent: the lock's corners at the chest (the sight's), its guard 3 units by 64 over its head and its
// health 1.5 under that, by the kit's meters (meter.js's meterOf), cased by its painter
const foe = (p) => {
  const [hx, hy] = px(p.head);
  if (p.kind === 'foe') el('foe', px(p.at), lockHtml({ size: 10, line: 2 }, p.unblockable ? 'warnc diamond' : '').html);
  const quiet = p.kind === 'foe-near' && (p.guard ?? 1) >= 1 && !p.tough;
  const list = [];
  if (!quiet) list.push(...meterOf({ share: p.guard ?? 1, length: 64, weight: 3, from: 'middle', broken: p.broken }));
  if (p.tough && !quiet) list.push(...meterOf({ share: p.guard ?? 1, length: 64, weight: 3, from: 'middle' }).filter((x) => x.tag === 'fill').map((x) => ({ ...x, run: x.run.map(([a, b]) => [a, b - 5]) })));
  if (p.health != null && p.health < 1) list.push(...meterOf({ share: p.health, length: 64, weight: 1.5 }).map((x) => ({ ...x, ...(x.run ? { run: x.run.map(([a, b]) => [a, b + 7]) } : {}) })));
  kitAt(list, [hx - 32 * U, hy]);
  if (list.length) el('kitbox guard kitbox-wide', [hx, hy]); // (where the kit painted the guard, for the crop)
  // (the duel's table has no finisher yet, so no cap shows: the kit draws only the cap the table gives)
  if (p.broken) el('finisher', px(p.at), `${mark(14, glyphAt('m-finisher', 24, 'acc'))}${cap(p.cap ? capFrom('duel', 'finisher') : null)}`);
};
// you, at the left flank: the kit's meters (health 4 by 120, the Force 3 ticked at a push, the guard or stamina 2
// while short) and the stance's glyph beside them, painted by the kit
const self = (p) => {
  const [x, y] = px(p.at);
  const list = [{ role: 'ink', w: 1.5, glyph: p.stance, at: [-82, 0], size: 22 }];
  const at = (rows, dy) => rows.map((r) => ({ ...r, ...(r.run ? { run: r.run.map(([a, b]) => [a - 60, b + dy]) } : {}), ...(r.runs ? { runs: r.runs.map((q) => q.map(([a, b]) => [a - 60, b + dy])) } : {}) }));
  list.push(...at(meterOf({ share: p.health, length: 120, weight: 4, role: p.health < 0.35 ? 'warn' : 'ink' }), -9));
  if (p.force < 1) list.push(...at(meterOf({ share: p.force, length: 120, weight: 3, ticks: 4, role: 'accent' }), 0));
  const short = p.guard < 1 ? p.guard : p.stamina;
  if (short != null && short < 1) list.push(...at(meterOf({ share: short, length: 120, weight: 2, role: short < 0.35 ? 'amber' : 'ink' }), 8));
  kitAt(list, [x, y]);
};
// a power's four states, at twice the size, by the kit's powersOf (ready with its cap, on, cooling, refused: nudged
// and its share in amber), each captioned; a refusal's why in the caution line (ruled 17 December)
const strip = (p) => {
  const STATE = { ready: ['ready', 1], on: ['on', 1], cool: ['cool', 0.4], refused: ['cool', 0.4] };
  const [x0, y0] = px(p.at);
  const big = { ...look, u: U * 2 };
  p.states.forEach((st, n) => {
    const [state, charge] = STATE[st];
    const [o] = powersOf([{ id: 'p', glyph: p.glyph, state, charge, key: p.cap ? capFrom('flight', 'power') : null, ...(st === 'refused' ? { refusedAt: 0 } : {}) }], { uses: { p: st === 'ready' ? 0 : 3 }, now: 0.05 });
    const x = x0 + (n - (p.states.length - 1) / 2) * 128 * U;
    paint(kit, o.strokes, big, { at: [x, y0] });
    if (o.cap) el('powercap', [x, y0 + 44 * U], cap(o.cap));
    el('sheetcap', [x, y0 + 72 * U], `<span class="sheet-cap">${{ ready: 'ready, first use', on: 'on', cool: 'cooling', refused: 'refused' }[st]}</span>`);
  });
  el('caution amber', [W / 2, H * 0.5 + 150 * U], `${mark(9, glyphAt('c-system', 16, 'amber'))}${words('prompt', p.why)}`);
};
// by touch (ruled 17 December): one thumb's arc about the lower right corner. SLOTS are each control's place from the
// corner, in the kit's pixels times the HUD's scale (up and left are negative), with its size: Fire (76) where the thumb
// rests, 150 out on the diagonal; Boost (64) inside it, 66 out; Target (52) 96 above Fire; the line in hand (52) 92
// left of Target; three powers (52) on the outer arc, 300 out at 110°, 145° and 170° from the right edge; the nose's
// rocker (52, two halves) at the right edge, 236 up. The stick's ring where the thumb lands; the plot above its reach.
const SLOTS = [
  [-106, -106, 76],
  [-47, -47, 64],
  [-106, -202, 52],
  [-198, -202, 52],
  [-103, -282, 52],
  [-246, -172, 52],
  [-295, -52, 52],
  [-30, -340, 52],
];
const touch = (p) => {
  el('stick', px(p.stick), '<i class="base"></i><i class="knob"></i>');
  const z = parseFloat(root.style.getPropertyValue('--hud-zoom')) || 1;
  p.buttons.forEach((b, i) => {
    const [dx, dy, size] = SLOTS[i];
    const inner = b === 'rocker' ? `${glyphAt('t-rock-up', 16, '', [0, -6])}${glyphAt('t-rock-down', 16, '', [0, 6])}<path class="faint" d="M-9 0H9" />` : glyphAt(b.startsWith('p-') ? b : `t-${b}`, 20);
    const d = el('tbtn', [W + dx * z, H + dy * z], mark(14, inner));
    d.style.setProperty('--d', size);
  });
};

// a battery's sight, close: each of its states drawn at four times with a caption, as the power's strip (§6.2)
const bstrip = (p) => {
  const one = (st) => {
    // (the lead's ring in ink while it closes: the kit's leadRingOf; the accent only once closed, the second amendment)
    const ring = st === 'reload' ? `${arc(13, 0, 250)}${arc(13, 250, 360, 'faint')}` : st === 'lead' ? '<circle r="13" pathLength="360" class="sight-ring" /><circle r="19" />' : '<circle r="13" pathLength="360" class="sight-ring" />';
    const heat = st === 'heat' ? arc(9.5, -60, 30, '') + arc(9.5, 30, 60, 'amber') : '';
    const bracket = st === 'bracket' ? '<path class="hair" d="M22 -10h3v20h-3" />' : '';
    const blocked = st === 'blocked' ? '<path class="warn" style="stroke-width:3" d="M-16 0H16" />' : '';
    const cap = { lay: 'the lay', lead: 'the lead’s ring closing', heat: 'heat', reload: 'reload', bracket: 'the arc’s edge', blocked: 'blocked' }[st];
    return `<span class="bstate">${mark(26, ring + '<circle r="1" class="dot" />' + heat + bracket + blocked)}<span class="sheet-cap">${cap}</span></span>`;
  };
  el('bstrip', px(p.at), p.states.map(one).join(''));
};

const DRAW = { strip, bstrip, reticle, lock, lead, hitring, plot, powers, caution, voice, gunline, throttle, tail, edge, esc, nav, killer, prompt, caption, objective, part, bay, helm, 'helm-teach': helmTeach, battery, foe, 'foe-near': foe, self, touch };

const draw = async () => {
  const svg = await (await fetch(new URL('./glyphs.svg', import.meta.url))).text();
  GLYPHS = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const plate = window.__plateData ?? q.get('plate'); // (the frames' script hands a plate in as data)
  const img = document.getElementById('plate');
  if (plate) {
    img.src = plate;
    await img.decode().catch(() => (root.dataset.noPlate = ''));
  } else root.dataset.noPlate = '';
  if (q.get('hud') !== 'off') for (const p of frame.parts) DRAW[p.kind]?.(p);
  const note = q.get('note');
  if (note) document.getElementById('note').textContent = note;
  // the casing: under every mark a dark stroke one unit wider than its line on each side, round-ended (ruled 17 December)
  for (const svg of document.querySelectorAll('svg.mk')) {
    const k = svg.querySelector(':scope > g.k');
    const i = svg.querySelector(':scope > g.i');
    if (!k || !i) continue;
    const ks = k.querySelectorAll('*');
    const is = i.querySelectorAll('*');
    is.forEach((e, n) => {
      if (!ks[n] || e.tagName === 'g') return;
      const w = parseFloat(getComputedStyle(e).strokeWidth) || 0;
      const filled = getComputedStyle(e).fill !== 'none';
      ks[n].style.strokeWidth = `${(filled && !w ? 0 : w) + 2}`;
    });
  }
  window.__frame = { id: frame.id, state: frame.state, census: census(frame), over: ['fight', 'critical'].includes(frame.state) ? overBudget(census(frame), hand) : [] }; // (the budget is a fight's: §3.3)
  document.body.dataset.ready = '';
};
draw();
