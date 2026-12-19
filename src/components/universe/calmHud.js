// Pure rules wiring the calm screen kit (src/runtime/hud/calm/) and where.js into the universe map:
//   - deriveWhere(flags): maps live map/sheet/cover states onto where.js's closed twelve-state model
//   - handOf({ touch, pad, gamepadId }): resolves the active cap family (keys, letters, shapes, diamond, touch)
//   - adaptLegend(legend, hand): maps a key or Xbox cap legend to DualSense shapes or generic diamond places
//   - trimNews(words, second): fits dynamic notices to news.js's LINE_MAX (9 words) so tell() never throws
//   - holdNews({ count, line, level, goods }): turns cargo hold changes into top-centre News items
//   - earnToNews(said): turns earn/level notes into top-centre News items
//   - promptFromDom({ text, key, shown, plain, note, say, hand }): adapts scene.js's prompt snapshot to calm/prompt.js
// Pure: zero React, zero Three.js, zero DOM access. Tested in calmHud.test.js.

import { enter, readOf, start } from '../../runtime/hud/where.js';
import { LINE_MAX } from '../../runtime/hud/calm/news.js';
import { PROMPT_WORDS, promptOf } from '../../runtime/hud/calm/prompt.js';
import { padFamily } from '../../lib/input/caps.js';

const SPLIT = /\s+/;
const toWords = (s) => (s ? String(s).trim().split(SPLIT).filter(Boolean) : []);

export function deriveWhere({
  on = true,
  onFoot = false,
  homeBay = null,
  homeWay = null,
  capital = null,
  landable = null,
  hopping = false,
  aim = null,
  covered = false,
  charting = false,
  hangar = false,
  shipLift = null,
  stall = null,
  homeCard = null,
  settingsOpen = false,
  holoOpen = false,
  homeSay = null,
  at = null,
  docked = null,
} = {}) {
  const ground = onFoot
    ? 'afoot'
    : homeBay || homeWay
      ? 'docking'
      : capital || landable || at || docked
        ? 'parked'
        : hopping || aim
          ? 'bound'
          : 'cruise';
  let state = start(ground);
  const over = !on
    ? 'between'
    : covered || charting || hangar || shipLift
      ? 'cover'
      : stall || homeCard || settingsOpen || holoOpen
        ? 'sheet'
        : homeSay
          ? 'talk'
          : null;
  if (over) state = enter(state, over);
  return Object.freeze({ state, reading: readOf(state.now) });
}

export function handOf({ touch = false, pad = false, gamepadId = '' } = {}) {
  if (touch) return 'touch';
  if (!pad) return 'keys';
  const fam = padFamily(gamepadId);
  if (fam === 'playstation') return 'shapes';
  if (fam === 'xbox') return 'letters';
  return 'diamond';
}

const SHAPE_MAP = Object.freeze({ A: 'cross', B: 'circle', X: 'square', Y: 'triangle', '✕': 'cross', '○': 'circle', '□': 'square', '△': 'triangle' });
const DIAMOND_MAP = Object.freeze({ A: 's', B: 'e', X: 'w', Y: 'n' });

export function adaptLegend(legend, hand = 'keys') {
  if (hand === 'touch' || legend == null || legend === '') return '';
  const raw = String(legend).trim();
  if (hand === 'shapes') return SHAPE_MAP[raw] ?? raw;
  if (hand === 'diamond') return DIAMOND_MAP[raw] ?? raw;
  return raw;
}

export function trimNews(rawWords, rawSecond = null) {
  const main = toWords(rawWords);
  if (!main.length) return null;
  if (main.length <= LINE_MAX) {
    const second = rawSecond ? String(rawSecond).trim() : null;
    return Object.freeze({ words: main.join(' '), second: second || null });
  }
  const head = main.slice(0, LINE_MAX).join(' ');
  const tail = main.slice(LINE_MAX).join(' ');
  const second = rawSecond ? `${tail} · ${String(rawSecond).trim()}` : tail;
  return Object.freeze({ words: head, second });
}

const formatHoldCount = (count) => {
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(String(count ?? '').trim());
  return m ? `hold ${m[1]} of ${m[2]}` : String(count ?? '').trim();
};

export function holdNews({ count = '', line = '', level = 'ok', goods = false } = {}) {
  const hold = formatHoldCount(count);
  const cleanLine = String(line ?? '').trim();
  if (!hold && !cleanLine) return null;

  if (level === 'full') {
    const body = trimNews(hold ? `Hold full · ${hold}` : 'Hold full', cleanLine && cleanLine !== 'Hold full' ? cleanLine : null);
    if (!body) return null;
    return Object.freeze({
      kind: 'changed',
      key: 'hold',
      words: body.words,
      ...(body.second ? { second: body.second } : {}),
      ...(goods ? { act: Object.freeze({ cap: 'K', verb: 'Jettison' }) } : {}),
    });
  }

  if (level === 'near') {
    const body = trimNews(hold ? `Hold nearly full · ${hold}` : 'Hold nearly full', cleanLine || null);
    if (!body) return null;
    return Object.freeze({ kind: 'changed', key: 'hold', words: body.words, ...(body.second ? { second: body.second } : {}) });
  }

  if (cleanLine.startsWith('+')) {
    const taken = cleanLine.slice(1).trim();
    const body = trimNews(hold ? `${taken} taken · ${hold}` : `${taken} taken`);
    if (!body) return null;
    return Object.freeze({ kind: 'gained', key: 'hold', words: body.words, ...(body.second ? { second: body.second } : {}) });
  }

  if (cleanLine) {
    const body = trimNews(cleanLine, hold || null);
    if (!body) return null;
    return Object.freeze({ kind: 'gained', key: 'hold', words: body.words, ...(body.second ? { second: body.second } : {}) });
  }

  const body = trimNews(hold ? `Cargo · ${hold}` : '');
  return body ? Object.freeze({ kind: 'gained', key: 'hold', words: body.words }) : null;
}

export function earnToNews(said) {
  if (!said?.text) return null;
  const parts = String(said.text)
    .split(/\s*·\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return null;
  const main = parts[0];
  const rest = parts.length > 1 ? parts.slice(1).join(' · ') : null;
  const body = trimNews(main, rest);
  if (!body) return null;
  return Object.freeze({
    kind: said.level ? 'changed' : 'gained',
    key: 'earn',
    words: body.words,
    ...(body.second ? { second: body.second } : {}),
  });
}

export function promptFromDom({ text = '', key = '', shown = '', plain = false, note = false, say = false, hand = 'keys' } = {}) {
  const clean = String(text ?? '').trim();
  if (!clean) return null;

  if (note) {
    const body = trimNews(clean);
    return body ? Object.freeze({ kind: 'note', news: Object.freeze({ kind: 'site', key: 'note', words: body.words, ...(body.second ? { second: body.second } : {}) }) }) : null;
  }

  if (plain || say || !key) {
    return Object.freeze({ kind: 'plain', words: clean, say: Boolean(say) });
  }

  const parts = clean
    .split(/\s*·\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  let verb = parts[0] ?? clean;
  let thing = parts.length > 1 ? parts.slice(1).join(' · ') : null;

  // Enforce calm/prompt.js's PROMPT_WORDS (7) budget cleanly without ever throwing
  const vWords = toWords(verb);
  if (vWords.length >= PROMPT_WORDS) {
    verb = vWords.slice(0, PROMPT_WORDS).join(' ');
    thing = null;
  } else if (thing) {
    const room = PROMPT_WORDS - vWords.length;
    const tWords = toWords(thing);
    thing = tWords.length > room ? tWords.slice(0, room).join(' ') : tWords.join(' ');
  }

  const legend = adaptLegend(shown || key, hand);
  const prompt = promptOf({ act: { legend, verb, ...(thing ? { thing } : {}) }, hand });
  return Object.freeze({ kind: 'prompt', key, prompt });
}

// Progressive calm-flight teaching lessons (the game UI's design, §9.3): shown one at a time in calm
// flight when no interactive prompt stands, cleared permanently once used three times or after 12 s.
export const LEARN_KEY = 'tp-calm-learnt';
export const FLIGHT_LESSONS = Object.freeze([
  Object.freeze({ id: 'throttle', caps: Object.freeze(['W', 'S']), pad: Object.freeze(['LT', 'RT']), verb: 'Throttle', codes: Object.freeze(['KeyW', 'KeyS']) }),
  Object.freeze({ id: 'fire', caps: Object.freeze(['F']), pad: Object.freeze(['RT']), verb: 'Fire', thing: 'Lock', codes: Object.freeze(['KeyF', 'KeyT']) }),
  Object.freeze({ id: 'inside', caps: Object.freeze(['L']), pad: Object.freeze(['Y']), verb: 'Walk inside ship', codes: Object.freeze(['KeyL', 'KeyV']) }),
  Object.freeze({ id: 'chart', caps: Object.freeze(['M']), pad: Object.freeze(['View']), verb: 'Star chart', codes: Object.freeze(['KeyM']) }),
]);

const CODE_TO_LESSON = Object.freeze(
  Object.fromEntries(FLIGHT_LESSONS.flatMap((l) => l.codes.map((c) => [c, l.id]))),
);

export const lessonIdForCode = (code) => (typeof code === 'string' && Object.hasOwn(CODE_TO_LESSON, code) ? CODE_TO_LESSON[code] : null);

export function lessonsForHand(hand = 'keys') {
  const isPad = hand === 'letters' || hand === 'shapes' || hand === 'diamond';
  return FLIGHT_LESSONS.map((l) => {
    const raw = isPad ? l.pad : l.caps;
    const caps = raw.map((c) => adaptLegend(c, hand) || c);
    return Object.freeze({ id: l.id, caps: Object.freeze(caps), verb: l.verb, ...(l.thing ? { thing: l.thing } : {}) });
  });
}

export function readLearnt(storage = null) {
  try {
    const raw = storage?.getItem?.(LEARN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => FLIGHT_LESSONS.some((l) => l.id === id)) : [];
  } catch {
    return [];
  }
}

export function writeLearnt(learnt, storage = null) {
  try {
    storage?.setItem?.(LEARN_KEY, JSON.stringify(learnt));
  } catch {
    // ignore private / unavailable storage
  }
}
