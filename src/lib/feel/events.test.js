import { describe, expect, it } from 'vitest';
import { CAPS, KINDS, TABLE, clamp01, feelOf } from './events.js';

const WEIGHTS = [0, 0.25, 0.5, 1];
const FULL = { shake: 1, flash: 1, pause: 1, rumble: 1, reduced: false };

describe('what is felt: one table', () => {
  it('has a row for every kind, and a kind for every row', () => {
    expect(Object.keys(TABLE).sort()).toEqual([...KINDS].sort());
    for (const k of ['shieldsStruck', 'hullStruck', 'systemOut', 'shieldsGone', 'critical', 'missileOn', 'blastNear', 'shotLands', 'kill', 'lost', 'parry', 'perfectParry', 'guardBroken', 'hitOnYou', 'finisher', 'sectionLost', 'heavyBolt', 'fighterLaunched', 'sheetConfirm', 'sheetRefuse']) expect(KINDS).toContain(k);
  });

  it('refuses a kind it does not know', () => {
    expect(() => feelOf('sneeze', 1, FULL)).toThrow(/sneeze/);
  });

  it('sets each row so its cap is never reached by the weight alone: a + b within the cap, both at least nought', () => {
    for (const k of KINDS) {
      const r = TABLE[k];
      const lines = [['shake', r.shake], ['kick', r.kick], ['pause', r.pause], ['slowMs', r.slow.ms], ['rumble', r.rumble.strong], ['rumble', r.rumble.weak], ['rumbleMs', r.rumble.ms], ['ev', r.film.ev], ['filmMs', r.film.ms], ['vignette', r.film.vignette]];
      for (const [cap, [a, b]] of lines) {
        expect(a, `${k} ${cap}`).toBeGreaterThanOrEqual(0);
        expect(b, `${k} ${cap}`).toBeGreaterThanOrEqual(0);
        expect(a + b, `${k} ${cap}`).toBeLessThanOrEqual(CAPS[cap]);
      }
      expect(r.slow.scale).toBeGreaterThanOrEqual(CAPS.slowScale);
      expect(r.slow.scale).toBeLessThanOrEqual(1);
      expect(['hit', 'clash', 'none']).toContain(r.at);
      if (r.at === 'none') expect(r.kick).toEqual([0, 0]);
    }
  });

  it('keeps every output within its cap, for any weight and any setting', () => {
    for (const k of KINDS) {
      for (const w of [...WEIGHTS, -3, 7, NaN, Infinity]) {
        for (const s of [FULL, { shake: 9, flash: 9, pause: 9, rumble: 9 }, {}]) {
          const f = feelOf(k, w, s);
          expect(f.shake).toBeGreaterThanOrEqual(0);
          expect(f.shake).toBeLessThanOrEqual(CAPS.shake);
          expect(f.kick.deg).toBeGreaterThanOrEqual(0);
          expect(f.kick.deg).toBeLessThanOrEqual(CAPS.kick);
          expect(f.pause).toBeLessThanOrEqual(CAPS.pause);
          expect(f.slow.ms).toBeLessThanOrEqual(CAPS.slowMs);
          if (f.rumble) {
            expect(Math.max(f.rumble.strong, f.rumble.weak)).toBeLessThanOrEqual(CAPS.rumble);
            expect(f.rumble.ms * f.rumble.pulses + f.rumble.gap * (f.rumble.pulses - 1)).toBeLessThanOrEqual(CAPS.rumbleMs * 2);
          }
          if (f.film) {
            expect(f.film.ev).toBeLessThanOrEqual(0);
            expect(-f.film.ev).toBeLessThanOrEqual(CAPS.ev);
            expect(f.film.ms).toBeLessThanOrEqual(CAPS.filmMs);
            expect(f.film.vignette).toBeLessThanOrEqual(CAPS.vignette);
          }
        }
      }
    }
  });

  it('clamps a weight to nought to one, and a weight it cannot read to nought', () => {
    expect([clamp01(-1), clamp01(0.4), clamp01(2), clamp01(NaN), clamp01(undefined)]).toEqual([0, 0.4, 1, 0, 0]);
    expect(feelOf('hullStruck', 5, FULL)).toEqual(feelOf('hullStruck', 1, FULL));
    expect(feelOf('hullStruck', -5, FULL)).toEqual(feelOf('hullStruck', 0, FULL));
  });

  it('gives the design’s numbers where it has them (§5, §7.5)', () => {
    const shield = feelOf('shieldsStruck', 1, FULL);
    expect(shield.kick).toEqual({ deg: 0.25, at: 'hit' }); // (0.1° + 0.15° × weight: the manager’s floor, 7800276851)
    expect(feelOf('shieldsStruck', 0, FULL).kick.deg).toBeCloseTo(0.1);
    expect(shield.rumble.ms).toBe(40);
    expect(shield.film).toBe(null);
    const hull = feelOf('hullStruck', 1, FULL);
    expect(hull.kick).toEqual({ deg: 0.65, at: 'hit' }); // (0.25° + 0.4° × weight)
    expect(feelOf('hullStruck', 0, FULL).kick.deg).toBeCloseTo(0.25);
    expect(hull.rumble.ms).toBe(80);
    expect(hull.film).toEqual({ ev: -0.15, ms: 80, vignette: 0 });
    expect(feelOf('hullStruck', 0.5, FULL).kick.deg).toBeCloseTo(0.45);
    expect(feelOf('systemOut', 1, FULL).rumble.ms).toBe(1000);
    expect(feelOf('shieldsGone', 1, FULL).rumble.pulses).toBe(2);
    expect(feelOf('critical', 1, FULL).film.vignette).toBeCloseTo(0.06);
    expect(feelOf('shotLands', 1, FULL).rumble.ms).toBe(15);
    expect(feelOf('kill', 1, FULL).rumble.ms).toBe(60);
    expect(feelOf('kill', 1, FULL).pause).toBeGreaterThan(feelOf('kill', 0, FULL).pause); // (longer by the target's mass)
    expect(feelOf('lost', 1, FULL).slow).toEqual({ scale: 0.5, ms: 600 });
    expect(feelOf('parry', 0, FULL).pause).toBe(60);
    expect(feelOf('parry', 1, FULL).pause).toBe(100);
    expect(feelOf('parry', 1, FULL).kick.at).toBe('clash');
    expect(feelOf('parry', 1, FULL).rumble.ms).toBe(30);
    expect(feelOf('guardBroken', 1, FULL).slow).toEqual({ scale: 0.6, ms: 250 });
    expect(feelOf('hitOnYou', 1, FULL).film).toBe(null); // (the film is not tinted)
  });

  it('under reduced motion gives no shake and no kick, and keeps the pause', () => {
    for (const k of KINDS) {
      const calm = feelOf(k, 1, { ...FULL, reduced: true });
      const full = feelOf(k, 1, FULL);
      expect(calm.shake).toBe(0);
      expect(calm.kick.deg).toBe(0);
      expect(calm.pause).toBe(full.pause);
      expect(calm.slow).toEqual(full.slow);
      expect(calm.rumble).toEqual(full.rumble);
    }
  });

  it('scales each channel by its setting, and puts a channel at nought away', () => {
    const half = feelOf('hullStruck', 1, { shake: 0.5, flash: 0.5, pause: 0.5, rumble: 0.5 });
    const full = feelOf('hullStruck', 1, FULL);
    expect(half.shake).toBeCloseTo(full.shake / 2);
    expect(half.kick.deg).toBeCloseTo(full.kick.deg / 2);
    expect(half.film.ev).toBeCloseTo(full.film.ev / 2);
    expect(half.rumble.strong).toBeCloseTo(full.rumble.strong / 2);
    expect(half.rumble.ms).toBe(full.rumble.ms); // (a rumble's length is its own: only how hard it is scales)
    const none = feelOf('hullStruck', 1, { shake: 0, flash: 0, pause: 0, rumble: 0 });
    expect([none.shake, none.kick.deg, none.pause, none.film, none.rumble]).toEqual([0, 0, 0, null, null]);
    expect(feelOf('kill', 1, { pause: 0.5 }).pause).toBeCloseTo(feelOf('kill', 1, FULL).pause / 2);
  });

  it('gives a slow at nought length the scale of no slow, so a caller reading the scale alone is never slowed', () => {
    for (const k of ['lost', 'guardBroken']) {
      expect(feelOf(k, 1, { pause: 0 }).slow).toEqual({ scale: 1, ms: 0 });
      expect(feelOf(k, 1, FULL).slow.scale).toBeLessThan(1);
    }
    expect(feelOf('kill', 1, FULL).slow).toEqual({ scale: 1, ms: 0 });
  });

  it('has rows for a capital ship of yours: a section breaking, a heavy bolt, a fighter launched', () => {
    const section = feelOf('sectionLost', 1, FULL);
    const bolt = feelOf('heavyBolt', 1, FULL);
    const hull = feelOf('hullStruck', 1, FULL);
    const launch = feelOf('fighterLaunched', 1, FULL);
    expect(section.shake).toBeGreaterThan(hull.shake); // (heavy)
    expect(section.rumble.ms).toBeGreaterThan(hull.rumble.ms); // (long and low)
    expect(section.rumble.strong).toBeGreaterThan(section.rumble.weak);
    expect(section.film).toBe(null);
    expect(bolt.kick.deg).toBeLessThan(hull.kick.deg); // (at her scale)
    expect(bolt.rumble.ms).toBeGreaterThan(hull.rumble.ms);
    expect([launch.shake, launch.kick.deg, launch.pause, launch.film]).toEqual([0, 0, 0, null]);
    expect(launch.rumble.ms).toBeLessThanOrEqual(50);
  });

  it('takes no settings as every channel full and motion as it is', () => {
    expect(feelOf('kill', 0.5)).toEqual(feelOf('kill', 0.5, FULL));
  });
});

describe('a kill’s weight by the target’s size', () => {
  it('is nought for a fighter (size 1, or none said), one from size 4, a line between', async () => {
    const { bySize } = await import('./events.js');
    expect([bySize(1), bySize(undefined), bySize(0.3), bySize(2.5), bySize(4), bySize(40)]).toEqual([0, 0, 0, 0.5, 1, 1]);
    expect(feelOf('kill', bySize(1), FULL).pause).toBe(60); // (as HITSTOP.kill was)
    expect(feelOf('kill', bySize(4), FULL).pause).toBe(100);
  });
});

describe('a controller on a sheet', () => {
  it('confirms with a light, short tick and refuses with two firmer ones, and nothing else', () => {
    const yes = feelOf('sheetConfirm', 1, FULL);
    const no = feelOf('sheetRefuse', 1, FULL);
    for (const f of [yes, no]) expect([f.shake, f.kick.deg, f.pause, f.film, f.slow.ms]).toEqual([0, 0, 0, null, 0]);
    expect(yes.rumble.pulses).toBe(1);
    expect(yes.rumble.ms).toBeLessThanOrEqual(30);
    expect(no.rumble.pulses).toBe(2);
    expect(no.rumble.strong).toBeGreaterThan(yes.rumble.strong);
  });
});
