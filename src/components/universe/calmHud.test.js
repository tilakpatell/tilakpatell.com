import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { FLIGHT_LESSONS, adaptLegend, deriveWhere, earnToNews, handOf, holdNews, lessonIdForCode, lessonsForHand, promptFromDom, readLearnt, trimNews, writeLearnt } from './calmHud';
import { LINE_MAX, queue, step, tell } from '../../runtime/hud/calm/news.js';
import { PROMPT_WORDS } from '../../runtime/hud/calm/prompt.js';
import { teaching } from '../../runtime/hud/calm/teach.js';
import UniverseCalm from './UniverseCalm.jsx';

describe('deriveWhere (where.js integration)', () => {
  it('derives every ground state and reading cleanly', () => {
    expect(deriveWhere({ on: true })).toEqual({ state: { now: 'cruise', under: 'cruise' }, reading: 'play' });
    expect(deriveWhere({ on: true, aim: { id: 'home' } })).toEqual({ state: { now: 'bound', under: 'bound' }, reading: 'play' });
    expect(deriveWhere({ on: true, landable: 'earth' })).toEqual({ state: { now: 'parked', under: 'parked' }, reading: 'play' });
    expect(deriveWhere({ on: true, homeBay: { stage: 'in' } })).toEqual({ state: { now: 'docking', under: 'docking' }, reading: 'play' });
    expect(deriveWhere({ on: true, onFoot: true })).toEqual({ state: { now: 'afoot', under: 'afoot' }, reading: 'play' });
  });

  it('overlays between, cover, sheet and talk while preserving the ground underneath', () => {
    expect(deriveWhere({ on: false, onFoot: true })).toEqual({ state: { now: 'between', under: 'afoot' }, reading: 'between' });
    expect(deriveWhere({ on: true, covered: true, landable: 'home' })).toEqual({ state: { now: 'cover', under: 'parked' }, reading: 'cover' });
    expect(deriveWhere({ on: true, charting: true })).toEqual({ state: { now: 'cover', under: 'cruise' }, reading: 'cover' });
    expect(deriveWhere({ on: true, stall: { spot: 1 }, onFoot: true })).toEqual({ state: { now: 'sheet', under: 'afoot' }, reading: 'sheet' });
    expect(deriveWhere({ on: true, holoOpen: true, onFoot: true })).toEqual({ state: { now: 'sheet', under: 'afoot' }, reading: 'sheet' });
    expect(deriveWhere({ on: true, homeSay: { name: 'Tilak', line: 'Hi' }, onFoot: true })).toEqual({ state: { now: 'talk', under: 'afoot' }, reading: 'play' });
  });
});

describe('adaptive hand and legend mapping', () => {
  it('resolves keys, Xbox letters, DualSense shapes, generic diamond and touch', () => {
    expect(handOf({ touch: false, pad: false })).toBe('keys');
    expect(handOf({ touch: true, pad: true })).toBe('touch');
    expect(handOf({ touch: false, pad: true, gamepadId: 'Xbox Wireless Controller (045e)' })).toBe('letters');
    expect(handOf({ touch: false, pad: true, gamepadId: 'DualSense Wireless Controller (054c)' })).toBe('shapes');
    expect(handOf({ touch: false, pad: true, gamepadId: 'USB Gamepad' })).toBe('diamond');
  });

  it('adapts face legends across DualSense shapes, diamond places, keys and touch', () => {
    expect(adaptLegend('X', 'keys')).toBe('X');
    expect(adaptLegend('X', 'letters')).toBe('X');
    expect(adaptLegend('X', 'shapes')).toBe('square');
    expect(adaptLegend('A', 'shapes')).toBe('cross');
    expect(adaptLegend('X', 'diamond')).toBe('w');
    expect(adaptLegend('Y', 'diamond')).toBe('n');
    expect(adaptLegend('E', 'touch')).toBe('');
  });
});

describe('unified top-centre News formatters', () => {
  it('caps primary words at LINE_MAX and spills overflow into second line cleanly', () => {
    const long = trimNews('One two three four five six seven eight nine ten eleven');
    expect(long.words.split(/\s+/).length).toBeLessThanOrEqual(LINE_MAX);
    expect(long.second).toBe('ten eleven');
    expect(() => step(tell(queue(), { kind: 'site', words: long.words, second: long.second }, 0), 0)).not.toThrow();
  });

  it('formats hold changes into News items with Jettison act when full with goods', () => {
    const taken = holdNews({ count: '5/12', line: '+2 iron ore', level: 'ok', goods: true });
    expect(taken).toMatchObject({ kind: 'gained', key: 'hold', words: '2 iron ore taken · hold 5 of 12' });
    expect(() => tell(queue(), taken, 0)).not.toThrow();

    const near = holdNews({ count: '10/12', line: 'Room for 2 more', level: 'near', goods: true });
    expect(near).toMatchObject({ kind: 'changed', key: 'hold', words: 'Hold nearly full · hold 10 of 12', second: 'Room for 2 more' });
    expect(() => tell(queue(), near, 0)).not.toThrow();

    const full = holdNews({ count: '12/12', line: 'Hold full', level: 'full', goods: true });
    expect(full).toMatchObject({ kind: 'changed', key: 'hold', words: 'Hold full · hold 12 of 12', act: { cap: 'K', verb: 'Jettison' } });
    expect(() => tell(queue(), full, 0)).not.toThrow();
  });

  it('formats earn and level-up notes into News items', () => {
    const credits = earnToNews({ text: '+40 credits', level: false });
    expect(credits).toMatchObject({ kind: 'gained', key: 'earn', words: '+40 credits' });
    const lvl = earnToNews({ text: '+120 credits · Level 4 · Wingmate', level: true });
    expect(lvl).toMatchObject({ kind: 'changed', key: 'earn', words: '+120 credits', second: 'Level 4 · Wingmate' });
    expect(() => tell(queue(), lvl, 0)).not.toThrow();
  });
});

describe('promptFromDom', () => {
  it('routes data-note status lines into the top-centre News queue', () => {
    const res = promptFromDom({ text: 'Station short on fuel cells nearby', note: true });
    expect(res.kind).toBe('note');
    expect(res.news).toMatchObject({ kind: 'site', key: 'note', words: 'Station short on fuel cells nearby' });
  });

  it('builds valid calm/prompt models across keys, DualSense and touch, staying within PROMPT_WORDS', () => {
    const keys = promptFromDom({ text: 'Dock · Home', key: 'E', shown: 'E', hand: 'keys' });
    expect(keys.kind).toBe('prompt');
    expect(keys.prompt).toMatchObject({ cap: { kind: 'text', text: 'E' }, verb: 'Dock', thing: 'Home', touch: false });

    const ps = promptFromDom({ text: 'Dock · Home', key: 'E', shown: 'X', hand: 'shapes' });
    expect(ps.prompt.cap).toEqual({ kind: 'shape', shape: 'square' });

    const touch = promptFromDom({ text: 'Jump · Areneris', key: 'J', shown: 'J', hand: 'touch' });
    expect(touch.prompt).toMatchObject({ cap: null, verb: 'Jump', thing: 'Areneris', touch: true });

    const verbose = promptFromDom({ text: 'Take the whole salvage cargo pod aboard now · 4 units', key: 'E', shown: 'E', hand: 'keys' });
    expect(verbose.prompt.verb.split(/\s+/).length).toBeLessThanOrEqual(PROMPT_WORDS);
  });

  it('renders plain and spoken lines without a key cap', () => {
    const plain = promptFromDom({ text: 'Fly down into the air to enter Earth', plain: true });
    expect(plain).toEqual({ kind: 'plain', words: 'Fly down into the air to enter Earth', say: false });
  });
});

describe('progressive onboarding lessons and calm contrast', () => {
  it('maps flight keys to valid teach.js lessons and persists learnt ids safely', () => {
    expect(FLIGHT_LESSONS.map((l) => l.id)).toEqual(['throttle', 'fire', 'inside', 'chart']);
    expect(() => teaching(lessonsForHand('keys'))).not.toThrow();
    expect(lessonsForHand('shapes').find((l) => l.id === 'inside').caps).toEqual(['triangle']);
    expect(lessonIdForCode('KeyW')).toBe('throttle');
    expect(lessonIdForCode('KeyF')).toBe('fire');
    expect(lessonIdForCode('KeyL')).toBe('inside');
    expect(lessonIdForCode('KeyM')).toBe('chart');
    expect(lessonIdForCode('KeyQ')).toBeNull();

    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    writeLearnt(['throttle', 'chart'], storage);
    expect(readLearnt(storage)).toEqual(['throttle', 'chart']);
  });

  it('guarantees high-contrast white ink and flat Esc keycap on top-right calm controls in hud.css', () => {
    const css = readFileSync(new URL('./hud.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).toContain('color: rgb(245 248 255 / 0.92)');
    expect(css).toContain('border: 1px solid rgb(255 255 255 / 0.42)');
    expect(css).toContain('opacity: 0.92');
  });
});

describe('UniverseCalm SSR', () => {
  it('renders Calm root during play and hides completely under cover and between readings', async () => {
    const calmBarrel = await import('../../runtime/hud/calm/index.js');
    expect(calmBarrel.LESSON_MS).toBe(12000);
    expect(html(createElement(UniverseCalm, { ship: 'destroyer', skin: 'destroyer', reading: 'play' }))).toContain('class="hm-root hc-root"');
    expect(html(createElement(UniverseCalm, { ship: 'destroyer', skin: 'destroyer', reading: 'cover' }))).toBe('');
    expect(html(createElement(UniverseCalm, { ship: 'destroyer', skin: 'destroyer', reading: 'between' }))).toBe('');
  });
});
