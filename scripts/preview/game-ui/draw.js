// The game UI design's frames drawn over a plate (index.html): one frame of frames.mjs, by the address. Words are HTML
// in the skin's text face with the nav map's two-layer shadow; marks and caps are SVG with their casing under them.
// Every length is a multiple of the HUD's unit (menu.css's --gm-u). No filter, mask, backdrop-filter, mix-blend-mode,
// clip-path or zoom on the page: the cover's held picture is defocused as the scene would draw it, in its own pass
// (here the frames' script hands it in already out of focus).
import { LINE_WORD, SECTIONS, STAR, STRIPS, capFor, census, coverOver, frameOf, overBudget, shown } from './frames.mjs';

const q = new URLSearchParams(location.search);
const [W, H] = (q.get('size') ?? '1920x1080').split('x').map(Number);
const hand = q.get('hand') ?? 'keys';
const touch = hand === 'touch';
const frame = frameOf(q.get('frame') ?? 'calm-rest', { hand, skin: q.get('skin') });
const root = document.documentElement;
const stage = document.getElementById('stage');
const hud = document.getElementById('hud');
const plateSrc = window.__plateData ?? q.get('plate'); // (the frames' script hands a plate in as data)
const heldSrc = window.__heldData ?? null; // (the same frame, held and out of focus: A7)
const shipSrc = window.__shipData ?? null; // (her, cut out of the hangar's own view: A8)

// the HUD's scale, as flight.css's --hud-zoom steps it, times a frame's own (the 1.25 question)
const zoom = (W >= 3600 && H >= 1800 ? 2 : W >= 3000 && H >= 1500 ? 5 / 3 : W >= 2400 && H >= 1200 ? 4 / 3 : 1) * (frame.scale ?? 1);
const U = zoom;
root.style.setProperty('--hud-zoom', String(zoom));
root.style.setProperty('--gm-accent', frame.look.accent);
root.style.setProperty('--gm-face', frame.look.face);
root.style.setProperty('--gm-title-face', frame.look.title);
root.dataset.edge = frame.look.edge;
root.dataset.hand = hand;
if (q.get('hits')) root.dataset.hits = '';
stage.style.width = `${W}px`;
stage.style.height = `${H}px`;

const h = (html) => {
  hud.insertAdjacentHTML('beforeend', html);
  return hud.lastElementChild;
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const word = (text, { size = null, role = null, cls = '' } = {}) => `<span class="gm-word ${cls}"${size ? ` data-size="${size}"` : ''}${role ? ` data-role="${role}"` : ''}>${esc(text)}</span>`;

// ── a key cap: one SVG of the skin's cut, its legend over it (A14: no clip-path) ──
// square, the house's 3 u; round; wedge (two opposite corners cut); chamfer (four corners cut). An outline cap is a
// refused act's (A3): no fill, its line at the ink.
const capShape = (w, hh, cut) => {
  const c = cut === 'chamfer' ? 5 : 6;
  if (cut === 'round') return `<rect x="0.5" y="0.5" width="${w - 1}" height="${hh - 1}" rx="${hh / 2 - 0.5}" />`;
  if (cut === 'chamfer') return `<path d="M${c} 0.5H${w - 0.5}V${hh - c}L${w - c} ${hh - 0.5}H0.5V${c}Z" />`;
  if (cut === 'wedge') return `<path d="M0.5 0.5H${w - c}L${w - 0.5} ${c}V${hh - 0.5}H${c}L0.5 ${hh - c}Z" />`;
  return `<rect x="0.5" y="0.5" width="${w - 1}" height="${hh - 1}" rx="3" />`;
};
const capBox = (inner, chars, { outline = false } = {}) => {
  const w = Math.max(20, 10 + chars * 7);
  return `<kbd class="gm-cap"${outline ? ' data-outline' : ''} style="width:${w * U}px"><svg class="gm-capshape" viewBox="0 0 ${w} 20">${capShape(w, 20, frame.look.cap)}</svg><span>${inner}</span></kbd>`;
};
// a diamond of four places, the one in use filled (the third family's cap: no letter)
const diamond = (spot) => {
  const P = { n: [6, 1.5], e: [10.5, 6], s: [6, 10.5], w: [1.5, 6] };
  return `<svg class="gm-dia" viewBox="0 0 12 12">${Object.entries(P).map(([k, [x, y]]) => `<circle class="gm-dot" cx="${x}" cy="${y}" r="1.8"${k === spot ? ' data-on' : ''} />`).join('')}</svg>`;
};
const capHtml = (legend, o = {}) => {
  if (!legend) return '';
  if (legend.startsWith('◆')) return capBox(diamond(legend.slice(1)), 1, o);
  return capBox(esc(legend), [...legend].length, o);
};
// a verb's cap for the hand in use; a key named in the table stands for itself with keys and its pad pair otherwise
const PAIR = { J: 'confirm', E: 'confirm', Enter: 'confirm', R: 'other', Esc: 'back', Q: 'last', T: 'next', Space: 'confirm', M: 'other', H: 'more' };
const capOf = (key, o = {}) => (touch ? '' : hand === 'keys' ? capHtml(key, o) : capHtml(capFor(PAIR[key] ?? 'confirm', hand), o));
// the ring about a cap: the hold's or the drive's charge, closing clockwise from the top
const ringed = (inner, share) => {
  const r = 14;
  const c = 2 * Math.PI * r;
  return `<span class="gm-ring">${inner}<svg viewBox="-16 -16 32 32"><circle class="gm-case" r="${r}" /><circle class="gm-track" r="${r}" /><circle class="gm-fill" r="${r}" stroke-dasharray="${(c * share).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90)" /></svg></span>`;
};
const chev = '<svg class="gm-chev" viewBox="0 0 8 12"><path d="M2 1l5 5-5 5" /></svg>';
const chevL = '<svg class="gm-chev" viewBox="0 0 8 12"><path d="M6 1L1 6l5 5" /></svg>';
const mark = (body, size, cls = '') => `<svg class="gm-mark ${cls}" viewBox="${-size / 2} ${-size / 2} ${size} ${size}" style="width:${size * U}px;height:${size * U}px"><g class="gm-k">${body}</g><g class="gm-l">${body}</g></svg>`;
const at = ([x, y], cls, html, style = '') => h(`<div class="${cls}" style="position:absolute;left:${x * W}px;top:${y * H}px;${style}">${html}</div>`);
// a slider's meter, in the fight's weights: a track of ink at a quarter, the value's stroke, a tick where it stands
const meter = (v, w = 160) => `<svg class="gm-meter" viewBox="0 -7 ${w} 14" style="width:${w * U}px;height:${14 * U}px"><path class="gm-track" d="M0 0H${w}" /><path class="gm-value" d="M0 0H${(v * w).toFixed(1)}" /><path class="gm-tick" d="M${(v * w).toFixed(1)} -6V6" /></svg>`;

// ── the calm screen ──
// the sight (the combat lane's part, drawn as its frames draw it): four arcs of a ring of 13, open on the axes, and a dot
const sight = () => at([0.5, 0.5], 'gm-sight', mark('<circle r="13" pathLength="360" stroke-dasharray="62 28" stroke-dashoffset="-14" /><circle r="1" class="gm-fill-ink" />', 60), 'translate:-50% -50%');
const nose = (p) => at(p.at, 'gm-nose', `${mark('<path d="M0 -6L6 0L0 6L-6 0Z" />', 16)}<span style="position:absolute;left:50%;bottom:${18 * U}px;translate:-50% 0;display:flex;gap:0.45em">${word(p.words, { role: 'name' })}${word(p.figure)}</span>`, 'translate:-50% -50%');
// the plot's ghost: the radar's ring alone, faint (the combat lane's); by touch above the stick's reach (A6)
const ghost = () => at(touch ? [0.16, 0.5] : [0.5 - (0.53 * H) / W, 0.86], 'gm-ghost', mark('<circle r="44" class="gm-faint" /><path class="gm-faint" d="M0 -44v4M0 44v-4M-44 0h4M44 0h-4" />', 100), 'translate:-50% -50%;opacity:0.6');
const STARPATH = 'M0 -5.5L1.6 -1.7L5.5 -1.7L2.4 0.8L3.5 4.7L0 2.4L-3.5 4.7L-2.4 0.8L-5.5 -1.7L-1.6 -1.7Z';
const lawHtml = (p) => `<span class="gm-law">${Array.from({ length: p.of }, (_, i) => mark(`<path d="${STARPATH}" class="${i < p.stars ? 'gm-warn-fill' : 'gm-faint'}" />`, 12)).join('')}</span>`;
// the way out: the fight's pause mark, its cap beside it while it is taught; the site's switch, one word with the
// tab's hairline under it (A4); the law's stars left of the switch, on the way out's line (A1)
const out = (p, sw, law) =>
  h(`<div class="gm-out">${law ? lawHtml(law) : ''}${sw ? `<span class="gm-hit gm-hitbox">${word(sw.words, { cls: 'gm-switchword' })}</span>` : ''}<span class="gm-pause">${p.taught && !touch ? capOf(p.cap) : ''}<span class="gm-hit gm-hitbox">${mark('<path d="M-3 -6v12M3 -6v12" />', 20)}</span></span></div>`);
const touchBtn = (verb, thing, d, x, y, ring = null) =>
  at([x, y], 'gm-tbtn gm-hitbox', `${mark(`<circle r="${d / 2 - 2}" class="gm-faint" />${ring != null ? `<circle r="${d / 2 - 2}" pathLength="100" stroke-dasharray="${ring * 100} 100" transform="rotate(-90)" style="stroke:var(--gm-accent)" />` : ''}`, d)}<span style="position:absolute;left:50%;top:50%;translate:-50% -50%;display:grid;justify-items:center;text-align:center">${word(verb, { size: 'prompt', role: 'name' })}${thing ? word(thing) : ''}</span>`, `width:${d * U}px;height:${d * U}px;translate:-50% -50%;border-radius:50%`);
const prompt = (p) => {
  const refused = Boolean(p.why);
  const cap0 = capOf(p.cap, { outline: refused });
  // a refused act (A3): its cap an outline, the verb and the why at the ink, nothing fainter
  const first = `<span class="gm-act"${refused ? ' data-refused' : ''}>${p.ring != null && cap0 ? ringed(cap0, p.ring) : cap0}${word(p.verb, { size: 'prompt', role: refused ? null : 'name' })}${word(`· ${p.thing}`, { size: 'prompt' })}${refused ? word(`· ${p.why}`, { size: 'prompt' }) : ''}</span>`;
  const second = p.second ? `<span class="gm-act" data-second>${capOf(p.second.cap)}${word(p.second.verb)}</span>` : '';
  if (!touch) return h(`<div class="gm-prompt" data-on>${first}${second}</div>`);
  // by touch the prompt is its own button, 76 u, at the right thumb (§7.5); a second act a smaller one beside it
  const bx = 1 - (110 * U) / W;
  const by = 1 - (150 * U) / H;
  const b = touchBtn(p.verb, p.thing, 76, bx, by, p.ring ?? null);
  b.classList.add('gm-prompt');
  if (p.second) touchBtn(p.second.verb, null, 56, bx - (96 * U) / W, by + (30 * U) / H);
};
const news = (p) => h(`<div class="gm-news">${word(p.words, { size: 'prompt', role: p.news === 'arrived' ? 'name' : null })}${p.second ? word(p.second) : ''}</div>`);
const voice = (p) => h(`<div class="gm-voice">${p.face ? '<i class="gm-face"></i>' : ''}<div class="gm-lines">${word(p.who, { role: 'accent' })}${word(p.words, { size: 'prompt' })}</div></div>`);
// by touch in calm: the stick at the left (the fight's arc with only what calm can use)
const stick = () => at([0.16, 0.74], 'gm-stick', mark('<circle r="56" class="gm-faint" /><circle r="22" />', 120), 'translate:-50% -50%');

// ── on foot (§9.2, §10) ──
// a prompt's mark in the world: the pick's corners at the thing's size, in the ink (§9.2)
const thingMark = (p) => {
  const [x0, y0, x1, y1] = p.box;
  const w = (x1 - x0) * W;
  const hh = (y1 - y0) * H;
  const a = 14 * U;
  h(`<svg class="gm-mark gm-corners" style="position:absolute;left:${x0 * W}px;top:${y0 * H}px;width:${w}px;height:${hh}px" viewBox="0 0 ${w} ${hh}">${['gm-k', 'gm-l'].map((k) => `<path class="${k}" d="M0 ${a}V0H${a}M${w - a} 0H${w}V${a}M${w} ${hh - a}V${hh}H${w - a}M${a} ${hh}H0V${hh - a}" />`).join('')}</svg>`);
};
// a talk (§10.2): who speaks in the accent and the line under it at the foot above the prompt's place, a caption with
// the shadow and no box; what you may answer up to four rows above it, each with its number's cap
const talk = (p) =>
  h(`<div class="gm-talk"><div class="gm-answers">${p.answers.map((a, i) => `<span class="gm-answer gm-hitbox"${i === p.focus ? ' data-focus' : ''}>${touch ? '' : hand === 'keys' ? capHtml(String(i + 1)) : i === p.focus ? capHtml(capFor('confirm', hand)) : ''}${word(a, { size: 'prompt', role: i === p.focus ? 'name' : null })}</span>`).join('')}</div><div class="gm-said">${word(p.who, { role: 'accent' })}${word(p.words, { size: 'prompt' })}</div></div>`);
// the gestures' wheel (§10.3): a ring of up to eight about the middle, each a glyph and a word; one leaned to
const wheel = (p) => {
  const R = 150;
  const n = p.items.length;
  const items = p.items
    .map((g, i) => {
      const a = (i / n) * 2 * Math.PI;
      const on = i === p.lean;
      return `<span class="gm-gesture gm-hitbox"${on ? ' data-on' : ''} style="left:${Math.sin(a) * R * U}px;top:${-Math.cos(a) * R * U}px">${mark(`<circle r="9" class="${on ? 'gm-acc' : ''}" />${on ? '<circle r="3" class="gm-fill-ink" />' : ''}`, 24)}${word(g, { role: on ? 'name' : null })}</span>`;
    })
    .join('');
  const lean = (p.lean / n) * 2 * Math.PI;
  const r = R - 40;
  at([0.5, 0.5], 'gm-wheel', `${mark(`<circle r="${r}" class="gm-faint" /><path d="M0 0L${(Math.sin(lean) * r).toFixed(1)} ${(-Math.cos(lean) * r).toFixed(1)}" class="gm-acc" /><circle r="4" />`, 2 * R)}${items}`);
  if (touch) touchBtn('Wheel', null, 56, 1 - (110 * U) / W, 1 - (150 * U) / H);
};
// teaching (§9.3): one at a time, the prompt's shape and place, its step told as a figure beside it
const teach = (p) => {
  const caps = touch ? '' : (p.caps ?? []).map((c) => capOf(c)).join('');
  h(`<div class="gm-prompt" data-on><span class="gm-act">${caps}${word(p.verb, { size: 'prompt', role: 'name' })}${p.thing ? word(`· ${p.thing}`, { size: 'prompt' }) : ''}</span><span class="gm-act" data-second>${word(`${p.step} of ${p.of}`)}</span></div>`);
};

const drawPlay = () => {
  const parts = frame.parts;
  const sw = parts.find((p) => p.kind === 'switch');
  const law = parts.find((p) => p.kind === 'law');
  for (const p of parts) {
    if (p.kind === 'sight') sight();
    if (p.kind === 'nose') nose(p);
    if (p.kind === 'ghost') ghost();
    if (p.kind === 'out') out(p, sw, law);
    if (p.kind === 'prompt') prompt(p);
    if (p.kind === 'news') news(p);
    if (p.kind === 'voice') voice(p);
    if (p.kind === 'mark') thingMark(p);
    if (p.kind === 'talk') talk(p);
    if (p.kind === 'wheel') wheel(p);
    if (p.kind === 'teach') teach(p);
  }
  if (touch && parts.some((p) => p.kind === 'sight')) stick();
};

// ── the edge (§3.8): the one rule a character draws, as the top rule and as the bar of the row in focus (A14) ──
const edge = (kind, w = 1120) => {
  const y = 6;
  const lines = {
    plain: `<path class="gm-l" d="M0 ${y}H${w}" />`,
    ticked: `<path class="gm-l" d="M0 ${y}H${w}" />${Array.from({ length: Math.floor(w / 24) + 1 }, (_, i) => `<path class="gm-l" d="M${i * 24} ${y}v${i % 4 === 0 ? -5 : -3}" />`).join('')}<path class="gm-acc" d="M0.5 ${y}v-6" />`,
    notched: `<path class="gm-l" d="M0 ${y}H${w / 3 - 8}L${w / 3} ${y + 6}L${w / 3 + 8} ${y}H${w}" />`,
    stencilled: Array.from({ length: Math.ceil(w / 96) }, (_, i) => `<path class="gm-heavy" d="M${i * 96 + 3} ${y}H${Math.min(w, i * 96 + 93)}" />`).join(''),
    doubled: `<path class="gm-l2" d="M0 ${y - 1.5}H${w}" /><path class="gm-l" d="M0 ${y + 1.5}H${w}" />`,
  };
  return `<svg class="gm-edge" viewBox="0 0 ${w} 12" preserveAspectRatio="xMinYMid slice">${lines[kind] ?? lines.plain}</svg>`;
};
// the focus bar in the edge's shape: ticked a tick off it, notched a V cut into it, doubled two bars, stencilled one
// bridge; plain the house's bar
const BAR = {
  plain: () => '<path d="M1.5 0V44" />',
  ticked: () => '<path d="M1.5 0V44M1.5 22H6" />',
  notched: () => '<path d="M1.5 0V17M1.5 27V44" /><path d="M0.5 17L4 22L0.5 27" class="gm-bar-thin" />',
  doubled: () => '<path d="M1 0V44M5 0V44" class="gm-bar-thin" />',
  stencilled: () => '<path d="M1.5 0V20M1.5 24V44" />',
};
const bar = () => `<svg class="gm-bar" viewBox="0 0 8 44" preserveAspectRatio="none">${(BAR[frame.look.edge] ?? BAR.plain)()}</svg>`;

// ── a cover's parts ──
const row = ({ name, note = null, end = '', focus = false, refused = false, done = false, opens = false, hit = true }) =>
  `<div class="gm-row${hit ? ' gm-hitbox' : ''}"${focus ? ' data-focus' : ''}${refused ? ' data-refused' : ''}${done ? ' data-done' : ''}>${focus ? bar() : ''}<span class="gm-name">${esc(name)}</span>${note ? `<span class="gm-note">${esc(note)}</span>` : ''}<span class="gm-end">${end}${opens ? chev : ''}</span></div>`;
// the legend (§4.4): Back first, at most four acts; its last word only while the world goes on (A12); none by touch (A16)
const legendHtml = (acts, held) => {
  if (touch) return '<div></div>';
  const KEY = { back: 'Esc', confirm: 'Enter', other: 'R' };
  return `<div class="gm-legend">${acts.map((a) => `<span class="gm-act gm-hitbox">${hand === 'keys' ? capHtml(KEY[a.verb]) : capHtml(capFor(a.verb, hand))}<span>${esc(a.words)}</span></span>`).join('')}${held ? `<span class="gm-held">${esc(held)}</span>` : ''}</div>`;
};
// the tabs: by touch upright they scroll sideways, the open one kept in view, the rule fading at the edge with more (A16)
const tabsHtml = (tabs, open) => {
  const ends = touch ? ['', ''] : [capOf('Q'), capOf('T')];
  const upright = touch && W < H;
  const shift = upright ? Math.max(0, tabs.indexOf(open) - 2) * 92 * U : 0;
  return `<div class="gm-tabbar"${upright ? ' data-scroll' : ''}><div class="gm-tabs"${shift ? ` style="translate:${-shift}px 0"` : ''}>${ends[0]}${tabs.map((t) => `<span class="gm-tab gm-hitbox" aria-selected="${t === open}">${esc(t)}</span>`).join('')}${ends[1]}</div>${edge(frame.look.edge)}${upright ? '<i class="gm-fade"></i>' : ''}</div>`;
};
// the head: a title and a note; by touch Back stands left of the title on every level, and on the first shuts the menu
const headHtml = (title, note) => `<div class="gm-head">${touch ? `<span class="gm-titlerow"><span class="gm-back gm-hitbox">${chevL}</span><span class="gm-title">${esc(title)}</span></span>` : `<span class="gm-title">${esc(title)}</span>`}${note ? `<span class="gm-note">${esc(note)}</span>` : ''}</div>`;

// her picture (A8): the hangar's own view of her, cut out, no ground and no rectangle, filling the cover's left
const shipPicture = () => (shipSrc ? `<img class="gm-ship" alt="" src="${shipSrc}" />` : '<div></div>');

const shipRows = (look) => {
  const guns = look.guns ?? [];
  return [
    { name: 'Crew', note: 'You, flying alone' },
    { name: 'Arms', note: guns.join(', ').replace(/, (\S)/g, (m, c) => `, ${c.toLowerCase()}`) },
    { name: 'Systems', note: 'Hull, shields, engines and the drive' },
    { name: 'Powers', note: 'Your crew’s power, and the big one' },
    { name: 'Skills', note: 'What your kills have taught' },
    { name: 'Paint', note: 'Stock paint' },
    { name: 'Shipyard', note: 'Every ship you can fly' },
  ];
};

const BODIES = {
  ship: (b) => `<div class="gm-split" data-ship>${shipPicture()}<div class="gm-list">${shipRows(frame.look).map((r, i) => row({ ...r, focus: i === b.focus, opens: true })).join('')}</div></div>`,
  // a page of the Ship tab: Arms, a list; the row in focus explained under it (ShipTab.jsx's own words)
  arms: (b) => {
    const guns = frame.look.guns;
    const list = guns.map((g, i) => row({ name: g, note: LINE_WORD[i], end: capOf(String(i + 1)), focus: i === b.focus })).join('');
    const f = b.focus;
    return `<div class="gm-split" data-ship>${shipPicture()}<div class="gm-list"><div class="gm-section">Arms</div>${list}<div class="gm-explain"><span class="gm-row-word" style="color:var(--gm-full)">${esc(guns[f])}</span><span class="gm-note" style="color:var(--gm-ink)">${esc(`${LINE_WORD[f]}: key ${f + 1}, or R along the three.`)}</span></div></div></div>`;
  },
  settings: (b) => {
    const rail = `<div class="gm-list">${SECTIONS.map((s) => row({ name: s, focus: b.level === 'rail' ? s === b.section : false, opens: touch, end: !touch && s === b.section ? '<i class="gm-here"></i>' : '' })).join('')}</div>`;
    const quality = b.pinned
      ? { name: 'Quality', note: 'The address (?quality=low) pins Low for this visit; take it out of the address to choose here.', end: '<span>Low</span>', refused: true }
      : { name: 'Quality', end: `<span class="gm-step">${chevL}<span>Auto · High</span>${chev}</span>` };
    const rows = [
      quality,
      { name: '3D', end: '<span class="gm-choice"><span data-on>Auto</span><span>On</span><span>Off</span></span>' },
      { name: 'Bloom', end: '<span class="gm-switch" data-on><i></i>On</span>' },
      { name: 'Render resolution', end: `<span class="gm-slider">${meter(0.333)}1×</span>`, note: 'Sharper costs frames: 1× draws a pixel for each of the screen’s.' },
      { name: 'Put this section back', end: b.hold != null ? ringed(capOf('Enter') || '', 0.5) : '', note: 'Hold. Every row of Graphics as it came.' },
    ].map((r) => ({ ...r, focus: r.name === b.focus, note: r.name === b.focus || r.refused ? r.note : null }));
    const rowsHtml = `<div class="gm-list">${touch && W < H ? '' : `<div class="gm-section">${esc(b.section)}</div>`}${rows.map(row).join('')}</div>`;
    if (touch && W < H) return b.level === 'rail' ? rail : rowsHtml; // (upright: two levels, one at a time: §4.9)
    return `<div class="gm-split">${rail}${rowsHtml}</div>`;
  },
  // the hold and the orders: the market's goods (src/components/universe/market), its places; the figures are the
  // page's, said on the frame
  cargo: (b) =>
    `<div style="display:grid;gap:${32 * U}px;align-content:start"><div class="gm-figures"><div><b>1,240</b><span class="gm-note">credits</span></div><div><b>5 of 12</b><span class="gm-note">the hold</span></div><div><b>4</b><span class="gm-note">level</span></div></div><div class="gm-two"><div class="gm-list"><div class="gm-section">The hold</div>${[
      ['Iron ore', '2'],
      ['Salvage', '3'],
    ]
      .map(([n, c], i) => row({ name: n, end: `<span>${c}</span>`, focus: i === b.focus }))
      .join('')}</div><div class="gm-list"><div class="gm-section">Orders</div>${[
      ['Iron ore to Kessel', '240 credits'],
      ['Salvage to Vardos', '410 credits'],
    ]
      .map(([n, e]) => row({ name: n, end: `<span>${e}</span>` }))
      .join('')}</div></div></div>`,
  // the site's pages (src/components/Nav.jsx), then the résumé, search and start over (§6.6)
  site: (b) =>
    `<div class="gm-list" style="max-width:${720 * U}px">${[['Home'], ['Experience'], ['Projects'], ['Travel'], ['Contact'], ['Music'], ['Terminal'], ['Résumé'], ['Search'], ['Start over', 'Hold. Forgets the visit and keeps what you’ve unlocked, your colours and these settings.']]
      .map(([n, note], i) => row({ name: n, note, focus: i === b.focus, opens: i < 7 }))
      .join('')}</div>`,
  // Online (§6.6): a field, an act, then who is here as rows (the names are the page's, said on the frame)
  online: (b) =>
    `<div class="gm-list" style="max-width:${720 * U}px">${row({ name: 'Your name', end: '<span class="gm-field">Pilot 7</span>', focus: b.focus === 0 })}${row({ name: 'Fly online', end: '<span class="gm-switch"><i></i>Off</span>', focus: b.focus === 1, note: b.focus === 1 ? 'Others in the universe see your ship, and you see theirs.' : null })}<div class="gm-section gm-gap">Here now · 3</div>${['Pilot 2', 'Pilot 5', 'Pilot 11']
      .map((n, i) => row({ name: n, end: `<span class="gm-note">${['Earth stations', STAR, 'Kessel'][i]}</span>` }))
      .join('')}</div>`,
  // Help (§6.6): a rail of Controls, Questions and the checklist; Controls is the hands' table for the place and the hand
  help: (b) => {
    const rail = `<div class="gm-list">${['Controls', 'Questions', 'Checklist'].map((s, i) => row({ name: s, end: i === 0 && !touch ? '<i class="gm-here"></i>' : '' })).join('')}</div>`;
    const ctl = [
      ['Throttle', ['W', 'S'], 'LT RT'],
      ['Steer', ['Mouse'], 'Left stick'],
      ['Jump', ['J'], 'confirm'],
      ['Change view', ['V'], 'more'],
      ['The map', ['M'], 'other'],
      ['The menu', ['Esc'], 'menu'],
    ];
    const capsFor = (ks, pad) => (touch ? '' : hand === 'keys' ? ks.map((k) => capHtml(k)).join('') : pad.includes(' ') ? pad.split(' ').length === 2 && pad.startsWith('L') && pad.length === 5 ? pad.split(' ').map((p) => capHtml(p)).join('') : capHtml(pad) : capHtml(capFor(pad, hand)));
    const rows = ctl.map(([n, ks, pad], i) => row({ name: n, end: capsFor(ks, pad), focus: i === b.focus })).join('');
    return `<div class="gm-split">${rail}<div class="gm-list"><div class="gm-section">Flying · ${hand === 'keys' ? 'keys and a mouse' : touch ? 'touch' : 'a controller'}</div>${rows}</div></div>`;
  },
  // a world's own first tab (A15): only what is the world's to go to or do, seven in the window (HogwartsWorld.jsx's)
  world: (b) =>
    `<div class="gm-list" style="max-width:${720 * U}px">${['The arrival', 'Hogsmeade', 'Wait for nightfall', 'Duel a student near you', 'The passage under the Willow', 'The flying lesson', 'Snitch practice']
      .map((n, i) => row({ name: n, focus: i === b.focus, opens: true }))
      .join('')}<i class="gm-more"></i></div>`,
};

// the cover's ground: the held picture out of focus (drawn by the scene in its own pass), dimmed by the keel's dark
// at 0.86; while the world goes on, no defocus and 0.90 (A7)
const ground = () => (frame.live || !heldSrc ? '' : `<img class="gm-held" alt="" src="${heldSrc}" />`);
const drawCover = () => {
  if (frame.dialog) return drawDialog(frame.dialog);
  const b = frame.body;
  if (b.kind === 'map') return drawMap(b);
  const upright = touch && W < H;
  const deep = upright && b.kind === 'settings' && b.level !== 'rail';
  h(`<div class="gm-cover"${frame.live ? ' data-live' : ''}>${ground()}<div class="gm-column">${headHtml(deep ? b.section : frame.head.title, deep ? null : frame.head.note)}${tabsHtml(frame.tabs, frame.open)}<div class="gm-body">${BODIES[b.kind](b)}</div>${legendHtml(frame.legend, frame.held)}</div></div>`);
};

// the map (A9): the chart has the screen under the tabs; one sheet at the right, the list and then a place's card,
// Back between them; the card's act wears the confirm's cap
const drawMap = (b) => {
  const chart = window.__chartData ?? null;
  h(`<div class="gm-cover gm-mapcover">${chart ? `<img class="gm-chart" alt="" src="${chart}" />` : ''}<div class="gm-column">${headHtml(frame.head.title, frame.head.note)}${tabsHtml(frame.tabs, frame.open)}<div></div>${legendHtml(frame.legend, frame.held)}</div></div>`);
  h(`<div class="gm-where">${word('Earth stations · you are here', { role: 'name' })}</div>`);
  if (b.sheet === 'list')
    h(`<div class="gm-sheet" data-side="right"><span class="gm-titlerow">${touch ? `<span class="gm-back gm-hitbox">${chevL}</span>` : ''}<span class="gm-title">Places</span></span><div class="gm-tabs">${['All', 'Stations', 'Worlds', 'Wonders', 'Star systems'].map((t, i) => `<span class="gm-tab gm-hitbox" aria-selected="${i === 0}">${t}</span>`).join('')}</div><div class="gm-list">${row({ name: 'Search', end: '<span class="gm-note">by name</span>' })}${[STAR, 'Epsilon Eridani', 'Beta Pictoris', 'Earth stations']
      .map((n, i) => row({ name: n, end: `<span class="gm-note">${['3.65 pc', '3.2 pc', '19.4 pc', 'here'][i]}</span>`, focus: n === b.picked, opens: true }))
      .join('')}</div><div></div></div>`);
  if (b.sheet === 'card')
    h(`<div class="gm-sheet" data-side="right"><span class="gm-titlerow"><span class="gm-back gm-hitbox">${chevL}</span><span class="gm-title">${esc(b.picked)}</span></span><span class="gm-note">A star system · 3.65 parsecs</span><div class="gm-list">${row({ name: 'Jump', end: '<span>2 s</span>', focus: true })}${row({ name: 'Super speed', end: '<span>40 s</span>' })}${row({ name: 'Cruise', end: '<span>6 min</span>' })}</div><span class="gm-act gm-go gm-hitbox">${capOf('Enter')}<span class="gm-row-word">Go</span></span></div>`);
};

// a sheet at a side (§3.4): things to do (§10.4), the guide's controls for the hand in use (§4.1); the world goes on
const drawSheet = (s) => {
  let rows = '';
  if (s.kind === 'todo')
    rows = [
      ['Wait for nightfall', 'In hand · the lanterns are lit at dusk', false, true],
      ['Find the passage under the Willow', null, false, false],
      ['Take the flying lesson', null, false, false],
      ['The arrival', null, true, false],
    ]
      .map(([n, note, done, f]) => row({ name: n, note, done, focus: f, end: done ? '<span>Done</span>' : '' }))
      .join('');
  if (s.kind === 'guide') {
    const KEYS = [
      ['Walk', 'W A S D', 'LS'],
      ['Look round', 'Mouse', 'RS'],
      ['Act', 'E', 'confirm'],
      ['Jump', 'Space', 'more'],
      ['Gestures', 'Z', 'other'],
      ['Things to do', 'L', 'next'],
      ['The map', 'M', 'last'],
    ];
    rows = KEYS.map(([n, k, pad], i) => row({ name: n, focus: i === 0, end: touch ? '' : hand === 'keys' ? k.split(' ').map((x) => capHtml(x)).join('') : capHtml(pad.length === 2 ? pad : capFor(pad, hand)) })).join('');
  }
  const legend = touch ? '<div></div>' : `<div class="gm-legend">${frame.legend.map((a) => `<span class="gm-act gm-hitbox">${hand === 'keys' ? capHtml({ back: 'Esc', confirm: 'Enter' }[a.verb]) : capHtml(capFor(a.verb, hand))}<span>${esc(a.words)}</span></span>`).join('')}</div>`;
  h(`<div class="gm-sheet" data-side="right"><span class="gm-titlerow">${touch ? `<span class="gm-back gm-hitbox">${chevL}</span>` : ''}<span class="gm-title">${esc(s.title)}</span></span>${edge(frame.look.edge, 440)}<div class="gm-list">${rows}</div>${legend}</div>`);
};

// a dialog (§5): a title, one line, two to four answers as rows, the safe one in focus; over the held picture
const drawDialog = (d) =>
  h(`<div class="gm-cover">${ground()}<div class="gm-dialog"><span class="gm-title">${esc(d.title)}</span>${edge(frame.look.edge, 520)}<span class="gm-line">${esc(d.line)}</span><div class="gm-list">${d.answers.map(([k, a], i) => row({ name: a, focus: i === d.focus, end: touch ? '' : hand === 'keys' ? capHtml(k) : capOf(k) })).join('')}</div></div></div>`);

// a way between places (§11): its name as a title, its own line, a meter that moves only as the load does, over the
// page the site already draws there; the skip by a hold at the foot's right
const drawBetween = (b) => {
  h(`<div class="gm-between"><span class="gm-title">${esc(b.title)}</span>${word(b.line, { size: 'prompt' })}${meter(b.meter, 320)}</div>`);
  if (touch) touchBtn('Hold', 'to skip', 76, 1 - (110 * U) / W, 1 - (150 * U) / H, 0);
  else h(`<div class="gm-skip">${ringed(capOf(b.skip), 0)}${word('Hold to skip', { size: 'prompt' })}</div>`);
};

// ── the strips in motion: the frame at a time after its cause, the change's element at its share ──
const strip = () => {
  const s = STRIPS[q.get('strip') ?? ''];
  if (!s) return;
  const t = Number(q.get('t') ?? 0);
  const k = shown(t, s, Boolean(q.get('reduced')));
  const sel = { cover: '.gm-cover', body: '.gm-body', news: '.gm-news', prompt: '.gm-prompt' }[s.what];
  if (sel) for (const el of document.querySelectorAll(sel)) el.style.opacity = String(k);
  if (s.what === 'focus' && k < 1) {
    // (focus moves at once: before the press it is on the row above)
    const rows = [...document.querySelectorAll('.gm-split > .gm-list:last-child .gm-row')];
    const i = rows.findIndex((r) => r.hasAttribute('data-focus'));
    if (i > 0) {
      rows[i].removeAttribute('data-focus');
      rows[i].querySelector('.gm-bar')?.remove();
      rows[i].querySelector('.gm-note')?.remove();
      rows[i - 1].setAttribute('data-focus', '');
      rows[i - 1].insertAdjacentHTML('afterbegin', bar());
    }
  }
};

(async () => {
  const plate = document.getElementById('plate');
  if (plateSrc) {
    plate.src = plateSrc;
    await plate.decode().catch(() => {});
  } else stage.dataset.noPlate = '';
  if (q.get('note')) document.getElementById('note').textContent = q.get('note');
  if (q.get('hud') !== 'off') {
    if (frame.depth === 'cover') drawCover();
    else if (frame.depth === 'sheet') drawSheet(frame.sheet);
    else if (frame.depth === 'between') drawBetween(frame.between);
    else drawPlay();
  }
  strip();
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
  await document.fonts.ready;
  const c = frame.depth === 'play' && frame.parts.some((p) => p.kind === 'sight') ? census(frame) : null;
  window.__frame = { id: frame.id, depth: frame.depth, hand, skin: frame.skin, census: c, over: c ? overBudget(c, hand) : frame.depth === 'cover' && !frame.dialog ? coverOver(frame) : [] };
  document.body.dataset.ready = '';
})();
