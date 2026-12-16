import { describe, expect, it } from 'vitest';
import { ION } from './hunterRules';
import { HIT_FLASH, createStruck } from './struck';
import { SHIP } from './ship';

// (motion reduced: no mark, no shake, no static; the rest the same)
const setUp = (reduced = false) => {
  const state = { clock: 0, shake: 0, static: 0, shield: 100, model: null, hitBy: null };
  const hurts = [];
  const froms = [];
  const notes = [];
  const struck = createStruck({ parent: null, flashes: null, reduced, state, hurt: (n, from) => (hurts.push(n), froms.push(from)), note: (t) => notes.push(t) });
  return { state, hurts, froms, notes, struck };
};

describe('what a hunter’s shot does to you (both maps)', () => {
  it('a pack’s bolts in the same breath cost the biggest of them, not all', () => {
    const { state, hurts, struck } = setUp();
    struck.laser({ damage: 6, by: 'h1' });
    struck.laser({ damage: 6, by: 'h2' });
    struck.laser({ damage: 9, by: 'h3' });
    expect(hurts).toEqual([6, 3]);
    state.clock = 5; // (a breath later: the next lands whole)
    struck.laser({ damage: 6, by: 'h1' });
    expect(hurts).toEqual([6, 3, 6]);
  });

  it('hands on where the hit met you, for the HUD’s arc', () => {
    const { froms, struck } = setUp();
    const from = { x: -1, y: 0, z: 0 };
    struck.laser({ damage: 4, from });
    struck.laser({ damage: 2 }); // (in the same breath, under the biggest: nothing taken, nothing said)
    expect(froms).toEqual([from]);
  });

  it('says what it took, for the cast to note who hit you (nothing under the biggest in a breath)', () => {
    const { struck } = setUp();
    expect(struck.laser({ damage: 6, by: 'h1' })).toBe(6);
    expect(struck.laser({ damage: 4, by: 'h2' })).toBe(0);
    expect(struck.laser({ damage: 9, by: 'h3' })).toBe(3);
  });

  it('scales the damage by the map’s difficulty', () => {
    const { hurts, struck } = setUp();
    struck.laser({ damage: 10 }, 0.5);
    expect(hurts).toEqual([5]);
  });

  it('keeps who hit you, for the wing', () => {
    const { state, struck } = setUp();
    struck.laser({ damage: 4, by: 'h7' });
    expect(state.hitBy).toBe('h7');
    struck.laser({ damage: 4 });
    expect(state.hitBy).toBeNull();
  });

  it('a bomb, a missile and a ram shake the ship, a laser doesn’t; none with motion reduced', () => {
    const { state, struck } = setUp();
    struck.laser({ damage: 4 });
    expect(state.shake).toBe(0);
    struck.laser({ damage: 4, missile: true });
    expect(state.shake).toBe(0.5);
    struck.laser({ damage: 4, ram: true });
    expect(state.shake).toBe(0.8);
    const calm = setUp(true);
    calm.struck.laser({ damage: 4, missile: true });
    expect(calm.state.shake).toBe(0);
  });

  it('an ion bolt holds the drives down for ION.slow, and says so', () => {
    const { state, notes, struck } = setUp();
    expect(struck.ionHeld()).toBe(false);
    struck.laser({ damage: 2, ion: true });
    expect([struck.ionHeld(), notes]).toEqual([true, ['Ion hit: drives down']]);
    expect(state.static).toBe(0.6);
    state.clock = ION.slow + 0.01;
    expect(struck.ionHeld()).toBe(false);
  });
});

describe('battle damage: a hit that gets past the shields reaches the system that faced it', () => {
  // the ship at the middle, nose along −z (heading 0), so +z is astern and +x its right
  const at = (shield) => {
    const s = setUp();
    s.state.ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0 };
    s.state.shield = shield;
    return s;
  };
  it('takes nothing but shields while they hold, wherever the shot comes from', () => {
    const { struck, notes } = at(100);
    struck.laser({ damage: 12, from: { x: 0, y: 0, z: 9 } });
    expect(struck.worn()).toMatchObject({ speed: 1, turn: 1, cadence: 1, regen: 1, boost: true });
    expect(struck.worst()).toBeNull();
    expect(notes).toEqual([]);
  });
  it('slows the ship when a shot from astern finds the engines, and says so', () => {
    const { state, struck, notes } = at(20);
    struck.laser({ damage: 14, from: { x: 0.5, y: 0, z: 9 } });
    expect(struck.worst().part).toBe('engines');
    expect(struck.worn().speed).toBeLessThan(1);
    expect(struck.worn().turn).toBe(1);
    expect(notes[0]).toMatch(/^Engines hit: \d+%$/);
    // (shot after shot, a breath apart: slower each time, the boost gone, and never stopped)
    for (let i = 1; i <= 8; i++) {
      state.clock = i * 5;
      struck.laser({ damage: 14, from: { x: 0, y: 0, z: 9 } });
    }
    expect(struck.worn().boost).toBe(false);
    expect(struck.worn().speed).toBeGreaterThan(0.5);
  });
  it('a wing from abeam is the turn, the guns from ahead their rate, the generator from above the mending', () => {
    const cases = [
      [{ x: 9, y: 0, z: 0 }, 'wings', (w) => w.turn < 1 && w.speed === 1],
      [{ x: 0, y: 0, z: -9 }, 'guns', (w) => w.cadence > 1 && w.turn === 1],
      [{ x: 0, y: 9, z: 0 }, 'shields', (w) => w.regen < 1 && w.cadence === 1],
    ];
    for (const [from, part, ok] of cases) {
      const { struck } = at(10);
      struck.laser({ damage: 20, from });
      expect(struck.worst().part, part).toBe(part);
      expect(ok(struck.worn()), part).toBe(true);
    }
  });
  it('reads the shot in the ship’s own frame: the same bolt is astern of a ship turned about', () => {
    const { state, struck } = at(10);
    state.ship.heading = Math.PI; // (nose along +z now: a shot from −z is from astern)
    struck.laser({ damage: 20, from: { x: 0, y: 0, z: -9 } });
    expect(struck.worst().part).toBe('engines');
  });
  it('is mended by the crew once left alone, and made whole by a new ship', () => {
    const { struck } = at(10);
    struck.laser({ damage: 30, from: { x: 0, y: 0, z: 9 } });
    const slow = struck.worn().speed;
    struck.mend(2);
    expect(struck.worn().speed).toBe(slow); // (too soon)
    struck.mend(8);
    expect(struck.worn().speed).toBeGreaterThan(slow);
    struck.repair();
    expect(struck.worst()).toBeNull();
    expect(struck.worn().speed).toBe(1);
  });
  it('a hit with nowhere it came from, or under the biggest in a breath, reaches nothing', () => {
    const { struck } = at(10);
    struck.laser({ damage: 20 });
    expect(struck.worst()).toBeNull();
  });
});

describe('every hit takes one road (reach, for a scene whose hurt calls it)', () => {
  it('with reaches off, a laser takes shields through the scene’s hurt and the systems only when the scene says', () => {
    const state = { clock: 0, shake: 0, static: 0, shield: 10, model: null, hitBy: null, ship: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0 } };
    const struck = createStruck({ parent: null, flashes: null, reduced: false, state, hurt: () => {}, reaches: false });
    struck.laser({ damage: 20, from: { x: 0, y: 0, z: 9 } });
    expect(struck.worst()).toBeNull();
    struck.reach({ x: 0, y: 0, z: 9 }, 20); // (the scene’s hurt: another pilot’s shot, a turbolaser’s, a rock)
    expect(struck.worst().part).toBe('engines');
  });
  it('reaches nothing for a hit that cost nothing or came from nowhere', () => {
    const state = { clock: 0, shield: 10, model: null, ship: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0 } };
    const struck = createStruck({ parent: null, flashes: null, reduced: false, state, hurt: () => {}, reaches: false });
    struck.reach({ x: 0, y: 0, z: 9 }, 0);
    struck.reach(null, 20);
    expect(struck.worst()).toBeNull();
  });
});

describe('a crash is no respecter of shields (crash)', () => {
  it('reaches the system the contact faced with the shields whole, and says so', () => {
    const state = { clock: 0, shield: 100, model: null, ship: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0 } };
    const notes = [];
    const struck = createStruck({ parent: null, flashes: null, reduced: false, state, hurt: () => {}, note: (t) => notes.push(t), reaches: false });
    expect(struck.crash({ x: 0.2, y: 0, z: 0 }, 30)).toBe('wings');
    expect(struck.worn().turn).toBeLessThan(1);
    expect(notes[0]).toMatch(/^Wing hit: \d+%$/);
  });
  it('is nothing for a crash that cost nothing, or with nowhere it struck', () => {
    const state = { clock: 0, shield: 100, model: null, ship: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0 } };
    const struck = createStruck({ parent: null, flashes: null, reduced: false, state, hurt: () => {}, reaches: false });
    expect(struck.crash({ x: 1, y: 0, z: 0 }, 0)).toBeNull();
    expect(struck.crash(null, 30)).toBeNull();
    expect(struck.worst()).toBeNull();
  });
});

describe('the flash where a shot marks the plating', () => {
  it('is a spark on the hull, well inside the ship, and blooms no wider than it', () => {
    // (a flash swells to about 1.25 times its size: lib/three/fx flashes' 0.35 + 0.9)
    expect(HIT_FLASH.size * 1.25).toBeLessThan(SHIP.radius / 2);
    for (const c of [HIT_FLASH.shield, HIT_FLASH.hull]) expect(Math.max(...c)).toBeLessThanOrEqual(2);
  });
});
