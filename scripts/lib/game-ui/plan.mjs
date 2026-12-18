// What scripts/game-ui-shots.mjs is asked to do: its arguments, the surfaces (a sheet of the audit each) and their
// states in the order they are shot, the hands each size is shot by, the clock a strip of motion is stepped on, and
// the names of what it writes. Pure, tested in plan.test.mjs. The sizes, the census’s table and the sheet are the
// combat UI runner’s (scripts/lib/combat-ui/plan.mjs), reused, not copied.
//
//   parseArgs(argv, env) → { surfaces, sizes, hands, quality, out, port, tag, serve, only, motion, patience }
//   handsFor(size, hands) → the hands a size is shot by: a tablet by touch alone, a desk by the hands asked
//   stripTimes(lasts)     → the clock a strip is shot on, in ms after the cause: STRIP, then a thing that lasts’ last
//                           frame and the frame after
//   shotName({ surface, n, state, size, quality, hands, tag?, frame?, reduced?, plate? }) → its path under OUT
//   planned(surface, state) → whether the plan has the state (a driver shoots only what the plan names)
import { sizeOf } from '../combat-ui/plan.mjs';

export { sizeOf };

// a strip of motion: frames this many ms after the cause (the brief: 0, 50, 100, 150, 250, 400)
export const STRIP = [0, 50, 100, 150, 250, 400];
// one frame of a 60 Hz clock: the frame after a thing that lasts has gone
export const FRAME_MS = 1000 / 60;
export const HANDS = ['keys', 'pad'];

const st = (id, what, more = {}) => ({ id, what, ...more });

// the surfaces, most seen first, a sheet of the audit each (the brief on #3001, 7800576117)
export const SURFACES = [
  {
    id: 'esc-menu',
    sheet: 1,
    what: 'the Esc menu on the universe map and in the galaxy (src/runtime/hud/PauseMenu.jsx, src/components/universe/menu/FlightMenu.jsx)',
    states: [
      st('chip', 'shut: the Esc chip at rest'),
      st('open', 'opened by Esc, on its first tab'),
      st('tab-<tab>-loading', 'each tab in the moment after the press, while its body is still coming', { each: 'tab' }),
      st('tab-<tab>', 'each tab once its body has loaded', { each: 'tab' }),
      st('ship-<page>', 'the Ship tab’s seven pages', { each: 'ship page' }),
      st('cargo-empty', 'Cargo with an empty hold'),
      st('cargo-full', 'Cargo with cargo aboard'),
      st('cargo-order', 'Cargo with an order taken'),
      st('map-picked', 'the Map tab with a place picked'),
      st('map-drive', 'the Map tab with a drive picked'),
      st('map-course', 'the Map tab with a course set'),
      st('settings-<section>', 'every section of Settings, scrolled to', { each: 'settings section' }),
      st('help-open', 'Help with a question open'),
      st('key-<key>', 'opened by its own keys (I, O, M, H, C, 1 to 7)', { each: 'key' }),
      st('dress-<ship>', 'each ship’s dress on the first tab (menu/dresses.css)', { each: 'dress' }),
      st('skin', 'with a world’s skin on (hudSkin.js, data-hud-skin)'),
      st('galaxy-open', 'the same menu in the galaxy (#/galaxy/tatooine)'),
      st('motion-open', 'a strip: the menu opening', { strip: true }),
      st('motion-tab', 'a strip: a tab changing', { strip: true }),
      st('motion-close', 'a strip: the menu closing', { strip: true }),
    ],
  },
  {
    id: 'notices',
    sheet: 2,
    what: 'the settings, the guide, the command palette and notices',
    states: [
      st('settings-home-<section>', 'the settings sheet from the Classic header’s gear, each section', { each: 'settings section' }),
      st('settings-palette', 'the settings sheet opened from the palette'),
      st('flight-settings', 'the corner panel FlightSettings.jsx, where it still shows'),
      st('guide-<where>-<tab>', 'the guide on the map, on foot, in a world and on a Classic page, its three tabs', { each: 'place and tab' }),
      st('palette-<where>-<empty|query>', 'the command palette on the map, in a world and on a Classic page, empty and with a query', { each: 'place' }),
      st('toast-<kind>', 'a toast of each kind the site has', { each: 'kind' }),
      st('motion-toast', 'a strip: a toast coming and going', { strip: true, lasts: true }),
    ],
  },
  {
    id: 'ways-in',
    sheet: 3,
    what: 'the way in and the ways between places',
    states: [
      st('launch-<step>', 'the launch at / with no tp-intro: welcome, the quick tour, the crawl, the cockpit and its pick, the arrival', { each: 'step' }),
      st('start-choice', 'StartChoice'),
      st('loading-<pc>', 'the map’s loading page at three points of its progress', { each: 'point' }),
      st('world-veil', 'a world’s LoadingVeil, with the world gate’s ask carried in it'),
      st('gate-<card|pill|unfit>', 'the world gate’s card, its pill and the unfit card', { each: 'state' }),
      st('jump-cover', 'a jump’s cover'),
      st('portal-cover', 'a portal’s cover'),
      st('cutscene', 'a cutscene’s letterbox and its skip prompt'),
      st('view-way-<to>', 'the view switch’s veil both ways', { each: 'way' }),
      st('phone-<size>-<route>', 'phones, for the record: the Classic site and the bigger-screen sheet', { each: 'phone and route' }),
      st('motion-view-way', 'a strip: the view switch’s veil', { strip: true, lasts: true }),
      st('motion-loading', 'a strip: the loading page giving way to the map', { strip: true }),
    ],
  },
  {
    id: 'flying',
    sheet: 4,
    what: 'flying when nothing is after you, on the universe map and in the galaxy',
    states: [
      st('rest', 'at rest with nothing aimed'),
      st('prompt-<state>', 'every state of the prompt line placePrompt chooses, shot or absent', { each: 'prompt' }),
      st('motion-prompt', 'a strip: a prompt coming and going', { strip: true, lasts: true }),
    ],
  },
  {
    id: 'on-foot',
    sheet: 5,
    what: 'on foot aboard your own ship (FootHint, its prompts, the gestures, a talk, ShipLift, GroundMenu)',
    states: [
      st('foot-hint', 'the keys’ line'),
      st('ground-menu-<tab>', 'Esc on foot, each tab', { each: 'tab' }),
    ],
  },
  {
    id: 'kit',
    sheet: 6,
    what: 'the sheet’s kit drawn by its own code (src/runtime/hud/menu/, its preview scripts/preview/game-ui-kit/), a skin each, a controller by each family; held to §3.11’s lines for a cover and a sheet at a side',
    states: [
      st('parts-<skin>', 'every part alone', { each: 'skin' }),
      st('sheet-<skin>', 'a sheet at a side: things to do, the first row in focus', { each: 'skin' }),
      st('dialog-<skin>', 'the dialog, the safe answer in focus', { each: 'skin' }),
      st('settings-<skin>', 'a cover: Settings, Graphics, a row in focus, the world going on', { each: 'skin' }),
      st('ship-<skin>', 'a cover: the Ship tab’s rows without her picture', { each: 'skin' }),
    ],
  },
  {
    id: 'calm',
    sheet: 7,
    what: 'the calm screen’s parts drawn by their own code (src/runtime/hud/calm/, its preview scripts/preview/game-ui-calm/), every part alone and the frames’ own screens rebuilt from them; held to §3.11’s lines for the calm screen, a talk and a wheel held',
    states: [
      st('parts-<skin>', 'every part alone', { each: 'skin' }),
      st('rest-<skin>', 'calm at rest: the sight, what the nose is on, the way out', { each: 'skin' }),
      st('prompt-<skin>', 'a prompt and a second act', { each: 'skin' }),
      st('worst-<skin>', 'the worst case: a voice, the news, a prompt held', { each: 'skin' }),
      st('refused-<skin>', 'a refused act with its why', { each: 'skin' }),
      st('door-<skin>', 'on foot: a door, its mark, the tracker’s line', { each: 'skin' }),
      st('talk-<skin>', 'a talk, three answers', { each: 'skin' }),
      st('wheel-<skin>', 'the gestures’ wheel held, leaned to one', { each: 'skin' }),
      st('lesson-<skin>', 'a lesson of two caps', { each: 'skin' }),
    ],
  },
];

export function parseArgs(argv, env = {}) {
  const a = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) a[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
  const list = (v, d) => String(v ?? d).split(',').map((s) => s.trim()).filter(Boolean);
  const ids = SURFACES.map((s) => s.id);
  const surfaces = list(a.surfaces === true ? undefined : a.surfaces, ids.join(','));
  const unknown = surfaces.filter((s) => !ids.includes(s));
  if (unknown.length) throw new Error(`no such surface: ${unknown.join(', ')} (there are ${ids.join(', ')})`);
  const sizes = list(a.sizes === true ? undefined : a.sizes, '1920x1080');
  sizes.forEach(sizeOf);
  const hands = list(a.hands === true ? undefined : a.hands, 'keys');
  const badHand = hands.filter((h) => !HANDS.includes(h));
  if (badHand.length) throw new Error(`no such hand: ${badHand.join(', ')} (a desk is shot by ${HANDS.join(', ')}; a tablet by touch, from its size)`);
  return {
    surfaces,
    sizes,
    hands,
    quality: list(a.quality === true ? undefined : a.quality, 'low'),
    // (on the owner’s desktop the proof runner says where pictures go, OUT)
    out: String(env.OUT ?? (a.out === true ? undefined : a.out) ?? 'lab/game-ui-shots'),
    port: Number(a.port ?? env.PORT ?? 5173),
    tag: a.tag && a.tag !== true ? String(a.tag) : null,
    serve: a.serve === true || a.serve === 'true',
    only: a.only && a.only !== true ? list(a.only, '') : [],
    // the strips of motion: on by default, --motion off for stills alone
    motion: a.motion !== 'off',
    patience: Number(a.patience ?? 1),
  };
}

export function handsFor(size, hands = ['keys']) {
  return sizeOf(size).touch ? ['touch'] : hands;
}

export function stripTimes(lasts = 0) {
  if (!lasts) return [...STRIP];
  const end = Math.round(lasts);
  return [...new Set([...STRIP.filter((t) => t < end), end, Math.round(end + FRAME_MS)])].sort((x, y) => x - y);
}

export function shotName({ surface, n, state, size, quality, hands, tag = null, frame = null, reduced = false, plate = false }) {
  const bits = [String(n).padStart(3, '0'), state, size, quality, hands === 'touch' ? null : hands, frame == null ? null : `t${String(frame).padStart(4, '0')}`, reduced ? 'reduced' : null, tag, plate ? 'plate' : null].filter(Boolean);
  return `${surface}/${bits.join('-')}.png`;
}

export function planned(surface, state) {
  const s = SURFACES.find((x) => x.id === surface);
  if (!s) return false;
  return s.states.some((t) => {
    if (!t.id.includes('<')) return t.id === state;
    const head = t.id.slice(0, t.id.indexOf('<'));
    return state.startsWith(head) && state.length > head.length;
  });
}
