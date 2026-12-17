// The combat UI design's frames drawn over a plate (index.html): one frame of frames.mjs, by the address. Every mark is
// SVG in the sight's units, drawn twice, its keel first (the dark edge, a second stroke one unit down: no filter) and
// its line over it; every word is HTML in the house sans with the keel as a text-shadow of no blur. No filter, mask,
// backdrop-filter or zoom anywhere, so a builder can lift these rules into the real HUD.
import { SKINS, frameOf, census, overBudget } from './frames.mjs';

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
  if (p.closing != null) d.insertAdjacentHTML('beforeend', mark(side / 2 + 26, `<circle r="${side / 2 + 6 + 16 * (1 - p.closing)}" class="acc" />`));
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
const hitring = (p) => {
  const half = p.hull ? 50 : 25;
  const low = p.share < 0.35;
  const share = p.share <= 0 ? arc(66, 0, 360, 'dashes') : arc(66, p.bearing + half + 4, p.bearing + half + 4 + (360 - 2 * half - 8) * p.share, low ? 'warn' : 'faint');
  el('hitring', px(p.at), mark(70, `${share}${arc(66, p.bearing - half, p.bearing + half, 'warn thick')}`));
};

// the plot: a disc of 44 units, your hull at its middle in five strokes 26 across, the shields' share round it at 20,
// the radar round that (§4.3, its sizes as ruled 17 December); from the seat the hull and shields alone
// worn: half its length, in amber; out: crossed in red; lost: gone (ruled 17 December)
const HULL_CLASS = { ok: '', worn: 'amber halfway', hurt: 'warn', lost: 'gone' };
const plot = (p) => {
  const hull = SKINS[frame.skin]?.hull ?? shipSkin.hull;
  let strokes = glyph(hull);
  for (const [k, state] of Object.entries(p.hull ?? {})) strokes = strokes.replace(`class="s-${k}"`, `class="s-${k} ${HULL_CLASS[state] ?? ''}"${state === 'worn' ? ' pathLength="100"' : ''}`);
  const body = `<g transform="scale(${26 / 24})">${strokes}</g>`;
  const radar = p.radar === false ? '' : `<circle r="44" class="faint" /><path class="faint" d="M0 -44v4M0 44v-4M-44 0h4M44 0h-4" />`;
  const shields = p.ghost ? '' : arc(20, 0, 360 * p.share, p.share < 0.35 || p.warn ? 'warn' : '') + (p.share < 1 ? arc(20, 360 * p.share, 360, 'faint') : '');
  const dots = (p.contacts ?? []).map((c) => {
    const [x, y] = pt(27 + 14 * c.r, c.b);
    if (c.side === 'friend') return `<path class="friend" d="M${x - 2.5} ${y + 1}A2.5 2.5 0 0 1 ${x + 2.5} ${y + 1}" />`;
    return `<path d="M${x - 2.5} ${y}V${y - 2.5}H${x}M${x + 2.5} ${y}V${y + 2.5}H${x}" />`;
  });
  const d = el(`plot${p.ghost ? ' ghost' : ''}`, flankAt(p), mark(48, radar + (p.ghost ? '' : body + shields) + dots.join('')));
  // a stroke under 0.25 is crossed in red (the lamps' rule): a cross of 3 units over its middle, in each of its layers
  for (const s of d.querySelectorAll('g > g .warn[class^="s-"]')) {
    const b = s.getBBox();
    const [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2];
    s.insertAdjacentHTML('afterend', `<path class="warn" d="M${cx - 3} ${cy - 3}L${cx + 3} ${cy + 3}M${cx + 3} ${cy - 3}L${cx - 3} ${cy + 3}" />`);
  }
};

// the powers: a glyph each, a ring round it grown as it charges; ink when ready, the accent while on, dim cooling (§4.4)
const powers = (p) => {
  const items = p.items.map((i) => {
    const ring = i.state === 'cool' ? arc(15, 0, 360 * i.charge) + arc(15, 360 * i.charge, 360, 'faint') : `<circle r="15" class="${i.state === 'on' ? 'acc' : ''}" />`;
    return `<span class="power ${i.state}">${mark(17, ring + glyphAt(i.glyph, 20, i.state === 'on' ? 'acc' : ''))}${cap(i.cap)}</span>`;
  });
  el('powers', flankAt(p), items.join(''));
};

const caution = (p) => el(`caution ${p.colour}`, px(p.at), `${mark(9, glyphAt(p.shape === 'triangle' ? 'c-system' : 'c-missile', 16, p.colour))}${words('prompt', p.words)}`);
const voice = (p) => el('voice', [0, 0], `${words('who', p.who)}${words('line', p.words)}`);
const gunline = (p) => el('gunline', px(p.at), `${words('label', p.words)}${p.pips ? `<span class="pips">${'<i></i>'.repeat(p.pips)}</span>` : ''}`);
// the throttle: a short arc right of the ring, a notch at the best turn and the set mark; no number (§4.8)
const throttle = (p) => {
  const a = (t) => 50 + 80 * (1 - t);
  const tick = (t, r0, r1, cls = '') => { const [x0, y0] = pt(r0, a(t)); const [x1, y1] = pt(r1, a(t)); return `<path class="${cls}" d="M${x0} ${y0}L${x1} ${y1}" />`; };
  el('throttle', px(p.at), mark(40, `${arc(32, 50, 130, 'faint')}${arc(32, a(p.now), 130, p.boost ? 'acc' : '')}${tick(0.45, 29, 32)}${tick(p.set, 32, 37, 'acc')}`));
};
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
const prompt = (p) => el('again', px(p.at), `${cap(p.cap)}${words('prompt', p.words)}`);
const caption = (p) => el('caption', px(p.at), `<span class="cap-row">${words('prompt', p.words)}${p.clock ? words('fig clock', p.clock) : ''}</span><span class="progress" style="--p:${p.progress}"><i></i></span>`);
const objective = (p) => el('objective', px(p.at), lockHtml({ size: p.size }, 'acc').html);
const part = (p) => el('subpart', px(p.at), lockHtml({ size: p.size }, '').html);
// the bay's three rings in the world, drawn here as the mouth's perspective: ink when its test passes, else the warning
const bay = (p) => {
  const rings = p.rings.map((r, i) => `<ellipse rx="${130 - i * 34}" ry="${(130 - i * 34) * 0.56}" class="${r.pass ? '' : 'warn'}" />`);
  el('bay', px(p.at), mark(134, rings.join('')));
};
// the helm: an arc at the foot's middle with the turn ordered and the turn she is making; a telegraph of five ticks
const helm = (p) => {
  const tick = (a, r0, r1, cls) => { const [x0, y0] = pt(r0, a); const [x1, y1] = pt(r1, a); return `<path class="${cls}" d="M${x0} ${y0}L${x1} ${y1}" />`; };
  const tel = [0, 1, 2, 3, 4].map((i) => `<path class="${i === p.telegraph ? 'acc' : 'faint'}" d="M${-24 + i * 12} ${i === p.telegraph ? 6 : 8}V14" />`).join('');
  // (a chord of 160 units, as ruled: the arc's radius 80 / sin 50°)
  const r = 80 / Math.sin((50 * Math.PI) / 180);
  el('helm', px(p.at), mark(r * 0.75, `<g transform="translate(0 ${r * 0.72})">${arc(r, -50, 50, 'faint')}${tick(0, r - 5, r + 5, 'faint')}${tick(p.ordered * 2, r - 7, r + 9, 'acc')}${tick(p.making * 2, r - 4, r + 5, '')}</g>${tel}`));
};
const helmTeach = (p) => el('helm-teach caution', px(p.at), `${cap(p.cap)}${words('prompt', p.words)}`);
// a battery's seat: the sight's family; heat the arc inside the ring, a bracket at the arc's edge, a bar if blocked
const battery = (p) => {
  const bracket = p.bracket ? `<path class="hair" d="${p.bracket === 'right' ? 'M24 -10h3v20h-3' : 'M-24 -10h-3v20h3'}" />` : '';
  const blocked = p.blocked ? '<path class="warn thick" d="M-16 0H16" />' : '';
  el('reticle battery', px(p.at), mark(30, `<circle r="13" pathLength="360" class="sight-ring" /><circle r="1" class="dot" />${arc(9.5, -60, -60 + 120 * p.heat, p.heat > 0.8 ? 'amber' : '')}${bracket}${blocked}`));
};
// a duel's opponent (ruled 17 December): the lock's corners at the chest, 2 units thick (the warning's diamond 24
// across for a strike that cannot be blocked); over its head the guard 3 units thick and 64 wide, shortening toward its
// middle; its health under that 1.5 units; each on a track of ink at 0.25, and every mark cased (§7.1)
const foe = (p) => {
  const [hx, hy] = px(p.head);
  if (p.kind === 'foe') el('foe', px(p.at), lockHtml({ size: 10, line: 2 }, p.unblockable ? 'warnc diamond' : '').html);
  const g = 64 * (p.guard ?? 1);
  let guard;
  if (p.broken) guard = '<path d="M-32 0h11M21 0h11" class="warn" style="stroke-width:3" />';
  else if (p.kind === 'foe-near' && (p.guard ?? 1) >= 1 && !p.tough) guard = '';
  else guard = `<path class="track" style="stroke-width:3" d="M-32 0H32" /><path style="stroke-width:3" d="M${-g / 2} 0H${g / 2}" />${p.tough ? `<path style="stroke-width:3" d="M${-g / 2} -5H${g / 2}" />` : ''}`;
  const health = p.health != null && p.health < 1 ? `<path class="track" style="stroke-width:1.5" d="M-32 7H32" /><path style="stroke-width:1.5" d="M-32 7H${-32 + 64 * p.health}" />` : '';
  if (guard || health) el(`guard${p.kind === 'foe-near' ? ' near' : ''}`, [hx, hy], mark(36, guard + health));
  if (p.broken) el('finisher', px(p.at), `${mark(14, glyphAt('m-finisher', 24, 'acc'))}${cap(p.cap)}`);
};
// you, at the left flank: a meter is heavier than a mark (ruled 17 December). Health 4 units thick and 120 long, the
// Force 3 and ticked at a push's cost, the guard and stamina 2, each on a track of ink at 0.25; the stance's mark beside
const self = (p) => {
  const line = (y, v, w, cls = '', ticks = 0) => `<path class="track" style="stroke-width:${w}" d="M0 ${y}H120" /><path class="${cls}" style="stroke-width:${w}" d="M0 ${y}H${120 * v}" />${ticks ? Array.from({ length: ticks - 1 }, (_, i) => `<path class="tick" d="M${(120 * (i + 1)) / ticks} ${y - 3}V${y + 3}" />`).join('') : ''}`;
  const rows = [line(-9, p.health, 4, p.health < 0.35 ? 'warn' : '')];
  if (p.force < 1) rows.push(line(0, p.force, 3, 'acc', 4));
  const short = p.guard < 1 ? p.guard : p.stamina;
  if (short != null && short < 1) rows.push(line(8, short, 2, short < 0.35 ? 'amber' : ''));
  el('self', px(p.at), `${mark(14, glyphAt(p.stance, 22))}<svg class="mk lines3" viewBox="-3 -14 126 28" style="--w:126;--h:28"><g class="k">${rows.join('')}</g><g class="i">${rows.join('')}</g></svg>`);
};
// a power's four states, drawn twice the size with a caption under each (a sheet, not the HUD): ready, on, cooling,
// refused (nudged once, the ring dashed, its why in the caution line's colour); its key cap as it shows on a first use
const strip = (p) => {
  const STATE = { ready: [1, ''], on: [1, 'acc'], cool: [0.4, ''], refused: [0.4, ''] };
  const items = p.states.map((st) => {
    const [charge, cls] = STATE[st];
    const ring = st === 'cool' || st === 'refused' ? arc(15, 0, 360 * charge, st === 'refused' ? 'amber' : '') + arc(15, 360 * charge, 360, 'faint') : `<circle r="15" class="${cls}" />`;
    const nudge = st === 'refused' ? ' style="translate:calc(var(--u) * 3) 0"' : '';
    const why = '';
    return `<span class="power ${st === 'refused' ? 'cool' : st}"${nudge}>${mark(17, ring + glyphAt(p.glyph, 20, cls))}${st === 'ready' ? cap(p.cap) : ''}${why}<span class="sheet-cap">${{ ready: 'ready, first use', on: 'on', cool: 'cooling', refused: 'refused' }[st]}</span></span>`;
  });
  el('powers strip', px(p.at), items.join(''));
  // a refusal's why goes in the caution line, where the eye is (ruled 17 December)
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
    const ring = st === 'reload' ? `${arc(13, 0, 250)}${arc(13, 250, 360, 'faint')}` : st === 'lead' ? '<circle r="13" pathLength="360" class="sight-ring" /><circle r="19" class="acc" />' : '<circle r="13" pathLength="360" class="sight-ring" />';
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
