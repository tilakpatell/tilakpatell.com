// The combat UI design's frames as data (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md): which parts
// each fight's screen shows, where and in what state, and the count that holds a frame to the clutter budget (§3.3).
// Pure: the preview page (draw.js) draws a frame from it, scripts/combat-ui-frames.mjs renders it, the test beside it
// holds it. A place is a share of the screen, [x, y] from the top left; a length is in the sight's unit (--sight-u).

// the clutter budget in `fight`, by keys or a controller; by touch the controls are counted apart (§3.3)
export const BUDGET = Object.freeze({ panels: 0, words: 6, caps: 1, colours: 4, sizes: 2, corners: 1, touch: 8 });

// the three the owner sees at every size (1920 × 1080, 3840 × 2160 and a tablet's 1180 × 820 by touch)
export const STAR = ['flight-fight', 'capital-helm', 'saber-engaged'];

// A skin in a fight is four things (§3.7, ruled 17 December, 7798939909): its accent and its text face, each the
// skin's own on main (src/components/universe/skins.css: --skin-accent, --skin-face), its sight's cut and its plot's
// hull. Where an accent sits near the warning's red or amber or the friend's green, shape carries it, as the sight does.
const UNIVERS = "'BF Univers', 'Archivo Variable', 'Archivo', sans-serif";
export const SKINS = Object.freeze({
  xwing: { name: 'X-wing', accent: '#7fb2ff', face: UNIVERS, cut: 'ring', hull: 'hull-xwing' },
  falcon: { name: 'Falcon', accent: '#ffb347', face: UNIVERS, cut: 'quad', hull: 'hull-falcon' },
  cruiser: { name: 'cruiser', accent: '#97ce4c', face: "'Archivo Variable', 'Archivo', sans-serif", cut: 'round', hull: 'hull-cruiser' },
  rv: { name: 'RV', accent: '#7fd6ff', face: "'Courier Prime', ui-monospace, monospace", cut: 'notch', hull: 'hull-rv' },
  destroyer: { name: 'Star Destroyer', accent: '#ff3b3b', face: UNIVERS, cut: 'wedge', hull: 'hull-destroyer' },
});

// the sight's own kinds, and the marks it puts on a thing in the world (the pick's corners on an objective or a part, the
// bay's rings, a duel's opponent): the only things the middle half of the screen may hold in a fight (§3.3, §3.1)
const SIGHT = new Set(['reticle', 'lock', 'lead', 'hitring', 'caution', 'gunline', 'throttle', 'battery', 'helm-teach', 'foe', 'foe-near', 'objective', 'part', 'bay']);
// what is let off the words and the corners: a crew's line (§3.3)
const LET_OFF = new Set(['voice']);

// the flight's touch grid: at most eight under the right thumb (§4.12)
// one thumb's arc about the lower right corner (ruled 17 December; draw.js's SLOTS are its radii): Fire where the thumb
// rests, Boost inside it, Target above Fire, the line in hand beside Target, three powers on the outer arc, the nose's
// rocker as one control of two halves at the edge. Eight, no more.
const FLIGHT_TOUCH = { kind: 'touch', stick: [0.16, 0.74], buttons: ['fire', 'boost', 'target', 'line', 'p-salvo', 'p-focus', 'p-quad', 'rocker'] };
const SABER_TOUCH = { kind: 'touch', stick: [0.16, 0.74], buttons: ['strike', 'guard', 'lock', 'stance', 'force', 'dodge'] };
const HELM_TOUCH = { kind: 'touch', stick: [0.16, 0.74], buttons: ['fire', 'p-ground', 'target', 'p-barrage', 'p-ion', 'p-tractor', 'p-squadrons', 'p-orbital'] };

// the flight's plot, whole, with a fight round it: two foes ahead and to the left, a friend astern
const CONTACTS = [
  { b: 18, r: 0.55, side: 'foe' },
  { b: -40, r: 0.8, side: 'foe' },
  { b: 170, r: 0.45, side: 'friend' },
];
const WHOLE = { guns: 'ok', wingL: 'ok', wingR: 'ok', engines: 'ok', heart: 'ok' };
const POWERS_READY = [
  { glyph: 'p-salvo', state: 'ready', charge: 1 },
  { glyph: 'p-focus', state: 'cool', charge: 0.45 },
  { glyph: 'p-quad', state: 'ready', charge: 1 },
];

// the Destroyer's five heavy attacks and the ground target, in the powers' row (§6.2)
const HEAVY = [
  { glyph: 'p-barrage', state: 'ready', charge: 1 },
  { glyph: 'p-ion', state: 'cool', charge: 0.55 },
  { glyph: 'p-tractor', state: 'on', charge: 1 },
  { glyph: 'p-squadrons', state: 'cool', charge: 0.2 },
  { glyph: 'p-orbital', state: 'cool', charge: 0.08 },
  { glyph: 'p-ground', state: 'ready', charge: 1 },
];

// (each flight frame from behind is the same fight in another state, so it takes the fight's plate; calm and the seat
// have their own)
const OWN_PLATE = new Set(['flight-calm', 'flight-seat', 'galaxy-battle']);
const flight = (id, state, parts, more = {}) => ({ id, fight: 'flight', state, view: 'chase', plate: OWN_PLATE.has(id) ? id : 'flight-fight', touch: FLIGHT_TOUCH, parts, ...more });
// The way out, at rest: in a fight a pause mark of two strokes, not a key cap, so the budget's one cap is left for a
// control being taught (the helm's, a power's first uses). This page's choice, for the manager to rule on.
const ESC = { kind: 'esc', at: [0.975, 0.04] };
// The flanks are placed by the view's height (ruled 17 December): the middle ± 0.53 of the height, 86% down, so an
// ultrawide keeps them by the ship. `at` is their place at 16:9, for the count; draw.js places them by `flank`.
const PLOT = (over = {}) => ({ kind: 'plot', flank: 'left', at: [0.2, 0.86], hull: WHOLE, share: 1, contacts: CONTACTS, ...over });
const POWERS = (items = POWERS_READY) => ({ kind: 'powers', flank: 'right', at: [0.8, 0.86], items });

export const FRAMES = [
  flight('flight-calm', 'calm', [
    { kind: 'reticle', at: [0.5, 0.5] },
    { kind: 'nav', at: [0.56, 0.44], words: 'Relay station', figure: '5.6k' },
    PLOT({ ghost: true, contacts: [] }),
    ESC,
  ]),
  flight('flight-alert', 'alert', [
    { kind: 'reticle', at: [0.5, 0.5] },
    { kind: 'lock', at: [0.71, 0.3], size: 14, side: 'foe', tag: { name: 'Interceptor', figure: '92' } },
    PLOT(),
    POWERS(POWERS_READY.map((p, i) => (i === 0 ? { ...p, cap: 'G' } : p))), // (the map's own keys: G, X and B)
    ESC,
  ]),
  flight('flight-fight', 'fight', [
    { kind: 'reticle', at: [0.5, 0.5], hot: false },
    { kind: 'lock', at: [0.585, 0.415], size: 40, side: 'foe', tag: { name: 'Interceptor', figure: '16' } },
    { kind: 'lead', at: [0.548, 0.452], from: [0.585, 0.415], q: 0.7 },
    { kind: 'gunline', at: [0.5, 0.5], words: 'Lasers', pips: 0 },
    PLOT(),
    POWERS([
      { glyph: 'p-salvo', state: 'on', charge: 1 },
      { glyph: 'p-focus', state: 'cool', charge: 0.45 },
      { glyph: 'p-quad', state: 'ready', charge: 1 },
    ]),
    { kind: 'voice', who: 'Wing leader', words: 'Two on your left. Break when I say.' },
    ESC,
  ]),
  flight('flight-shields', 'fight', [
    { kind: 'reticle', at: [0.5, 0.5] },
    { kind: 'hitring', at: [0.5, 0.5], bearing: -130, share: 0.62, hull: false },
    { kind: 'lock', at: [0.62, 0.38], size: 30, side: 'foe', tag: { name: 'Interceptor', figure: '22' } },
    PLOT({ share: 0.62 }),
    POWERS(),
    ESC,
  ]),
  flight('flight-critical', 'critical', [
    { kind: 'reticle', at: [0.5, 0.5] },
    { kind: 'hitring', at: [0.5, 0.5], bearing: 160, share: 0.2, hull: true },
    { kind: 'caution', at: [0.5, 0.5], shape: 'diamond', words: 'Missile · boost away', colour: 'warn', size: 'prompt' },
    // (12 units under the lowest point of your ship on the fight's plate, never on the hull: ruled 17 December)
    { kind: 'tail', at: [0.5, 0.86], amber: true },
    { kind: 'edge', bearing: 200, what: 'missile' },
    PLOT({ share: 0.2, warn: true, hull: { ...WHOLE, engines: 'hurt', wingL: 'worn' } }),
    POWERS([
      { glyph: 'p-salvo', state: 'cool', charge: 0.2 },
      { glyph: 'p-focus', state: 'cool', charge: 0.6 },
    ]),
    { kind: 'throttle', at: [0.5, 0.5], set: 0.35, now: 0.2, boost: true },
    ESC,
  ]),
  flight('flight-kill', 'fight', [
    { kind: 'reticle', at: [0.5, 0.5], hot: true, kill: true },
    PLOT({ contacts: CONTACTS.slice(1) }),
    POWERS(),
    ESC,
  ]),
  flight('flight-down', 'down', [
    { kind: 'killer', at: [0.64, 0.36], name: 'Ace interceptor' },
    { kind: 'prompt', at: [0.5, 0.86], cap: 'Enter', words: 'Fly again' },
  ]),
  flight('flight-seat', 'fight', [
    { kind: 'reticle', at: [0.5, 0.5] },
    { kind: 'lock', at: [0.57, 0.42], size: 34, side: 'foe', tag: { name: 'Interceptor', figure: '14' } },
    { kind: 'lead', at: [0.545, 0.445], from: [0.57, 0.42], q: 0.85 },
    // (the interim, §4.9, as ruled: the flanks at 66% down on the side glass, clear of the dash; the hull and its
    // shields only, no radar ring, since the cockpit's own scope is beside it)
    PLOT({ at: [0.2, 0.66], down: 0.66, radar: false, contacts: [] }),
    { ...POWERS(), at: [0.8, 0.66], down: 0.66 },
    ESC,
  ], { view: 'seat' }),
  flight('galaxy-battle', 'fight', [
    { kind: 'caption', at: [0.5, 0.05], words: 'Hold the relay', progress: 0.58, clock: '0:42' },
    { kind: 'reticle', at: [0.5, 0.5] },
    { kind: 'lock', at: [0.42, 0.4], size: 26, side: 'foe', tag: { name: 'Bomber', figure: '24' } },
    { kind: 'objective', at: [0.66, 0.34], size: 60 },
    PLOT(),
    POWERS(),
    ESC,
  ], { fight: 'galaxy' }),

  // a power's four states, one strip, drawn large: ready, on, cooling, refused, its key cap as on a first use (§4.4)
  {
    id: 'powers-states', fight: 'flight', state: 'alert', view: 'sheet', plate: 'flight-fight', touch: FLIGHT_TOUCH, sheet: true,
    parts: [
      { kind: 'strip', at: [0.5, 0.5], glyph: 'p-salvo', states: ['ready', 'on', 'cool', 'refused'], cap: 'G', why: 'Not charged' },
    ],
  },

  // a battery's sight close, its states at four times (§6.2): the lay, the lead's ring closing, heat, reload, the
  // bracket at the arc's edge, a blocked gun
  {
    id: 'battery-states', fight: 'capital', state: 'alert', view: 'sheet', plate: 'capital-battery', touch: HELM_TOUCH, sheet: true,
    parts: [{ kind: 'bstrip', at: [0.5, 0.48], states: ['lay', 'lead', 'heat', 'reload', 'bracket', 'blocked'] }],
    skin: 'destroyer',
  },

  // capital ships (§6)
  {
    id: 'capital-map', fight: 'capital', state: 'fight', view: 'chase', plate: 'capital-map', touch: HELM_TOUCH,
    parts: [
      { kind: 'reticle', at: [0.5, 0.5], cut: 'wedge' },
      { kind: 'lock', at: [0.63, 0.36], size: 90, side: 'foe', tag: { name: 'Cruiser', figure: '168' }, bear: 4 },
      { kind: 'part', at: [0.655, 0.35], size: 18 },
      PLOT({ at: [0.27, 0.86], hull: WHOLE, plan: true }),
      POWERS(HEAVY),
      ESC,
    ],
    skin: 'destroyer',
  },
  {
    id: 'capital-helm', fight: 'capital', state: 'fight', view: 'helm', plate: 'capital-helm', touch: HELM_TOUCH,
    parts: [
      { kind: 'helm', at: [0.5, 0.86], ordered: 18, making: 7, telegraph: 3, figure: null },
      { kind: 'helm-teach', at: [0.5, 0.57], cap: 'A', words: 'Turn to port' },
      // (the five heavy attacks and the ground target: src/lib/capital/attacks.js)
      { ...POWERS(HEAVY), at: [0.8, 0.86] },
      ESC,
    ],
    skin: 'destroyer',
  },
  {
    id: 'capital-battery', fight: 'capital', state: 'fight', view: 'battery', plate: 'capital-battery', touch: HELM_TOUCH,
    parts: [
      { kind: 'battery', at: [0.5, 0.5], lead: 0.55, heat: 0.4, bracket: 'right', blocked: false },
      { kind: 'lock', at: [0.61, 0.43], size: 48, side: 'foe', tag: { name: 'Frigate', figure: '84' } },
      ESC,
    ],
    skin: 'destroyer',
  },
  {
    id: 'capital-bay', fight: 'capital', state: 'alert', view: 'chase', plate: 'capital-bay', touch: FLIGHT_TOUCH,
    parts: [
      { kind: 'reticle', at: [0.5, 0.5] },
      { kind: 'bay', at: [0.5, 0.42], rings: [{ pass: true }, { pass: true }, { pass: false }] },
      PLOT({ contacts: [] }),
      ESC,
    ],
  },

  // sabers on foot (§7)
  {
    id: 'saber-engaged', fight: 'saber', state: 'fight', view: 'duel', plate: 'saber-engaged', touch: SABER_TOUCH,
    parts: [
      { kind: 'foe', at: [0.5, 0.43], head: [0.5, 0.25], guard: 0.7, health: 0.8 },
      { kind: 'self', at: [0.25, 0.86], health: 0.9, force: 0.6, guard: 0.55, stamina: null, stance: 'st-3' },
      ESC,
    ],
    accent: '#5aa9ff',
  },
  {
    id: 'saber-unblockable', fight: 'saber', state: 'fight', view: 'duel', plate: 'saber-unblockable', touch: SABER_TOUCH,
    parts: [
      { kind: 'foe', at: [0.5, 0.43], head: [0.5, 0.25], guard: 0.7, health: 0.8, unblockable: true },
      { kind: 'caution', at: [0.5, 0.5], shape: 'diamond', words: 'Dodge', colour: 'warn', size: 'prompt' },
      { kind: 'self', at: [0.25, 0.86], health: 0.9, force: 1, guard: 1, stamina: null, stance: 'st-3' },
      ESC,
    ],
    accent: '#5aa9ff',
  },
  {
    id: 'saber-behind', fight: 'saber', state: 'fight', view: 'duel', plate: 'saber-behind', touch: SABER_TOUCH,
    parts: [
      { kind: 'foe', at: [0.46, 0.43], head: [0.46, 0.25], guard: 0.9, health: null },
      { kind: 'edge', bearing: 150, what: 'strike' },
      { kind: 'self', at: [0.25, 0.86], health: 0.7, force: 1, guard: 1, stamina: 0.4, stance: 'st-3' },
      ESC,
    ],
    accent: '#5aa9ff',
  },
  {
    id: 'saber-broken', fight: 'saber', state: 'fight', view: 'duel', plate: 'saber-broken', touch: SABER_TOUCH,
    parts: [
      { kind: 'foe', at: [0.5, 0.43], head: [0.5, 0.25], guard: 0, broken: true, health: 0.35, cap: 'F' },
      { kind: 'self', at: [0.25, 0.86], health: 0.8, force: 0.3, guard: 1, stamina: null, stance: 'st-5' },
      ESC,
    ],
    accent: '#5aa9ff',
  },
  {
    id: 'saber-three', fight: 'saber', state: 'fight', view: 'duel', plate: 'saber-three', touch: SABER_TOUCH,
    parts: [
      { kind: 'foe', at: [0.5, 0.45], head: [0.5, 0.28], guard: 0.6, health: 0.9 },
      { kind: 'foe-near', at: [0.3, 0.47], head: [0.3, 0.31], guard: 1, tough: false },
      { kind: 'foe-near', at: [0.73, 0.46], head: [0.73, 0.3], guard: 1, tough: true },
      { kind: 'edge', bearing: 120, what: 'tell' },
      { kind: 'self', at: [0.25, 0.86], health: 0.75, force: 0.8, guard: 1, stamina: null, stance: 'st-3' },
      ESC,
    ],
    accent: '#5aa9ff',
  },
];

// one frame, by its name, for a hand: by touch the controls join it and a prompt's cap is the button itself
export const frameOf = (id, hand = 'keys') => {
  const f = FRAMES.find((x) => x.id === id);
  if (!f) return null;
  const parts = f.parts.filter(Boolean);
  if (hand !== 'touch') return { ...f, parts };
  // by touch: no key caps; the powers are the thumb's grid's; the plot rides above the stick's reach at 58% down
  const touched = parts
    .filter((p) => p.kind !== 'powers')
    .map((p) => (p.cap ? { ...p, cap: null } : p))
    .map((p) => (p.kind === 'plot' ? { ...p, flank: null, at: [f.touch.stick[0], 0.58] } : p));
  return { ...f, parts: [...touched, f.touch] };
};

const wordsIn = (text) => (text ? String(text).split(/\s+/).filter((w) => /\p{L}/u.test(w)).length : 0);
const inCorner = ([x, y]) => (x < 0.15 || x > 0.85) && (y < 0.15 || y > 0.85);
const inMiddle = ([x, y]) => x > 0.25 && x < 0.75 && y > 0.25 && y < 0.75;

// The count of one frame, as the pictures builder's count reads a screen (scripts/lib/hud-census.mjs, owed by #3305),
// but from the frame's own table: words (a figure is not a word), figures, key caps, colour roles, type sizes,
// corners holding anything, what the middle half holds that is not the sight, framed panels and touch controls.
export const census = (frame) => {
  let words = 0;
  let figures = 0;
  let caps = 0;
  let corners = 0;
  let touch = 0;
  const colours = new Set();
  const sizes = new Set();
  const middle = [];
  for (const p of frame.parts) {
    if (p.kind === 'touch') {
      touch += p.buttons.length;
      continue;
    }
    const off = LET_OFF.has(p.kind);
    colours.add('ink');
    if (p.colour) colours.add(p.colour);
    if (p.side === 'friend' || p.contacts?.some((c) => c.side === 'friend')) colours.add('friend');
    if (p.state === 'on' || p.items?.some((i) => i.state === 'on') || p.hot || p.kind === 'voice') colours.add('accent');
    if (p.warn || p.amber || p.share < 0.35 || p.unblockable) colours.add('warn');
    const text = [p.words, p.tag?.name, p.name].filter(Boolean);
    if (!off) words += text.reduce((n, t) => n + wordsIn(t), 0);
    figures += [p.figure, p.tag?.figure, p.clock].filter(Boolean).length;
    caps += (p.cap ? 1 : 0) + (p.items?.filter((i) => i.cap).length ?? 0);
    if (text.length || p.figure || p.tag || p.kind === 'esc') sizes.add(typeof p.size === 'string' ? p.size : 'label');
    if (p.at && !off && inCorner(p.at)) corners += 1;
    if (p.at && inMiddle(p.at) && !SIGHT.has(p.kind)) middle.push(p.kind);
  }
  const panels = frame.parts.filter((p) => p.kind === 'panel').length;
  return { words, figures, caps, colours: [...colours], sizes: [...sizes], corners, middle, panels, touch };
};

// what a count has over the budget, as lines; nothing when it holds
export const overBudget = (c, hand = 'keys') => {
  const over = [];
  const n = (k, v) => v > BUDGET[k] && over.push(`${k} ${v} > ${BUDGET[k]}`);
  n('panels', c.panels);
  n('words', c.words);
  n('caps', c.caps);
  n('colours', c.colours.length);
  n('sizes', c.sizes.length);
  n('corners', c.corners);
  if (c.middle.length) over.push(`middle: ${c.middle.join(', ')}`);
  if (hand === 'touch') n('touch', c.touch);
  return over;
};
