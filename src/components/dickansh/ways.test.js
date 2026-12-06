import { describe, expect, it } from 'vitest';
import { KEY_ROWS, MENU_TABS, PARTY_PLACES, THINGS, actsFor, backOut, placeIdOf, wayTo } from './ways';
import { ACHIEVEMENTS } from './achievements';
import { MELA } from './melaplan';

describe('what Esc backs out of', () => {
  it('goes one step at a time: the sheet, the seat, the hall, the place, then the menu', () => {
    const at = { mode: 'universe', focus: 'talkies', walking: true, sat: 'Row A, seat 1', sheet: 'pc' };
    expect(backOut(at)).toBe('sheet');
    expect(backOut({ ...at, sheet: null })).toBe('stand');
    expect(backOut({ ...at, sheet: null, sat: null })).toBe('step-out');
    expect(backOut({ ...at, sheet: null, sat: null, walking: false })).toBe('island');
    expect(backOut({ mode: 'universe', focus: -1 })).toBe('menu');
  });

  it('opens the menu at the gate, and on the way through it', () => {
    expect(backOut({ mode: 'gate' })).toBe('menu');
    expect(backOut({ mode: 'warp', focus: 2 })).toBe('menu');
    expect(backOut()).toBe('menu');
  });
});

describe('the foot’s prompts', () => {
  const ids = (at) => actsFor(at).acts.map((a) => a.id);

  it('offers the portal at the gate, and nothing while crossing or under a sheet', () => {
    expect(ids({ mode: 'gate' })).toEqual(['hero', 'enter']);
    expect(ids({ mode: 'warp' })).toEqual([]);
    expect(ids({ mode: 'universe', focus: 'net', sheet: 'pc' })).toEqual([]);
  });

  it('offers a walk and the tour on the island, and each terrace’s own thing first', () => {
    expect(ids({ mode: 'universe' })).toEqual(['walk', 'next', 'party']);
    expect(ids({ mode: 'universe', focus: 3 })).toEqual(['prev', 'next']);
    expect(ids({ mode: 'universe', focus: 'talkies' })).toEqual(['walk', 'prev', 'next']);
    expect(ids({ mode: 'universe', focus: 'net' })).toEqual(['pc', 'walk', 'prev', 'next']);
    expect(ids({ mode: 'universe', focus: 'towels' })).toEqual(['walk', 'prev', 'next']);
  });

  it('keeps the computer in reach on its own floor, and the eyes where the hall’s panel is not', () => {
    expect(ids({ mode: 'universe', focus: 'net', walking: true, afoot: 'net' })).toEqual(['pc', 'eyes', 'step-out']);
    expect(ids({ mode: 'universe', focus: -1, walking: true, afoot: 'island' })).toEqual(['eyes', 'step-out']);
    expect(actsFor({ mode: 'universe', walking: true, afoot: 'island' }).acts.at(-1).verb).toBe('Step off');
    // (no key of a walker's feet is anything else's while on foot, but the computer's)
    const feet = ['W', 'A', 'S', 'D', 'Q', 'E', '←', '→', 'Shift', 'Space'];
    for (const afoot of ['island', 'talkies', 'towels', 'net']) for (const a of actsFor({ mode: 'universe', walking: true, afoot, offer: 'Row A, seat 1' }).acts) expect(feet, `${afoot} ${a.id}`).not.toContain(a.k);
  });

  it('offers a seat only where one is in reach, by its name, and the way up once sat', () => {
    expect(ids({ mode: 'universe', focus: 'talkies', walking: true })).toEqual(['step-out']);
    const near = actsFor({ mode: 'universe', focus: 'talkies', walking: true, offer: 'Row C, seat 4' });
    expect(near.acts[0]).toEqual({ id: 'sit', k: 'F', verb: 'Sit down', thing: 'Row C, seat 4' });
    const sat = actsFor({ mode: 'universe', focus: 'talkies', walking: true, sat: 'Row C, seat 4' });
    expect(sat.acts).toEqual([{ id: 'stand', k: 'F', verb: 'Get up' }]);
    expect(sat.sub).toContain('Row C, seat 4');
  });

  it('writes no keys in a line on touch', () => {
    for (const at of [{ walking: true }, { walking: true, afoot: 'island' }, { walking: true, sat: 'Row A, seat 2' }]) expect(actsFor({ mode: 'universe', focus: 'talkies', touch: true, ...at }).sub).not.toMatch(/Shift|W S|A D|click/);
  });

  it('says pinch, not scroll, on touch, at the gate and round the island', () => {
    for (const at of [{ mode: 'gate' }, { mode: 'universe' }]) {
      expect(actsFor({ ...at, touch: true }).sub).toMatch(/Pinch/);
      expect(actsFor({ ...at, touch: true }).sub).not.toMatch(/Scroll/);
      expect(actsFor(at).sub).toMatch(/Scroll/);
    }
  });

  it('gives every act a key and a verb, and every key row both its halves', () => {
    for (const at of [{ mode: 'gate' }, { mode: 'universe' }, { mode: 'universe', focus: 'talkies' }, { mode: 'universe', focus: 'talkies', walking: true, offer: 'Row A, seat 1' }])
      for (const a of actsFor(at).acts) {
        expect(a.k).toBeTruthy();
        expect(a.verb).toBeTruthy();
      }
    for (const group of KEY_ROWS) for (const row of group.rows) expect(row.every((s) => typeof s === 'string' && s)).toBe(true);
  });

  it('stands down while the party at Granby Ct has the screen', () => {
    expect(ids({ mode: 'hero' })).toEqual([]);
    expect(ids({ mode: 'party', walking: true })).toEqual([]);
  });
});

describe('the way anywhere, from the menu', () => {
  it('goes straight there where you already are', () => {
    expect(wayTo(3, 'universe')).toEqual({ now: 3 });
    expect(wayTo('talkies', 'universe')).toEqual({ now: 'talkies' });
    expect(wayTo('party:mela', 'party')).toEqual({ now: 'party:mela' });
    expect(wayTo('tiffin', 'party')).toEqual({ now: 'tiffin' });
  });

  it('goes through the portal from the gate, and the gazebo from the party, to the island', () => {
    expect(wayTo('net', 'gate')).toEqual({ first: 'enter', then: 'net' });
    expect(wayTo(0, 'party')).toEqual({ first: 'through', then: 0 });
    expect(wayTo('island', 'party')).toEqual({ first: 'through', then: 'island' });
  });

  it('goes to the party from the gate or the island, and on to the place asked for', () => {
    expect(wayTo('party', 'gate')).toEqual({ first: 'party', then: 'party' });
    expect(wayTo('party:stage', 'universe')).toEqual({ first: 'party', then: 'party:stage' });
    expect(wayTo('party:walk', 'universe')).toEqual({ first: 'party', then: 'party:walk' });
  });

  it('goes back to the gate from anywhere but the gate, and nowhere while crossing or during the entry', () => {
    expect(wayTo('gate', 'gate')).toBeNull();
    expect(wayTo('gate', 'party')).toEqual({ now: 'gate' });
    expect(wayTo('gate', 'universe')).toEqual({ now: 'gate' });
    for (const to of ['gate', 'party', 0, 'hero']) {
      expect(wayTo(to, 'warp')).toBeNull();
      expect(wayTo(to, 'hero')).toBeNull();
    }
    expect(wayTo('nowhere', 'universe')).toBeNull();
  });
});

describe('the menu’s To do', () => {
  it('has every achievement a visitor can earn, once, each with a way there from every mode', () => {
    const rows = THINGS.flatMap((g) => g.rows);
    const mine = ACHIEVEMENTS.filter((a) => !a.his).map((a) => a.id);
    expect(rows.map((r) => r.id).sort()).toEqual([...mine].sort());
    for (const r of rows) {
      expect(r.name).toBeTruthy();
      expect(r.how).toBeTruthy();
      for (const mode of ['gate', 'universe', 'party']) if (!(r.to === 'gate' && mode === 'gate')) expect(wayTo(r.to, mode), `${r.id} from ${mode}`).not.toBeNull();
    }
  });

  it('is a tab of the menu, and the party’s places go to the mela too', () => {
    expect(MENU_TABS.map((t) => t.id)).toContain('todo');
    expect(PARTY_PLACES.map(([id]) => id)).toContain('mela');
    for (const [, , c] of PARTY_PLACES) expect(c).toMatch(/^#[0-9a-f]{6}$/);
    // (and a walk there starts at its arch)
    expect(MELA.start.z).toBeGreaterThan(MELA.z0);
  });
});

describe('where your feet are, as a place of the party', () => {
  it('names the party’s places from the walk’s names, and nothing from the lawn', () => {
    expect(placeIdOf('The giant wheel')).toBe('mela');
    expect(placeIdOf('The kitchen')).toBe('house');
    expect(placeIdOf('The dance floor')).toBe('floor');
    expect(placeIdOf('The lawn')).toBeNull();
    for (const id of new Set(['floor', 'stage', 'pool', 'food', 'gazebo', 'balcony', 'gate', 'mela', 'house'])) expect(PARTY_PLACES.map(([p]) => p)).toContain(id);
  });
});
