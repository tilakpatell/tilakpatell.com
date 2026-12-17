// The game UI design's frames and the clutter budget they are held to (the design, §3.11): no browser, no network.
import { describe, expect, it } from 'vitest';
import { CALM, EDGES, FRAMES, STRIP, STRIPS, shown, HANDS, SECTIONS, SKINS, TABS, allowance, capFor, census, coverOver, frameOf, legendOf, overBudget } from './frames.mjs';

describe('the frames', () => {
  it('has every frame of round one the brief names, each once', () => {
    const ids = FRAMES.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['calm-rest', 'calm-prompt', 'calm-charging', 'calm-two-acts', 'calm-refused', 'calm-news-arrived', 'calm-news-gained', 'calm-voice', 'calm-law', 'calm-worst']) expect(ids).toContain(id);
    for (const id of ['menu-ship', 'menu-arms', 'menu-settings', 'menu-settings-refused', 'menu-settings-hold', 'menu-map', 'menu-cargo', 'menu-site']) expect(ids).toContain(id);
    for (const s of ['xwing', 'falcon', 'destroyer']) for (const k of ['ship', 'calm']) expect(ids).toContain(`character-${s}-${k}`);
    expect(ids).toContain('character-hogwarts-world');
    for (const size of ['1180x820', '820x1180']) for (const k of ['calm', 'settings']) expect(ids).toContain(`tablet-${k}-${size}`);
    expect(ids).toContain('tablet-settings-rail-820x1180');
    for (const f of FRAMES) expect(['1a', '1b', '1c', '1d', '2']).toContain(f.round);
  });

  it('reads a frame by its name, a hand and a skin', () => {
    expect(frameOf('calm-rest').skin).toBe('xwing');
    expect(frameOf('calm-rest', { skin: 'falcon' }).look.accent).toBe('#ffb347');
    expect(frameOf('character-hogwarts-world').look.edge).toBe('notched');
    expect(frameOf('nothing')).toBe(null);
    expect(frameOf('calm-rest', { skin: 'nobody' })).toBe(null);
  });

  it('keeps the site’s own words: the settings’ sections, the tabs in today’s order, the guns', () => {
    expect(SECTIONS).toHaveLength(8);
    expect(TABS.flying).toEqual(['Ship', 'Cargo', 'Map', 'Online', 'Settings', 'Help', 'Site']);
    expect(TABS.world('Hogwarts')[0]).toBe('Hogwarts');
    expect(SKINS.falcon.guns).toEqual(['Quad lasers', 'Flak burst', 'Concussion missiles']);
  });
});

describe('round two', () => {
  it('has the brief’s list and the redraws the judgement names', () => {
    const ids = FRAMES.map((f) => f.id);
    for (const id of ['foot-door', 'foot-talk', 'foot-wheel', 'sheet-todo', 'sheet-guide', 'dialog-look', 'dialog-gate', 'between-load', 'teach-1', 'teach-2', 'teach-3', 'menu-online', 'menu-help', 'calm-rest-4k', 'menu-ship-4k', 'menu-ship-scale125', 'menu-map-list', 'menu-map-picked']) expect(ids).toContain(id);
    for (const id of ['menu-ship', 'menu-arms', 'menu-map', 'character-falcon-ship', 'character-hogwarts-world', 'tablet-settings-820x1180', 'calm-worst']) expect(FRAMES.find((f) => f.id === id).round).toBe('2');
  });

  it('shows the legend’s last word only while the world goes on (A12)', () => {
    expect(FRAMES.find((f) => f.id === 'menu-ship').held).toBe(null);
    expect(FRAMES.find((f) => f.id === 'menu-settings-live').held).toBe('Live');
  });

  it('holds a world’s own tab to seven rows in its window (A15)', () => {
    expect(FRAMES.find((f) => f.id === 'character-hogwarts-world').tabs).toHaveLength(7);
  });

  it('steps each strip at the six times, and cuts with motion reduced', () => {
    expect(STRIP).toEqual([0, 50, 100, 150, 250, 400]);
    for (const s of Object.values(STRIPS)) expect(FRAMES.map((f) => f.id)).toContain(s.frame);
    expect(shown(0, { ms: 150 })).toBe(0);
    expect(shown(150, { ms: 150 })).toBe(1);
    expect(shown(400, { ms: 150 })).toBe(1);
    expect(shown(50, { ms: 150 })).toBeCloseTo(1 - (2 / 3) ** 2);
    expect(shown(400, { ms: 400, out: true })).toBe(0);
    expect(shown(50, { ms: 150 }, true)).toBe(1);
    expect(shown(0, { ms: 150 }, true)).toBe(0);
    expect(shown(50, { ms: 400, out: true }, true)).toBe(0);
  });
});

describe('the character', () => {
  it('gives each skin and world five things and no more, its accent from skins.css on main', () => {
    for (const s of Object.values(SKINS)) expect(Object.keys(s).filter((k) => !['name', 'guns'].includes(k)).sort()).toEqual(['accent', 'cap', 'edge', 'face', 'title']);
    expect(Object.fromEntries(Object.entries(SKINS).map(([k, v]) => [k, v.accent]))).toEqual({ xwing: '#7fb2ff', falcon: '#ffb347', destroyer: '#ff3b3b', hogwarts: '#f6c343' });
  });

  it('takes each edge from the closed list of five, and no two skins the same', () => {
    expect(Object.keys(EDGES)).toEqual(['plain', 'ticked', 'notched', 'stencilled', 'doubled']);
    const edges = Object.values(SKINS).map((s) => s.edge);
    for (const e of edges) expect(Object.keys(EDGES)).toContain(e);
    expect(new Set(edges).size).toBe(edges.length);
  });
});

describe('the hands', () => {
  it('gives each verb a cap by the hand in use, and none by touch', () => {
    expect(HANDS).toEqual(['keys', 'letters', 'shapes', 'diamond', 'touch']);
    expect(capFor('back')).toBe('Esc');
    expect(capFor('back', 'letters')).toBe('B');
    expect(capFor('back', 'shapes')).toBe('○');
    expect(capFor('confirm', 'diamond')).toBe('◆s');
    expect(capFor('back', 'touch')).toBe(null);
  });

  it('puts Back first in every legend, with four acts at most', () => {
    for (const body of [{ kind: 'ship' }, { kind: 'settings', focus: 'Quality' }, { kind: 'settings', level: 'rail' }, { kind: 'map' }, { kind: 'cargo' }]) {
      const l = legendOf(body);
      expect(l[0]).toEqual({ verb: 'back', words: 'Back' });
      expect(l.length).toBeLessThanOrEqual(4);
    }
  });

  it('holds every cover to seven tabs and a legend of four', () => {
    for (const f of FRAMES.filter((x) => x.depth === 'cover' && !x.dialog)) expect({ id: f.id, over: coverOver(f) }).toEqual({ id: f.id, over: [] });
    expect(coverOver({ tabs: Array(8).fill('x'), legend: [{ verb: 'confirm' }] })).toEqual(['tabs 8 > 7', 'legend: Back is not first']);
  });
});

describe('the count', () => {
  it('counts the calm screen at rest: what the nose is on, the switch, the way out’s cap', () => {
    const c = census(frameOf('calm-rest'));
    expect(c.words).toBe(4); // (Tau Ceti, Classic site)
    expect(c.caps).toBe(1);
    expect(c.sizes).toEqual(['label']);
    expect(c.lines).toEqual({ prompt: false, news: false, voice: false });
  });

  it('adds each line’s allowance on top of the screen at rest', () => {
    expect(allowance({ prompt: false, news: false, voice: false })).toEqual(CALM.rest);
    expect(allowance({ prompt: true, news: false, voice: false })).toMatchObject({ words: 13, caps: 3, cover: 0.025 });
    expect(allowance({ prompt: true, news: true, voice: true })).toMatchObject({ words: 31, caps: 4, cover: 0.055 });
  });

  it('lets a voice’s lines off the words, as the fight does', () => {
    const c = census(frameOf('calm-voice'));
    expect(c.words).toBe(4);
    expect(c.colours).toContain('accent');
  });

  it('counts by touch no caps, and the controls apart', () => {
    const c = census(frameOf('calm-prompt', { hand: 'touch' }));
    expect(c.caps).toBe(0);
    expect(c.controls).toBe(3); // (the way out, the switch, the prompt's own button)
  });

  it('holds every calm frame, by keys and by touch, to the budget', () => {
    for (const f of FRAMES.filter((x) => x.depth === 'play')) {
      for (const hand of f.hands ?? ['keys', 'touch']) {
        const over = overBudget(census(frameOf(f.id, { hand })), hand);
        expect({ id: f.id, hand, over }).toEqual({ id: f.id, hand, over: [] });
      }
    }
  });

  it('says what is over', () => {
    expect(overBudget({ words: 9, caps: 2, sizes: ['label', 'prompt', 'title'], colours: ['a', 'b', 'c', 'd', 'e'], lines: { prompt: false, news: false, voice: false }, controls: 0 })).toEqual(['words 9 > 6', 'caps 2 > 1', 'sizes 3 > 2', 'colours 5 > 4']);
  });
});
