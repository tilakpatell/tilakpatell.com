// The game UI design's frames as data (drafts/2026-12-17-game-ux-and-ui-design.md on claude/game-ui-manager, to be
// docs/superpowers/specs/2026-12-17-game-ux-and-ui-design.md): which parts each screen of the game outside a fight
// shows, where and in what state, for which hand, and the count that holds a frame to the clutter budget (§3.11).
// Pure: the preview page (draw.js) draws a frame from it, scripts/game-ui-frames.mjs renders it over its plate, the
// test beside it holds it. A place is a share of the screen, [x, y] from the top left; a length is in the HUD's unit.
// Every word is the site's own (its settings, its guns, its places, a world's menu), named where it comes from.

// ── the clutter budget (§3.11), at 1920 × 1080 by keys or a controller; by touch the controls are counted apart ──
// The calm screen's lines add: at rest, then each of a prompt, news and a voice on top of it. Cover is a share of the
// screen; words are words over the picture (a figure is not a word); a voice's two lines are let off its words.
export const CALM = Object.freeze({
  rest: Object.freeze({ cover: 0.015, panels: 0, words: 6, caps: 1, sizes: 2, colours: 4 }),
  prompt: Object.freeze({ cover: 0.025, words: 7, caps: 2 }),
  news: Object.freeze({ cover: 0.03, words: 18, caps: 1 }),
  voice: Object.freeze({ cover: 0.03, words: 0, caps: 0 }),
});
export const SHEET = Object.freeze({ share: 1 / 3, panels: 1, sizes: 3, colours: 4, contrast: 4.5 });
export const COVER = Object.freeze({ panels: 0, sizes: 3, colours: 4, tabs: 7, legend: 4, contrast: 4.5 });
export const TOUCH = 8;

// ── the hands (§4.4): keys by the visitor's layout; a controller by its family; touch with no caps ──
// A controller's caps are the site's own names (src/lib/input/caps.js's BUTTON_CAPS on claude/combat-ui-hands-table):
// letters, shapes, and a third family drawn as a place on a diamond of four (no letter: the place in use filled).
export const HANDS = ['keys', 'letters', 'shapes', 'diamond', 'touch'];
const PAD = {
  letters: { confirm: 'A', back: 'B', other: 'Y', more: 'X', menu: 'Start', last: 'LB', next: 'RB' },
  shapes: { confirm: '✕', back: '○', other: '△', more: '□', menu: 'Options', last: 'L1', next: 'R1' },
  // (the place on the diamond: s, e, n, w; the bumpers by their side)
  diamond: { confirm: '◆s', back: '◆e', other: '◆n', more: '◆w', menu: '+', last: 'L', next: 'R' },
};
const KEYS = { confirm: 'Enter', back: 'Esc', other: 'R', more: 'Space', menu: 'Esc', last: 'Q', next: 'T' };
// a verb's cap for a hand: a key's legend, a family's button, or null by touch (the control is its own prompt)
export const capFor = (verb, hand = 'keys') => {
  if (hand === 'touch') return null;
  if (hand === 'keys') return KEYS[verb] ?? verb;
  return PAD[hand]?.[verb] ?? null;
};

// ── the character (§3.8): five things a skin or a world gives a sheet, and no more ──
// accent, text face, title face: src/components/universe/skins.css on main (--skin-accent, --skin-face, --skin-title);
// the key cap's cut: the kit's --hud-key-* (frames.css on main: a ship's cap is cut as its frame was); the edge: one of
// the closed list (EDGES), this page's proposal, for the manager to rule on.
export const EDGES = Object.freeze({
  plain: 'one hairline: the house, and a skin with nothing to say in a line',
  ticked: 'a hairline with short ticks every 24 u, the leading one long: an instrument’s scale, a fighter’s',
  notched: 'a hairline broken by a V cut 8 u deep at its leading third: a mark cut into stone or a binding',
  stencilled: 'a heavier rule bridged every 48 u, as a stencil must be: a working hull’s paint',
  doubled: 'two hairlines 3 u apart, the upper full and the lower at the ink: a capital ship’s plate on plate',
});
const UNIVERS = "'BF Univers', 'Archivo Variable', 'Archivo', sans-serif";
const UNIVERS_TITLE = "'BF Univers Condensed', 'Archivo Variable', 'Archivo', sans-serif";
export const SKINS = Object.freeze({
  xwing: Object.freeze({ name: 'X-wing', accent: '#7fb2ff', face: UNIVERS, title: UNIVERS_TITLE, cap: 'square', edge: 'ticked', guns: ['Laser cannons', 'Ion scatter', 'Proton torpedoes'] }),
  falcon: Object.freeze({ name: 'Falcon', accent: '#ffb347', face: UNIVERS, title: UNIVERS_TITLE, cap: 'chamfer', edge: 'stencilled', guns: ['Quad lasers', 'Flak burst', 'Concussion missiles'] }),
  destroyer: Object.freeze({ name: 'Star Destroyer', accent: '#ff3b3b', face: UNIVERS, title: UNIVERS_TITLE, cap: 'wedge', edge: 'doubled', guns: ['Turbolasers', 'Ion cannons', 'Assault missiles'] }),
  hogwarts: Object.freeze({ name: 'Hogwarts', accent: '#f6c343', face: "'Archivo Variable', 'Archivo', sans-serif", title: "'Cinzel', Georgia, serif", cap: 'round', edge: 'notched', guns: null }),
});

// ── the words, each from the site ──
// the guns' kinds and their keys: src/components/universe/menu/ShipTab.jsx (LINE_WORD, the about line)
const LINE_WORD = ['Blaster', 'Secondary', 'Heavy ordnance'];
// a real star (src/components/universe/realPlaces.js) and its distance there, 3.65 parsecs
const STAR = 'Tau Ceti';
// the settings' sections (src/components/settings/sections.js), with the design's two (§6.5: Accessibility; This device
// for About this device, The picture for The universe's picture)
export const SECTIONS = ['General', 'Graphics', 'The picture', 'Sound', 'Controls', 'Accessibility', 'Data', 'This device'];
// the menu's tabs (§6.3), today's order
export const TABS = {
  flying: ['Ship', 'Cargo', 'Map', 'Online', 'Settings', 'Help', 'Site'],
  world: (name) => [name, 'Crew', 'Cargo', 'Online', 'Settings', 'Help', 'Site'],
};

// the calm screen's four that stand (§3.1, §7.1): the sight and what the nose is on (the combat lane's parts, drawn as
// its frames draw them), the way out with its cap while it is taught, the site's switch, the plot's ghost
const SIGHT = { kind: 'sight', at: [0.5, 0.5] };
const NOSE = { kind: 'nose', at: [0.56, 0.44], words: STAR, figure: '5.6k' };
const OUT = { kind: 'out', at: [0.975, 0.04], cap: 'Esc', taught: true };
const SWITCH = { kind: 'switch', words: 'Classic site' };
const GHOST = { kind: 'ghost', flank: 'left' };
const REST = [SIGHT, NOSE, OUT, SWITCH, GHOST];

const PROMPT = { kind: 'prompt', at: [0.5, 0.86], cap: 'J', verb: 'Jump', thing: STAR };
const calm = (id, parts, more = {}) => ({ id, round: '1a', depth: 'play', plate: 'flight-calm', today: 'flight-calm', parts, ...more });

// the news (§7.3): an arrival's two lines; something gained (the design's own example)
const ARRIVED = { kind: 'news', news: 'arrived', words: STAR, second: 'A star like the Sun, 3.65 parsecs from home' };
const GAINED = { kind: 'news', news: 'gained', words: '2 iron taken · hold 5 of 12' };
// the voice (§7.4): who speaks in the accent, their line, their face beside it when it is calm
const VOICE = { kind: 'voice', who: 'Earth control', words: 'You’re clear of the stations. The lanes are yours.', face: true };
// the law's stars (§7.2): the stars alone, top centre
const LAW = { kind: 'law', stars: 2, of: 5 };

// on foot (§9, §10), over the Hogwarts plate: a door's prompt and its mark, a talk, the gestures' wheel. The words of
// the talk, the door and the gestures are this page's, said on the frame: who speaks and what is said is the living
// cast's, the gestures the hands' table's
const FOOT = { plate: 'hogwarts', today: 'world-hogwarts', skin: 'hogwarts' };
const DOOR = { kind: 'mark', box: [0.78, 0.36, 0.98, 0.86] };
const TALK = { kind: 'talk', who: 'The keeper', words: 'Mind the step. The boats leave once the lanterns are lit.', answers: ['Where do the boats go?', 'I’ll walk up, thanks.', 'Who are you?'], focus: 0 };
const GESTURES = ['Wave', 'Bow', 'Point', 'Cheer', 'Clap', 'Shrug', 'Sit', 'Dance'];

export const FRAMES = [
  // ── round 1a: the calm screen, flying (§3.1, §3.2, §7), with round one's rulings (A1, A3, A4, A6) ──
  calm('calm-rest', REST),
  calm('calm-prompt', [...REST, PROMPT]),
  calm('calm-charging', [...REST, { ...PROMPT, ring: 0.5 }]),
  calm('calm-two-acts', [...REST, { ...PROMPT, second: { cap: 'R', verb: 'Scan' } }]),
  // (an act that cannot be done now: its cap an outline, the verb and the why at the ink: A3)
  { ...calm('calm-refused', [...REST, { kind: 'prompt', at: [0.5, 0.86], cap: 'E', verb: 'Dock', thing: 'Earth stations', why: 'too large for this bay' }]), round: '2' },
  calm('calm-news-arrived', [...REST, ARRIVED]),
  calm('calm-news-gained', [...REST, GAINED]),
  calm('calm-voice', [...REST, VOICE]),
  calm('calm-law', [...REST, LAW]),
  { ...calm('calm-worst', [...REST, { ...PROMPT, ring: 0.5, second: { cap: 'R', verb: 'Scan' } }, ARRIVED, VOICE, LAW]), round: '2' },

  // ── round 1b: the menu (§3.4 to §3.8, §4, §6); Ship, Arms and the Map redrawn in round two (A7 to A14) ──
  { ...cover('menu-ship', 'Ship', { kind: 'ship', focus: 1 }), round: '2' },
  { ...cover('menu-arms', 'Ship', { kind: 'arms', focus: 0 }), round: '2' },
  cover('menu-settings', 'Settings', { kind: 'settings', section: 'Graphics', focus: 'Render resolution' }),
  cover('menu-settings-refused', 'Settings', { kind: 'settings', section: 'Graphics', focus: 'Quality', pinned: true }),
  cover('menu-settings-hold', 'Settings', { kind: 'settings', section: 'Graphics', focus: 'Put this section back', hold: 0.6 }),
  // the map (A9): the chart with nothing asked; one sheet at the right, the list and then a place's card
  { ...cover('menu-map', 'Map', { kind: 'map', sheet: null }), round: '2' },
  { ...cover('menu-map-list', 'Map', { kind: 'map', sheet: 'list', picked: STAR }), round: '2', today: 'menu-map' },
  { ...cover('menu-map-picked', 'Map', { kind: 'map', sheet: 'card', picked: STAR }), round: '2', today: 'menu-map' },
  cover('menu-cargo', 'Cargo', { kind: 'cargo', focus: 0 }),
  cover('menu-site', 'Site', { kind: 'site', focus: 0 }),
  // the other tabs (§6.6): Online, a field, an act, who is here; Help, its rail and the controls for the hand in use
  { ...cover('menu-online', 'Online', { kind: 'online', focus: 1 }), round: '2' },
  { ...cover('menu-help', 'Help', { kind: 'help', focus: 0 }), round: '2' },
  // the HUD's scale at 1.25 beside 1: whether a controller in the hand starts at the larger
  { ...cover('menu-ship-scale125', 'Ship', { kind: 'ship', focus: 1 }), round: '2', scale: 1.25, today: 'menu-ship' },
  // a world held online: the cover at 0.90 with no defocus, the legend's last word “Live” (A7, A12)
  { ...cover('menu-settings-live', 'Settings', { kind: 'settings', section: 'Graphics', focus: 'Render resolution' }, { live: true }), round: '2', today: 'menu-settings' },

  // ── round 1c: the character (§3.8), the edge drawn twice (A14) ──
  ...['xwing', 'falcon', 'destroyer'].flatMap((skin) => [
    { ...cover(`character-${skin}-ship`, 'Ship', { kind: 'ship', focus: 1 }), round: skin === 'falcon' ? '2' : '1c', skin },
    { ...calm(`character-${skin}-calm`, [...REST, PROMPT]), round: '1c', skin },
  ]),
  { ...cover('character-hogwarts-world', 'Hogwarts', { kind: 'world', focus: 0 }, { tabs: TABS.world('Hogwarts'), head: { title: 'Hogwarts', note: 'The grounds · 3 students here' }, plate: 'hogwarts', today: 'world-hogwarts' }), round: '2', skin: 'hogwarts' },

  // ── round 1d: a tablet by touch, 1180 × 820 and 820 × 1180 (§4.9, §7.5; one Back: A16) ──
  ...['1180x820', '820x1180'].flatMap((size) => [
    { ...calm(`tablet-calm-${size}`, [...REST, PROMPT]), round: '1d', size, hands: ['touch'] },
    { ...cover(`tablet-settings-${size}`, 'Settings', { kind: 'settings', section: 'Graphics', focus: 'Render resolution' }), round: size === '820x1180' ? '2' : '1d', size, hands: ['touch'] },
  ]),
  { ...cover('tablet-settings-rail-820x1180', 'Settings', { kind: 'settings', section: 'Graphics', level: 'rail' }), round: '2', size: '820x1180', hands: ['touch'] },

  // ── round two: on foot (§9, §10) ──
  { id: 'foot-door', round: '2', depth: 'play', ...FOOT, parts: [DOOR, { kind: 'prompt', at: [0.5, 0.86], cap: 'E', verb: 'Go in', thing: 'The waiting room' }, OUT, SWITCH] },
  { id: 'foot-talk', round: '2', depth: 'play', ...FOOT, parts: [TALK, OUT, SWITCH] },
  { id: 'foot-wheel', round: '2', depth: 'play', ...FOOT, parts: [{ kind: 'wheel', items: GESTURES, lean: 2 }, OUT, SWITCH], hands: ['keys', 'letters', 'touch'] },
  // ── a sheet at a side (§3.4, §10.4; the guide, §4.1) ──
  { id: 'sheet-todo', round: '2', depth: 'sheet', ...FOOT, sheet: { kind: 'todo', title: 'Things to do' }, legend: [{ verb: 'back', words: 'Back' }, { verb: 'confirm', words: 'Track' }] },
  { id: 'sheet-guide', round: '2', depth: 'sheet', ...FOOT, sheet: { kind: 'guide', title: 'Controls' }, legend: [{ verb: 'back', words: 'Back' }] },
  // ── a dialog (§5, §11): the first question of how to look round (dress.js's lookActs); the world gate's card ──
  { id: 'dialog-look', round: '2', depth: 'cover', plate: 'flight-calm', today: 'flight-calm', dialog: { title: 'Look round', line: 'Pick a place and the camera takes you there', answers: [['M', 'Nav map'], ['H', 'Pick a ship'], ['Esc', 'Back']], focus: 0 }, tabs: [], legend: [] },
  { id: 'dialog-gate', round: '2', depth: 'cover', ...FOOT, dialog: { title: 'Hogwarts', line: 'It’s a big download. You’re seeing the light version until it loads.', answers: [['Enter', 'Load the world'], ['Esc', 'Stay with the light version']], focus: 1 }, tabs: [], legend: [] },
  // ── a way between places (§11): the place's name, its line, a meter that moves as the load does, a skip by a hold ──
  { id: 'between-load', round: '2', depth: 'between', plate: 'map-chart', today: 'flight-calm', skin: 'hogwarts', between: { title: 'Hogwarts', line: 'The grounds, by night', meter: 0.42, skip: 'Space' } },
  // ── teaching (§9.3): one at a time, in the prompt's shape, where the prompt stands ──
  ...[
    { caps: ['W', 'S'], verb: 'Throttle', thing: null },
    { caps: null, verb: 'Move the mouse', thing: 'steer the nose' },
    { caps: ['V'], verb: 'Change view', thing: null },
  ].map((t, i) => ({ ...calm(`teach-${i + 1}`, [SIGHT, NOSE, OUT, SWITCH, GHOST, { kind: 'teach', at: [0.5, 0.86], ...t, step: i + 1, of: 3 }]), round: '2' })),
  // ── 3,840 × 2,160 ──
  { ...calm('calm-rest-4k', REST), round: '2', size: '3840x2160', hands: ['keys'], today: 'flight-calm' },
  { ...cover('menu-ship-4k', 'Ship', { kind: 'ship', focus: 1 }), round: '2', size: '3840x2160', hands: ['keys'], today: 'menu-ship' },
];

// the strips in motion (§3.9): each change at six times after its cause, and again with motion reduced (a cut)
export const STRIP = [0, 50, 100, 150, 250, 400];
export const STRIPS = Object.freeze({
  'cover-opening': { frame: 'menu-ship', what: 'cover', ms: 150 },
  'focus-down': { frame: 'menu-settings', what: 'focus', ms: 0 },
  'tab-changing': { frame: 'menu-settings', what: 'body', ms: 120 },
  'news-coming': { frame: 'calm-news-arrived', what: 'news', ms: 150 },
  'news-going': { frame: 'calm-news-arrived', what: 'news', ms: 400, out: true },
  'prompt-coming': { frame: 'calm-prompt', what: 'prompt', ms: 150 },
  'prompt-going': { frame: 'calm-prompt', what: 'prompt', ms: 400, out: true },
});
// how far a change is at a time: opacity from 0 to 1 over its length (ease-out), a cut with motion reduced or at 0 ms
export const shown = (t, { ms, out = false }, reduced = false) => {
  const k = reduced || ms === 0 ? (t > 0 ? 1 : 0) : Math.min(1, t / ms);
  const e = 1 - (1 - k) ** 2;
  return out ? 1 - e : e;
};

function cover(id, open, body, more = {}) {
  return {
    id,
    round: '1b',
    depth: 'cover',
    plate: 'flight-calm',
    today: `menu-${open.toLowerCase()}`,
    tabs: TABS.flying,
    open,
    // the head (§6.2): where you are and who with, as a title and a note
    head: { title: STAR, note: 'Flying alone · online off' },
    body,
    // the legend (§4.4): Back first, at most four acts; whether the world is held is one word at its end
    legend: legendOf(body),
    // the legend's last word only while the world goes on (A12)
    held: more.live ? 'Live' : null,
    ...more,
  };
}

// the legend for a body: Back first, then what confirm does here, then the row's other act where it has one
export function legendOf(body) {
  const acts = [{ verb: 'back', words: 'Back' }];
  if (body.kind === 'settings' && body.level !== 'rail') {
    acts.push({ verb: 'confirm', words: body.focus === 'Put this section back' ? 'Hold to put back' : 'Change' });
    acts.push({ verb: 'other', words: 'As it came' });
  } else if (body.kind === 'map') {
    acts.push({ verb: 'confirm', words: 'Go' }, { verb: 'other', words: 'List' });
  } else if (body.kind === 'cargo') {
    acts.push({ verb: 'confirm', words: 'Take' }, { verb: 'other', words: 'Fly there' });
  } else acts.push({ verb: 'confirm', words: 'Open' });
  return acts;
}

// one frame, by its name, for a hand and a skin
export const frameOf = (id, { hand = 'keys', skin = null } = {}) => {
  const f = FRAMES.find((x) => x.id === id);
  if (!f) return null;
  const s = skin ?? f.skin ?? 'xwing';
  if (!SKINS[s]) return null;
  return { ...f, hand, skin: s, look: SKINS[s] };
};

// ── the frame's own count, from its table (the census reads the drawn screen; this reads what the frame says) ──
const wordsIn = (text) => (text ? String(text).split(/\s+/).filter((w) => /\p{L}/u.test(w)).length : 0);

// what a calm frame shows, counted: words over the picture (a voice's lines let off), caps, sizes and colours
export function census(frame) {
  const c = { words: 0, caps: 0, sizes: new Set(), colours: new Set(['ink']), lines: { prompt: false, news: false, voice: false }, controls: 0 };
  const touch = frame.hand === 'touch';
  for (const p of frame.parts ?? []) {
    if (p.kind === 'nose' || p.kind === 'switch') (c.words += wordsIn(p.words), c.sizes.add('label'));
    if (p.kind === 'out') {
      if (!touch && p.taught) c.caps += 1;
      c.controls += 1;
    }
    if (p.kind === 'switch') c.controls += 1;
    if (p.kind === 'prompt') {
      c.lines.prompt = true;
      c.words += wordsIn(p.verb) + wordsIn(p.thing) + wordsIn(p.why);
      if (!touch) c.caps += 1 + (p.second ? 1 : 0);
      c.words += wordsIn(p.second?.verb);
      c.sizes.add('prompt');
      if (p.second) c.sizes.add('label');
      if (p.ring != null) c.colours.add('accent');
      if (touch) c.controls += 1 + (p.second ? 1 : 0);
    }
    if (p.kind === 'news') {
      c.lines.news = true;
      c.words += wordsIn(p.words) + wordsIn(p.second);
      c.sizes.add('prompt');
      if (p.second) c.sizes.add('label');
      if (p.news === 'gained') c.colours.add('friend');
    }
    if (p.kind === 'voice') {
      c.lines.voice = true;
      c.sizes.add('label').add('prompt');
      c.colours.add('accent');
    }
    if (p.kind === 'law') c.colours.add('warn');
  }
  return { ...c, sizes: [...c.sizes], colours: [...c.colours] };
}

// what the calm screen's budget allows for the lines a frame shows: at rest, and each line's more on top
export function allowance(lines) {
  const a = { ...CALM.rest };
  for (const k of ['prompt', 'news', 'voice']) {
    if (!lines[k]) continue;
    a.cover += CALM[k].cover - CALM.rest.cover;
    a.words += CALM[k].words;
    a.caps += CALM[k].caps;
  }
  a.cover = Math.round(a.cover * 1e4) / 1e4;
  return a;
}

// what a calm frame's count has over its allowance, as lines; nothing when it holds. By touch: the controls, at most 8
export function overBudget(c, hand = 'keys') {
  const a = allowance(c.lines);
  const over = [];
  const n = (k, v, max) => v > max && over.push(`${k} ${v} > ${max}`);
  n('words', c.words, a.words);
  if (hand !== 'touch') n('caps', c.caps, a.caps);
  n('sizes', c.sizes.length, a.sizes);
  n('colours', c.colours.length, a.colours);
  if (hand === 'touch') n('touch', c.controls, TOUCH);
  return over;
}

// a cover's own rules from its table: seven tabs at most, a legend of four acts at most, Back first
export function coverOver(frame) {
  const over = [];
  if (frame.tabs.length > COVER.tabs) over.push(`tabs ${frame.tabs.length} > ${COVER.tabs}`);
  if (frame.legend.length > COVER.legend) over.push(`legend ${frame.legend.length} > ${COVER.legend}`);
  if (frame.legend[0]?.verb !== 'back') over.push('legend: Back is not first');
  return over;
}

export { LINE_WORD, STAR };
