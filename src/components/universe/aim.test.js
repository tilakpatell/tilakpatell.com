import { describe, expect, it } from 'vitest';
import { AIM_HOLD, JUMP, NAME_NEAR, aimFrom, aimTargets, crowded, jumpCoversFlight, jumpLock, jumpPhase, nameNear, nameShows } from './aim';
import { NEIGHBOURHOODS } from './neighbourhoods';
import { HYPER, hyperState } from './nav';
import { POSITIONS, SUN } from './layout';
import { isGoal } from './ship';
import { WONDERS } from './deep';

const unit = (v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};
const toward = (from, to) => unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
// turned `a` radians about y
const turned = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];

describe('the aim', () => {
  const from = [0, 20, 600]; // (just out of the home system)
  const main = aimTargets('main', null);

  it('aims at the place nearest the nose within the cone', () => {
    // (the Star Wars gate, alone in the Maelstrom but for Lodestar, its sun, 0.012 rad off it from here the
    // other way: in a neighbourhood a little off one world is its neighbour)
    const nose = toward(from, POSITIONS.starwars);
    expect(aimFrom(from, nose, main)?.id).toBe('starwars');
    expect(aimFrom(from, turned(nose, -0.02), main)?.id).toBe('starwars');
    expect(aimFrom(from, toward(from, WONDERS.find((w) => w.id === 'lodestar').at), main)?.id).toBe('lodestar');
    expect(aimFrom(from, toward(from, POSITIONS.middleearth), main)?.id).toBe('middleearth');
  });

  it('aims at nothing with nothing in the cone', () => {
    // (straight up out of the disc: nothing there)
    expect(aimFrom(from, [0, 1, 0], main)).toBe(null);
  });

  it('never aims at a place near enough to be itself: only at stars (past where it\'s real)', () => {
    // (beside Middle-earth, 1.75 of its reaches out, looking at it: it's a planet, not a star)
    const me = POSITIONS.middleearth;
    const beside = [me[0] + 190, me[1], me[2]];
    expect(aimFrom(beside, toward(beside, me), main)?.id ?? null).not.toBe('middleearth');
    // and from far off it's a star again
    expect(aimFrom(from, toward(from, me), main)?.id).toBe('middleearth');
  });

  it('sticks to the one it had', () => {
    const targets = [
      { id: 'a', at: [0, 0, -10000] },
      { id: 'b', at: [Math.tan(0.005) * 10000, 0, -10000] },
    ];
    const nose = [0, 0, -1];
    expect(aimFrom([0, 0, 0], nose, targets)?.id).toBe('a');
    expect(aimFrom([0, 0, 0], nose, targets, 'b')?.id).toBe('b');
  });

  it('holds the one it had a little past the cone, till another is in it', () => {
    const at = (a, id, gen) => ({ id, at: [Math.tan(a) * 10000, 0, -10000], ...(gen ? { gen } : {}) });
    const nose = [0, 0, -1];
    // (0.09 off the nose: past the cone that gets it, inside the one that keeps it)
    for (const gen of [false, true]) {
      const a = at(0.09, 'a', gen);
      expect(aimFrom([0, 0, 0], nose, [a])).toBe(null);
      expect(aimFrom([0, 0, 0], nose, [a], 'a')?.id).toBe('a');
      expect(aimFrom([0, 0, 0], nose, [a], 'a')?.angle).toBeCloseTo(0.09, 6);
      expect(aimFrom([0, 0, 0], nose, [at(AIM_HOLD + 0.01, 'a', gen)], 'a')).toBe(null);
      // another in the cone takes it, whichever kind either is
      for (const other of [false, true]) expect(aimFrom([0, 0, 0], nose, [a, at(-0.03, 'b', other)], 'a')?.id).toBe('b');
    }
    // (and one that isn't there any more is no aim at all)
    expect(aimFrom([0, 0, 0], nose, [at(0.09, 'a')], 'gone')).toBe(null);
  });

  it('takes a hand-made place in the cone over any generated one, then the generated one the nose is truest on', () => {
    const nose = [0, 0, -1];
    const home = { id: 'home', at: [Math.tan(0.04) * 30000, 0, -30000] };
    const far = { id: 'E:1,0:0', at: [0, 0, -120000], gen: true };
    const near = { id: 'E:0,0:5', at: [Math.tan(0.03) * 60000, 0, -60000], gen: true };
    // (the generated star is dead ahead and home is off to the side, but still in the cone)
    expect(aimFrom([0, 0, 0], nose, [far, home])?.id).toBe('home');
    expect(aimFrom([0, 0, 0], nose, [far, near, home])?.id).toBe('home');
    // (no hand-made place in the cone: the one the nose is on, not one off to the side of it, however near)
    expect(aimFrom([0, 0, 0], nose, [far, near])?.id).toBe('E:1,0:0');
    // (of two as far off the nose as each other, the nearer: it is the brighter)
    const left = { id: 'E:2,0:1', at: [-Math.tan(0.03) * 110000, 0, -110000], gen: true };
    expect(aimFrom([0, 0, 0], nose, [left, near])?.id).toBe('E:0,0:5');
    // (one it had stays while another is not clearly truer)
    const beside = { id: 'E:3,0:2', at: [Math.tan(0.008) * 120000, 0, -120000], gen: true };
    expect(aimFrom([0, 0, 0], nose, [far, beside], 'E:3,0:2')?.id).toBe('E:3,0:2');
    expect(aimFrom([0, 0, 0], nose, [far, beside])?.id).toBe('E:1,0:0');
    expect(aimFrom([0, 0, 0], [0, 1, 0], [far, near])).toBe(null);
  });

  it('lets a bright star of the sky draw the aim from a faint one nearer the nose', () => {
    const nose = [0, 0, -1];
    const off = (angle, id, seen) => ({ id, at: [Math.tan(angle) * 600000, 0, -600000], gen: true, sky: true, seen });
    // (a bright one a little off the nose over a faint one a little nearer it)
    expect(aimFrom([0, 0, 0], nose, [off(0.02, 'E:5,0:0', 1.1), off(0.015, 'E:5,0:1', 0.3)])?.id).toBe('E:5,0:0');
    // (but the nose put right on the faint one has it)
    expect(aimFrom([0, 0, 0], nose, [off(0.02, 'E:5,0:0', 1.1), off(0.002, 'E:5,0:1', 0.3)])?.id).toBe('E:5,0:1');
    // (and outside the cone it is no aim)
    expect(aimFrom([0, 0, 0], nose, [off(0.07, 'E:5,0:0', 1.1)])).toBe(null);
  });

  it('never aims at where you are, nor the other sector', () => {
    expect(aimTargets('main', 'middleearth').some((t) => t.id === 'middleearth')).toBe(false);
    expect(aimTargets('main', null).some((t) => t.id === 'gazorpazorp')).toBe(false);
    expect(aimTargets('rickmorty', null).some((t) => t.id === 'gazorpazorp')).toBe(true);
    expect(aimTargets('rickmorty', null).some((t) => t.id === 'middleearth')).toBe(false);
  });

  it('aims only at somewhere the ship can go: the Sun itself, the Twins once, no station', () => {
    for (const t of main) expect(isGoal(t.id), t.id).toBe(true);
    expect(main.filter((t) => t.id === 'sun')).toHaveLength(1);
    expect(main.find((t) => t.id === 'sun')?.at).toEqual(SUN.at);
    expect(main.filter((t) => t.id === 'twins')).toHaveLength(1);
    expect(main.some((t) => t.id === 'projects')).toBe(false);
    expect(main.some((t) => t.id === 'home')).toBe(false);
    expect(aimFrom(from, toward(from, SUN.at), main)?.id).toBe('sun');
  });
});

describe('the jump', () => {
  it('keeps the flight view through alignment and gives it to the jump at spool', () => {
    expect(jumpCoversFlight(null)).toBe(false);
    expect(jumpCoversFlight({ phase: 'align' })).toBe(false);
    expect(jumpCoversFlight({ phase: 'strain' })).toBe(false);
    expect(jumpCoversFlight({ phase: 'spool' })).toBe(true);
  });

  it('aligns, then spools, and the stick cancels it', () => {
    expect(JUMP).toEqual({ align: 4.5, aligned: 0.996 });
    expect(jumpPhase({ phase: 'align' }, { aligned: 0.9, age: 1, input: false })).toBe('align');
    expect(jumpPhase({ phase: 'align' }, { aligned: 0.997, age: 1, input: false })).toBe('spool');
    expect(jumpPhase({ phase: 'align' }, { aligned: 0.5, age: 4.6, input: false })).toBe('spool');
    expect(jumpPhase({ phase: 'align' }, { aligned: 0.9, age: 1, input: true })).toBe('cancel');
    // (past the align, it's the jump's own)
    expect(jumpPhase({ phase: 'spool' }, { aligned: 0.2, age: 9, input: true })).toBe('spool');
  });

  it('says how far a jump has come round onto its star: the angle closed, or its time, whichever is further', () => {
    const cos = (a) => Math.cos(a);
    const true_ = Math.acos(JUMP.aligned);
    const j = { phase: 'align', age: 0 };
    expect(jumpLock(j, cos(1))).toBe(0);
    expect(j.from).toBeCloseTo(1);
    expect(jumpLock(j, cos((1 + true_) / 2))).toBeCloseTo(0.5);
    expect(jumpLock(j, cos(true_))).toBeCloseTo(1);
    expect(jumpLock(j, JUMP.aligned + 0.003)).toBe(1);
    // (turned away again: none of it, never under)
    expect(jumpLock(j, cos(1.4))).toBe(0);
    // (its time toward the most it's given, where the angle is slower)
    expect(jumpLock({ ...j, age: JUMP.align / 2 }, cos(1))).toBeCloseTo(0.5);
    expect(jumpLock({ phase: 'align', age: 9 }, cos(2))).toBe(1);
    // (started true: locked at once; spooling, or gone: whole; no jump: none)
    expect(jumpLock({ phase: 'align', age: 0 }, 1)).toBe(1);
    expect(jumpLock({ phase: 'spool', age: 0 }, 0)).toBe(1);
    expect(jumpLock(null, 1)).toBe(0);
    expect(jumpLock({ phase: 'align', age: 0 }, NaN)).toBe(1);
  });

  it('recharges in five seconds', () => {
    expect(HYPER.recharge).toBe(5);
    expect(hyperState({ last: 0, now: 4 }).ready).toBe(false);
    expect(hyperState({ last: 0, now: 5 }).ready).toBe(true);
  });
});

describe('whose name shows', () => {
  // The guard (the owner, 2026-12-15: nothing the site made is highlighted in flight; "If we want to go there we
  // will see the name or open the map"): flying, off the nose, not picked or aimed at, a world or a station drawn as
  // itself (k 0: in its 20 reaches, as every home world is from the home system) is named only on approach
  it('names nothing the site made in flight but on approach, aim, pick or the map', () => {
    const flying = { k: 0, station: false, picked: false, viewAll: false, onFoot: false, noseDot: 0, aimed: null };
    for (const station of [false, true])
      for (const reaches of [NAME_NEAR + 0.5, 12, 19.9]) {
        const near = nameNear(reaches * 10, 10, 0);
        expect(near).toBe(false);
        expect(nameShows({ ...flying, id: 'projects', station, near })).toBe(false);
        // (on approach, picked, aimed at, or on the map: named)
        expect(nameShows({ ...flying, id: 'projects', station, near: nameNear((NAME_NEAR - 0.5) * 10, 10, 0) })).toBe(true);
        expect(nameShows({ ...flying, id: 'projects', station, near, picked: true })).toBe(true);
        expect(nameShows({ ...flying, id: 'projects', station, near, viewAll: true })).toBe(true);
      }
    // (one with no reach known is on approach only once wholly itself)
    expect(nameNear(1e9, 0, 0)).toBe(true);
    expect(nameNear(1e9, 0, 0.3)).toBe(false);
  });

  const base = { k: 1, station: false, picked: false, viewAll: false, onFoot: false, noseDot: 0 };
  it('shows every name with the whole map in view, or no ship', () => {
    expect(nameShows({ ...base, viewAll: true })).toBe(true);
  });
  it('shows a place on approach, picked, aimed at or gone to', () => {
    expect(nameShows({ ...base, near: true })).toBe(true);
    expect(nameShows({ ...base, picked: true })).toBe(true);
  });
  it('shows a far star only within 8° of the nose', () => {
    expect(nameShows({ ...base, noseDot: Math.cos(0.1) })).toBe(true);
    expect(nameShows({ ...base, noseDot: Math.cos(0.2) })).toBe(false);
  });
  it('names no star beside the one the nose is on, only it, and a place near enough to be itself', () => {
    const nosed = { ...base, id: 'lone-star', noseDot: Math.cos(0.05) };
    expect(nameShows(nosed)).toBe(true);
    expect(nameShows({ ...nosed, aimed: 'gaming' })).toBe(false);
    expect(nameShows({ ...nosed, aimed: 'lone-star' })).toBe(true);
    expect(nameShows({ ...nosed, aimed: 'gaming', near: true })).toBe(true);
    expect(nameShows({ ...nosed, aimed: 'gaming', picked: true })).toBe(true);
    expect(nameShows({ ...nosed, aimed: 'gaming', viewAll: true })).toBe(true);
  });
  it('never names a far station by the nose: out there it is not drawn at all', () => {
    expect(nameShows({ ...base, station: true, noseDot: 1 })).toBe(false);
    expect(nameShows({ ...base, station: true, k: 0, near: true })).toBe(true);
    expect(nameShows({ ...base, station: true, picked: true })).toBe(true);
  });
  it('on foot, names only what is near or picked', () => {
    expect(nameShows({ ...base, onFoot: true, noseDot: 1 })).toBe(false);
    expect(nameShows({ ...base, onFoot: true, k: 0, near: true })).toBe(true);
  });
});

describe('aiming, frame after frame', () => {
  it('hands back the same list of places for the same sector and the same place you are at (it is asked every frame)', () => {
    const a = aimTargets('main', null);
    expect(aimTargets('main', null)).toBe(a);
    expect(aimTargets('main', a[0].id)).not.toBe(a);
    expect(aimTargets('main', a[0].id)).toBe(aimTargets('main', a[0].id));
    expect(aimTargets('main', a[0].id).some((t) => t.id === a[0].id)).toBe(false);
  });

  it('finds the same star ahead whether asked once or many times over (its records kept between calls)', () => {
    const targets = aimTargets('main', null);
    const t = targets.find((x) => x.reach != null) ?? targets[0];
    const from = [t.at[0] + 50000, t.at[1], t.at[2]];
    const nose = [-1, 0, 0];
    const once = aimFrom(from, nose, targets)?.id ?? null;
    for (let i = 0; i < 5; i++) aimFrom([0, 0, 0], [0, 0, -1], targets);
    expect(aimFrom(from, nose, targets)?.id ?? null).toBe(once);
  });
});

describe('a far neighbourhood’s names', () => {
  const base = { k: 1, station: false, picked: false, viewAll: true, onFoot: false, noseDot: 1 };
  it('names a far neighbourhood by its first world alone, even with the whole map in view', () => {
    for (const n of NEIGHBOURHOODS) {
      const [first, ...rest] = [...Object.keys(n.members), ...Object.keys(n.landmarks)];
      expect(nameShows({ ...base, id: first }), first).toBe(true);
      for (const id of rest) {
        expect(crowded(id, 1), id).toBe(true);
        expect(nameShows({ ...base, id }), id).toBe(false);
        expect(nameShows({ ...base, id, k: 0.5 }), `${id} near`).toBe(true); // (close: every one named)
        expect(nameShows({ ...base, id, picked: true }), `${id} picked`).toBe(true);
      }
    }
    // (and a place in no neighbourhood as it always was)
    expect(crowded('resume', 1)).toBe(false);
    expect(crowded('maw', 1)).toBe(false);
  });
});
