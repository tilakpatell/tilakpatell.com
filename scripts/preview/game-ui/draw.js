// The game UI design's frames drawn over a plate (index.html): one frame of frames.mjs, by the address. Words are HTML
// in the skin's text face with the nav map's two-layer shadow; marks are SVG with their casing under them. Every length
// is a multiple of the HUD's unit (menu.css's --gm-u). No filter, mask, backdrop-filter, mix-blend-mode or zoom.
import { LINE_WORD, SECTIONS, STAR, capFor, census, coverOver, frameOf, overBudget } from './frames.mjs';

const q = new URLSearchParams(location.search);
const [W, H] = (q.get('size') ?? '1920x1080').split('x').map(Number);
const hand = q.get('hand') ?? 'keys';
const touch = hand === 'touch';
const frame = frameOf(q.get('frame') ?? 'calm-rest', { hand, skin: q.get('skin') });
const root = document.documentElement;
const stage = document.getElementById('stage');
const hud = document.getElementById('hud');
const plateSrc = window.__plateData ?? q.get('plate'); // (the frames' script hands a plate in as data)

// the HUD's scale, as flight.css's --hud-zoom steps it
const zoom = W >= 3600 && H >= 1800 ? 2 : W >= 3000 && H >= 1500 ? 5 / 3 : W >= 2400 && H >= 1200 ? 4 / 3 : 1;
const U = zoom;
root.style.setProperty('--hud-zoom', String(zoom));
root.style.setProperty('--gm-accent', frame.look.accent);
root.style.setProperty('--gm-face', frame.look.face);
root.style.setProperty('--gm-title-face', frame.look.title);
root.dataset.cap = frame.look.cap;
root.dataset.hand = hand;
if (q.get('hits')) root.dataset.hits = '';
stage.style.width = `${W}px`;
stage.style.height = `${H}px`;

const h = (html) => {
  hud.insertAdjacentHTML('beforeend', html);
  return hud.lastElementChild;
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const word = (text, { size = null, role = null } = {}) => `<span class="gm-word"${size ? ` data-size="${size}"` : ''}${role ? ` data-role="${role}"` : ''}>${esc(text)}</span>`;
// a diamond of four places, the one in use filled (the third family's cap: no letter)
const diamond = (at) => {
  const P = { n: [6, 1.5], e: [10.5, 6], s: [6, 10.5], w: [1.5, 6] };
  return `<svg viewBox="0 0 12 12">${Object.entries(P).map(([k, [x, y]]) => `<circle class="gm-dot" cx="${x}" cy="${y}" r="1.8"${k === at ? ' data-on' : ''} />`).join('')}</svg>`;
};
const capHtml = (legend) => {
  if (!legend) return '';
  if (legend.startsWith('◆')) return `<kbd class="gm-cap">${diamond(legend.slice(1))}</kbd>`;
  return `<kbd class="gm-cap">${esc(legend)}</kbd>`;
};
// a verb's cap for the hand in use; a key named in the table stands for itself with keys and its pad pair otherwise
const PAIR = { J: 'confirm', E: 'confirm', R: 'other', Esc: 'menu', Q: 'last', T: 'next' };
const capOf = (key) => (touch ? '' : hand === 'keys' ? capHtml(key) : capHtml(capFor(PAIR[key] ?? 'confirm', hand)));
// the ring about a cap: the hold's or the drive's charge, closing clockwise from the top
const ringed = (inner, share) => {
  const r = 14;
  const c = 2 * Math.PI * r;
  return `<span class="gm-ring">${inner}<svg viewBox="-16 -16 32 32"><circle class="gm-case" r="${r}" /><circle class="gm-track" r="${r}" /><circle class="gm-fill" r="${r}" stroke-dasharray="${(c * share).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90)" /></svg></span>`;
};
// a slider's meter, in the fight's weights: a track of ink at a quarter, the value's stroke, a tick where it stands
const meter = (v, w = 160) => `<svg class="gm-meter" viewBox="0 -7 ${w} 14" style="width:${w * U}px;height:${14 * U}px"><path class="gm-track" d="M0 0H${w}" /><path class="gm-value" d="M0 0H${(v * w).toFixed(1)}" /><path class="gm-tick" d="M${(v * w).toFixed(1)} -6V6" /></svg>`;
const chev = '<svg class="gm-chev" viewBox="0 0 8 12"><path d="M2 1l5 5-5 5" /></svg>';
const chevL = '<svg class="gm-chev" viewBox="0 0 8 12"><path d="M6 1L1 6l5 5" /></svg>';
const mark = (body, size, cls = '') => `<svg class="gm-mark ${cls}" viewBox="${-size / 2} ${-size / 2} ${size} ${size}" style="width:${size * U}px;height:${size * U}px"><g class="gm-k">${body}</g><g class="gm-l">${body}</g></svg>`;
const at = ([x, y], cls, html, style = '') => h(`<div class="${cls}" style="position:absolute;left:${x * W}px;top:${y * H}px;${style}">${html}</div>`);

// ── the calm screen ──
// the sight (the combat lane's part, drawn as its frames draw it): four arcs of a ring of 13, open on the axes, and a dot
const sight = () => at([0.5, 0.5], 'gm-sight', mark('<circle r="13" pathLength="360" stroke-dasharray="62 28" stroke-dashoffset="-14" /><circle r="1" class="gm-fill-ink" />', 60), 'translate:-50% -50%');
const nose = (p) => at(p.at, 'gm-nose', `${mark('<path d="M0 -6L6 0L0 6L-6 0Z" />', 16)}<span style="position:absolute;left:50%;bottom:${18 * U}px;translate:-50% 0;display:flex;gap:0.45em">${word(p.words, { role: 'name' })}${word(p.figure)}</span>`, 'translate:-50% -50%');
// the plot's ghost at the left flank: the radar's ring alone, faint (the combat lane's)
const ghost = () => at([0.5 - (0.53 * H) / W, 0.86], 'gm-ghost', mark('<circle r="44" class="gm-faint" /><path class="gm-faint" d="M0 -44v4M0 44v-4M-44 0h4M44 0h-4" />', 100), 'translate:-50% -50%;opacity:0.6');
// the way out: the fight's pause mark, its cap beside it while it is taught; the site's switch, one word beside it
const out = (p, sw) =>
  h(`<div class="gm-out">${sw ? `<span class="gm-hit gm-hitbox">${word(sw.words)}</span>` : ''}<span class="gm-pause">${p.taught && !touch ? capOf(p.cap) : ''}<span class="gm-hit gm-hitbox">${mark('<path d="M-3 -6v12M3 -6v12" />', 20)}</span></span></div>`);
const prompt = (p) => {
  const cap0 = capOf(p.cap);
  const first = `<span class="gm-act"${p.why ? ' data-refused' : ''}>${p.ring != null && cap0 ? ringed(cap0, p.ring) : cap0}${word(p.verb, { size: 'prompt', role: p.why ? 'quiet' : 'name' })}${word(`· ${p.thing}`, { size: 'prompt', role: p.why ? 'quiet' : null })}${p.why ? word(`· ${p.why}`, { size: 'prompt', role: 'quiet' }) : ''}</span>`;
  const second = p.second ? `<span class="gm-act" data-second>${capOf(p.second.cap)}${word(p.second.verb)}</span>` : '';
  if (!touch) return h(`<div class="gm-prompt" data-on>${first}${second}</div>`);
  // by touch the prompt is its own button, 76 u, at the right thumb (§7.5); a second act a smaller one beside it
  const btn = (verb, thing, d, x, y, ring = null) =>
    at([x, y], 'gm-tbtn gm-hitbox', `${mark(`<circle r="${d / 2 - 2}" class="gm-faint" />${ring != null ? `<circle r="${d / 2 - 2}" pathLength="100" stroke-dasharray="${ring * 100} 100" transform="rotate(-90)" style="stroke:var(--gm-accent)" />` : ''}`, d)}<span style="position:absolute;left:50%;top:50%;translate:-50% -50%;display:grid;justify-items:center">${word(verb, { size: 'prompt', role: 'name' })}${thing ? word(thing) : ''}</span>`, `width:${d * U}px;height:${d * U}px;translate:-50% -50%;border-radius:50%`);
  const bx = 1 - (110 * U) / W;
  const by = 1 - (150 * U) / H;
  btn(p.verb, p.thing, 76, bx, by, p.ring ?? null);
  if (p.second) btn(p.second.verb, null, 56, bx - (96 * U) / W, by + (30 * U) / H);
};
const news = (p) => h(`<div class="gm-news">${word(p.words, { size: 'prompt', role: p.news === 'arrived' ? 'name' : null })}${p.second ? word(p.second) : ''}</div>`);
const voice = (p) => h(`<div class="gm-voice">${p.face ? '<i class="gm-face"></i>' : ''}<div class="gm-lines">${word(p.who, { role: 'accent' })}${word(p.words, { size: 'prompt' })}</div></div>`);
const STARPATH = 'M0 -5.5L1.6 -1.7L5.5 -1.7L2.4 0.8L3.5 4.7L0 2.4L-3.5 4.7L-2.4 0.8L-5.5 -1.7L-1.6 -1.7Z';
const law = (p) => h(`<div class="gm-law">${Array.from({ length: p.of }, (_, i) => mark(`<path d="${STARPATH}" class="${i < p.stars ? 'gm-warn-fill' : 'gm-faint'}" />`, 12)).join('')}</div>`);
// by touch in calm: the stick at the left (the fight's arc with only what calm can use)
const stick = () => at([0.16, 0.74], 'gm-stick', mark('<circle r="56" class="gm-faint" /><circle r="22" />', 120), 'translate:-50% -50%');

const drawCalm = () => {
  const parts = frame.parts;
  const sw = parts.find((p) => p.kind === 'switch');
  for (const p of parts) {
    if (p.kind === 'sight') sight();
    if (p.kind === 'nose') nose(p);
    if (p.kind === 'ghost' && !touch) ghost();
    if (p.kind === 'out') out(p, sw);
    if (p.kind === 'prompt') prompt(p);
    if (p.kind === 'news') news(p);
    if (p.kind === 'voice') voice(p);
    if (p.kind === 'law') law(p);
  }
  if (touch) stick();
};

// ── the edge (§3.8): the one rule a character draws, across the column under the tabs ──
const edge = (kind, w = 1000) => {
  const y = 6;
  const lines = {
    plain: `<path class="gm-l" d="M0 ${y}H${w}" />`,
    ticked: `<path class="gm-l" d="M0 ${y}H${w}" />${Array.from({ length: Math.floor(w / 24) + 1 }, (_, i) => `<path class="gm-l" d="M${i * 24} ${y}v${i % 4 === 0 ? -5 : -3}" />`).join('')}<path class="gm-acc" d="M0 ${y}v-6" />`,
    notched: `<path class="gm-l" d="M0 ${y}H${w / 3 - 8}L${w / 3} ${y + 6}L${w / 3 + 8} ${y}H${w}" />`,
    stencilled: Array.from({ length: Math.ceil(w / 48) }, (_, i) => `<path class="gm-heavy" d="M${i * 48 + 3} ${y}H${Math.min(w, i * 48 + 45)}" />`).join(''),
    doubled: `<path class="gm-l2" d="M0 ${y - 1.5}H${w}" /><path class="gm-l" d="M0 ${y + 1.5}H${w}" />`,
  };
  return `<svg class="gm-edge" viewBox="0 0 ${w} 12" preserveAspectRatio="none">${lines[kind] ?? lines.plain}</svg>`;
};

// ── a cover's parts ──
const row = ({ name, note = null, end = '', focus = false, refused = false, done = false, opens = false, hit = true }) =>
  `<div class="gm-row${hit ? ' gm-hitbox' : ''}"${focus ? ' data-focus' : ''}${refused ? ' data-refused' : ''}${done ? ' data-done' : ''}><span class="gm-name">${esc(name)}</span>${note ? `<span class="gm-note">${esc(note)}</span>` : ''}<span class="gm-end">${end}${opens ? chev : ''}</span></div>`;
const legendHtml = (acts, held) => {
  if (touch) return `<div class="gm-legend"><span class="gm-back gm-hitbox">${chevL}Back</span><span class="gm-held">${esc(held)}</span></div>`;
  const KEY = { back: 'Esc', confirm: 'Enter', other: 'R' };
  return `<div class="gm-legend">${acts.map((a) => `<span class="gm-act gm-hitbox">${hand === 'keys' ? capHtml(KEY[a.verb]) : capHtml(capFor(a.verb, hand))}<span>${esc(a.words)}</span></span>`).join('')}<span class="gm-held">${esc(held)}</span></div>`;
};
const tabsHtml = (tabs, open) => {
  const ends = touch ? ['', ''] : [capOf('Q'), capOf('T')];
  return `<div class="gm-tabbar"><div class="gm-tabs">${ends[0]}${tabs.map((t) => `<span class="gm-tab gm-hitbox" aria-selected="${t === open}">${esc(t)}</span>`).join('')}${ends[1]}</div>${edge(frame.look.edge)}</div>`;
};
// the ship's picture: a crop of the plate about her, until the hangar's own picture is shot (said on the frame)
const shipPicture = () => `<div class="gm-picture" style="background-image:url('${plateSrc ?? ''}');background-size:${300}%;background-position:50% 64%"></div>`;

const shipRows = (look) => {
  const guns = look.guns ?? [];
  return [
    { name: 'Crew', note: 'You, flying alone' },
    { name: 'Arms', note: guns.join(', ').replace(/^(.)/, (c) => c.toUpperCase()).replace(/, (\S)/g, (m, c) => `, ${c.toLowerCase()}`) },
    { name: 'Systems', note: 'Hull, shields, engines and the drive' },
    { name: 'Powers', note: 'Your crew’s power, and the big one' },
    { name: 'Skills', note: 'What your kills have taught' },
    { name: 'Paint', note: 'Stock paint' },
    { name: 'Shipyard', note: 'Every ship you can fly' },
  ];
};

const BODIES = {
  ship: (b) => `<div class="gm-split" data-wide>${shipPicture()}<div class="gm-list">${shipRows(frame.look).map((r, i) => row({ ...r, focus: i === b.focus, opens: true })).join('')}</div></div>`,
  // a page of the Ship tab: Arms, a list; the row in focus explained beside it (ShipTab.jsx's own words)
  arms: (b) => {
    const guns = frame.look.guns;
    const list = guns.map((g, i) => row({ name: g, note: LINE_WORD[i], end: capOf(String(i + 1)), focus: i === b.focus })).join('');
    const f = b.focus;
    return `<div class="gm-split" data-wide>${shipPicture()}<div class="gm-list"><div class="gm-section">Arms</div>${list}<div class="gm-explain"><span class="gm-row-word" style="color:var(--gm-full)">${esc(guns[f])}</span><span class="gm-note" style="color:var(--gm-ink)">${esc(`${LINE_WORD[f]}: key ${f + 1}, or R along the three.`)}</span></div></div></div>`;
  },
  settings: (b) => {
    const rail = `<div class="gm-list">${SECTIONS.map((s) => row({ name: s, focus: b.level === 'rail' ? s === b.section : false, opens: touch, end: !touch && s === b.section ? '<span style="width:6px;height:6px;border-radius:50%;background:var(--gm-accent);display:inline-block"></span>' : '' })).join('')}</div>`;
    const quality = b.pinned
      ? { name: 'Quality', note: 'The address (?quality=low) pins Low for this visit; take it out of the address to choose here.', end: '<span>Low</span>', refused: true }
      : { name: 'Quality', end: `<span class="gm-step">${chevL}<span>Auto · High</span>${chev}</span>` };
    const rows = [
      quality,
      { name: '3D', end: '<span class="gm-choice"><span data-on>Auto</span><span>On</span><span>Off</span></span>' },
      { name: 'Bloom', end: '<span class="gm-switch" data-on><i></i>On</span>' },
      { name: 'Render resolution', end: `<span class="gm-slider">${meter(0.333)}1×</span>`, note: 'Sharper costs frames: 1× draws a pixel for each of the screen’s.' },
      { name: 'Put this section back', end: b.hold != null ? ringed(capOf('Enter') || '', 0.6 / 0.6 * 0.5) : '', note: 'Hold. Every row of Graphics as it came.' },
    ].map((r) => ({ ...r, focus: r.name === b.focus, note: r.name === b.focus || r.refused ? r.note : null }));
    const rowsHtml = `<div class="gm-list">${touch && W < H ? `<span class="gm-back gm-hitbox">${chevL}${esc(b.section)}</span>` : `<div class="gm-section">${esc(b.section)}</div>`}${rows.map(row).join('')}</div>`;
    if (touch && W < H) return b.level === 'rail' ? rail : rowsHtml; // (upright: two levels, one at a time: §4.9)
    return `<div class="gm-split">${rail}${rowsHtml}</div>`;
  },
  // the hold and the orders: the market's goods (src/components/universe/market), its places; the figures are the
  // page's, said on the frame
  cargo: (b) =>
    `<div style="display:grid;gap:${32 * U}px;align-content:start"><div class="gm-figures"><div><b>1,240</b><span class="gm-note">credits</span></div><div><b>5 of 12</b><span class="gm-note">the hold</span></div><div><b>4</b><span class="gm-note">level</span></div></div><div class="gm-two"><div class="gm-list"><div class="gm-section">The hold</div>${[
      ['Iron ore', '2'],
      ['Salvage', '3'],
    ].map(([n, c], i) => row({ name: n, end: `<span>${c}</span>`, focus: i === b.focus })).join('')}</div><div class="gm-list"><div class="gm-section">Orders</div>${[
      ['Iron ore to Kessel', '240 credits'],
      ['Salvage to Vardos', '410 credits'],
    ].map(([n, e]) => row({ name: n, end: `<span>${e}</span>` })).join('')}</div></div></div>`,
  // the site's pages (src/components/Nav.jsx), then the résumé, search and start over (§6.6)
  site: (b) =>
    `<div class="gm-list" style="max-width:${720 * U}px">${[
      ['Home'],
      ['Experience'],
      ['Projects'],
      ['Travel'],
      ['Contact'],
      ['Music'],
      ['Terminal'],
      ['Résumé'],
      ['Search'],
      ['Start over', 'Hold. Forgets the visit and keeps what you’ve unlocked, your colours and these settings.'],
    ]
      .map(([n, note], i) => row({ name: n, note, focus: i === b.focus, opens: i < 7 }))
      .join('')}</div>`,
  // a world's own first tab: what its corner menu holds today, as rows (HogwartsWorld.jsx's Menu)
  world: (b) =>
    `<div class="gm-list" style="max-width:${720 * U}px">${['The arrival', 'Hogsmeade', 'Wait for nightfall', 'The spellbook', 'Chocolate Frog cards', 'Duel a student near you', 'The flying lesson']
      .map((n, i) => row({ name: n, focus: i === b.focus, opens: true }))
      .join('')}</div>`,
};

const drawCover = () => {
  const b = frame.body;
  if (b.kind === 'map') return drawMap(b);
  const head = `<div class="gm-head"><span class="gm-title">${esc(frame.head.title)}</span><span class="gm-note">${esc(frame.head.note)}</span></div>`;
  const tabs = tabsHtml(frame.tabs, frame.open);
  h(`<div class="gm-cover"><div class="gm-column">${head}${tabs}<div class="gm-body">${BODIES[b.kind](b)}</div>${legendHtml(frame.legend, frame.held)}</div></div>`);
};

// the map: the chart has the screen under the tabs; the list a sheet at the left; a picked place's card at the right
const drawMap = (b) => {
  const chart = window.__chartData ?? null;
  h(`<div class="gm-cover">${chart ? `<div class="gm-chart" style="background-image:url('${chart}')"></div>` : ''}<div class="gm-column" style="position:relative;z-index:1${b.list ? `;margin-left:${(440 + 48) * U}px;width:${W - (440 + 96) * U}px` : ''}">${`<div class="gm-head"><span class="gm-title">${esc(frame.head.title)}</span><span class="gm-note">${esc(frame.head.note)}</span></div>`}${tabsHtml(frame.tabs, frame.open)}<div></div>${legendHtml(frame.legend, frame.held)}</div></div>`);
  if (b.list)
    h(`<div class="gm-sheet" data-side="left" style="z-index:2"><span class="gm-title">Places</span><div class="gm-tabs">${['All', 'Stations', 'Worlds', 'Wonders', 'Star systems'].map((t, i) => `<span class="gm-tab gm-hitbox" aria-selected="${i === 0}">${t}</span>`).join('')}</div><div class="gm-list" style="margin-top:${12 * U}px">${row({ name: 'Search', end: '<span class="gm-note">by name</span>' })}${[STAR, 'Epsilon Eridani', 'Beta Pictoris', 'Earth stations'].map((n, i) => row({ name: n, end: `<span class="gm-note">${['3.65 pc', '3.2 pc', '19.4 pc', 'here'][i]}</span>`, focus: n === b.picked })).join('')}</div></div>`);
  h(`<div class="gm-card" style="z-index:2"><span class="gm-title">${esc(b.picked)}</span><span class="gm-note">A star system · 3.65 parsecs</span><div class="gm-list">${row({ name: 'Jump', end: '<span>2 s</span>', focus: true })}${row({ name: 'Super speed', end: '<span>40 s</span>' })}${row({ name: 'Cruise', end: '<span>6 min</span>' })}</div><span class="gm-act">${capOf('E')}<span class="gm-row-word" style="color:var(--gm-full)">Go</span></span></div>`);
  h(`<div class="gm-where" style="z-index:2${b.list ? `;left:${(440 + 48) * U}px` : ''}">${word('Earth stations · you are here', { role: 'name' })}</div>`);
};

(async () => {
  const plate = document.getElementById('plate');
  if (plateSrc && q.get('hud') !== 'off') {
    plate.src = plateSrc;
    await plate.decode().catch(() => {});
  } else if (plateSrc) plate.src = plateSrc;
  else stage.dataset.noPlate = '';
  if (q.get('note')) document.getElementById('note').textContent = q.get('note');
  if (q.get('hud') !== 'off') (frame.depth === 'cover' ? drawCover : drawCalm)();
  await document.fonts.ready;
  const c = frame.depth === 'play' ? census(frame) : null;
  window.__frame = { id: frame.id, depth: frame.depth, hand, skin: frame.skin, census: c, over: c ? overBudget(c, hand) : coverOver(frame) };
  document.body.dataset.ready = '';
})();

export { STAR };
