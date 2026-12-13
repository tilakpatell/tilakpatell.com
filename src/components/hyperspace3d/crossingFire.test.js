import { describe, expect, it } from 'vitest';
import { BACK, FIRE, FOES, GUARD, TIES, boltAt, createGuard, firesIn, foeBank, foeKindOf, foePlace, foesOf, promptAt, shooterAt, shootersOf, shotsBy, strayAt, straysBy } from './crossingFire';
import { SHIP_NEAR, TRAFFIC, placeOf } from './crossing';

// a seeded random, so a crossing’s chance is the same each run
const seeded = (seed) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const SHIP = [0, -0.6, -SHIP_NEAR];

describe('the fire through a great portal', () => {
  it('fires through every one of the four, and through nothing else', () => {
    for (const look of ['gate', 'gatehome', 'rift', 'rifthome']) expect(firesIn(look)).toBe(true);
    expect(firesIn('hyper')).toBe(false);
    expect(shootersOf('hyper')).toEqual([]);
    expect(shotsBy('hyper', [], 9)).toEqual([]);
  });

  it('has the gates’ Star Destroyer fire green as it comes over, and the Gromflomites blue', () => {
    for (const look of ['gate', 'gatehome']) {
      const [sh] = shootersOf(look, [], () => 0.5);
      expect(sh.ship.kind).toBe('destroyer');
      expect(TRAFFIC[look].ships[sh.i]).toBe(sh.ship);
      const [r, g, b] = FIRE[look].colour;
      expect(g).toBeGreaterThan(r + b);
    }
    const [r, g, b] = FIRE.rift.colour;
    expect(b).toBeGreaterThan(r);
    expect(g).toBeGreaterThan(r);
  });

  it('fires nothing till the ship is inside, at its place, and each shot from where its shooter is', () => {
    const shooters = shootersOf('gate', [], () => 0.5);
    expect(shotsBy('gate', shooters, FIRE.gate.from - 0.01)).toEqual([]);
    const shots = shotsBy('gate', shooters, 4);
    expect(shots.length).toBe(FIRE.gate.at.length);
    const ship = shooters[0].ship;
    for (const sh of shots) {
      expect(sh.launch).toBeGreaterThanOrEqual(FIRE.gate.from);
      expect(sh.arrive - sh.launch).toBeCloseTo(FIRE.gate.flight, 9);
      // (from its hull: within its length of its middle, and below it, toward the ship)
      const u = (sh.launch - ship.at) / ship.pass;
      const p = placeOf(ship, u);
      expect(Math.hypot(sh.from[0] - p.x, sh.from[1] - p.y, sh.from[2] - p.z)).toBeLessThan(ship.len * 0.5);
      expect(sh.from[1]).toBeLessThan(p.y);
    }
    // in the order they’re fired, and none before its time
    expect(shots.map((s) => s.launch)).toEqual([...shots.map((s) => s.launch)].sort((a, b) => a - b));
    expect(shotsBy('gate', shooters, shots[1].launch - 1e-6)).toHaveLength(1);
  });

  it('fires each crossing a little off its marks, and comes round again with the traffic while held', () => {
    const a = shotsBy('gate', shootersOf('gate', [], () => 0), 4).map((s) => s.launch);
    const b = shotsBy('gate', shootersOf('gate', [], () => 0.999), 4).map((s) => s.launch);
    expect(a).not.toEqual(b);
    a.forEach((t, i) => expect(Math.abs(t - b[i])).toBeLessThanOrEqual(2 * FIRE.gate.jitter * TRAFFIC.gate.ships[0].pass + 1e-9));
    const shooters = shootersOf('gate', [], () => 0.5);
    const twice = shotsBy('gate', shooters, 4 + TRAFFIC.gate.every);
    expect(twice).toHaveLength(2 * FIRE.gate.at.length);
    expect(twice[FIRE.gate.at.length].launch - twice[0].launch).toBeCloseTo(TRAFFIC.gate.every, 9);
    expect(new Set(twice.map((s) => s.id)).size).toBe(twice.length);
  });
});

describe('the Gromflomites in the Rift', () => {
  it('come at random: how many, when and on which side differ from one crossing to the next', () => {
    const runs = [1, 2, 3, 4, 5, 6].map((seed) => foesOf('rift', seeded(seed)));
    for (const foes of runs) {
      expect(foes.length).toBeGreaterThanOrEqual(FOES.count[0]);
      expect(foes.length).toBeLessThanOrEqual(FOES.count[1]);
      for (const f of foes) expect(f.kind).toBe('gromflomite');
    }
    const seen = new Set(runs.map((f) => f.map((x) => `${x.at.toFixed(2)}${Math.sign(x.x)}`).join()));
    expect(seen.size).toBe(runs.length);
    expect(foesOf('hyper', seeded(1))).toEqual([]);
  });

  it('come one after another across their time, apart, each with a shot or two along its pass', () => {
    for (let seed = 1; seed < 40; seed++) {
      const foes = foesOf('rifthome', seeded(seed));
      foes.forEach((f, i) => {
        expect(f.at).toBeGreaterThanOrEqual(FOES.at[0]);
        expect(f.at).toBeLessThanOrEqual(FOES.at[1]);
        if (i) expect(f.at - foes[i - 1].at).toBeGreaterThanOrEqual(FOES.gap - 1e-9);
        expect(f.shots.length).toBeGreaterThanOrEqual(1);
        expect(f.shots.length).toBeLessThanOrEqual(2);
        for (const u of f.shots) {
          expect(u).toBeGreaterThanOrEqual(FOES.shots[0]);
          expect(u).toBeLessThanOrEqual(FOES.shots[1]);
        }
      });
    }
  });

  it('keep their lanes clear of the ship and of the lens, weaving as they come', () => {
    for (let seed = 1; seed < 60; seed++) {
      for (const f of foesOf('rift', seeded(seed))) {
        for (let u = 0; u <= 1; u += 0.05) {
          const p = foePlace(f, u);
          // (never through the ship: a body length and more off it where they pass it)
          expect(Math.hypot(p.x - SHIP[0], p.y - SHIP[1])).toBeGreaterThan(1.2);
          expect(Math.abs(p.x)).toBeGreaterThan(1);
        }
        expect(foePlace(f, 0).z).toBeCloseTo(-FOES.far, 9);
        expect(foePlace(f, 1).z).toBeGreaterThan(0); // (past the camera)
        expect(foePlace(f, 0).fade).toBe(0);
        expect(foePlace(f, 0.5).fade).toBe(1);
        expect(foePlace(f, 0.3).x).not.toBe(f.x); // (weaving)
      }
    }
  });

  it('fire from where each is, as it comes', () => {
    const foes = foesOf('rift', seeded(7));
    const shooters = shootersOf('rift', foes);
    const shots = shotsBy('rift', shooters, 12);
    expect(shots.length).toBeGreaterThan(0);
    for (const sh of shots) {
      const foe = foes[sh.by];
      const u = (sh.launch - sh.round * shooters[sh.by].every - foe.at) / foe.pass;
      const p = foePlace(foe, u);
      sh.from.forEach((v, i) => expect(v).toBeCloseTo([p.x, p.y, p.z][i], 6));
      // (near, hanging in the goo where it can be seen firing)
      expect(p.z).toBeGreaterThanOrEqual(FOES.hold[0] - 1e-9);
      expect(p.z).toBeLessThanOrEqual(FOES.hold[1] + 1e-9);
      const at = shooterAt(shooters[sh.by], sh.launch);
      expect(Math.hypot(at.x - p.x, at.y - p.y, at.z - p.z)).toBeLessThan(1e-6);
    }
  });
});

describe('a bolt and the deflector', () => {
  it('flies from its shooter to where the ship is now, and is done as it reaches it', () => {
    const shot = { launch: 2, arrive: 2.5, from: [4, 5, -200] };
    expect(boltAt(shot, 1.9, SHIP)).toBeNull();
    const mid = boltAt(shot, 2.25, SHIP);
    expect(mid.k).toBeCloseTo(0.5, 9);
    expect(mid.at[2]).toBeCloseTo((-200 - SHIP_NEAR) / 2, 9);
    expect(Math.hypot(...mid.dir)).toBeCloseTo(1, 9);
    expect(mid.dir[2]).toBeGreaterThan(0.99); // (toward the camera, down the lane)
    expect(boltAt(shot, 2.5, SHIP)).toBeNull();
  });

  it('turns a bolt that reaches the ship while it’s up, and not one before it’s raised or after it falls', () => {
    const g = createGuard();
    expect(g.turns(1)).toBe(false);
    expect(g.press(1)).toBe(true);
    expect(g.turns(0.99)).toBe(false);
    expect(g.turns(1 + GUARD.up + 0.01)).toBe(false);
    expect(g.turns(1 + GUARD.up)).toBe(true);
    expect(g.up(1)).toBe(1);
    expect(g.up(1 + GUARD.up / 2)).toBeCloseTo(0.5, 9);
    expect(g.up(1 + GUARD.up + 0.01)).toBe(0);
  });

  it('is raised again soon after it turned a bolt, so bolts close together can each be turned', () => {
    const g = createGuard();
    g.press(1);
    expect(g.turns(1.2)).toBe(true);
    expect(g.press(1 + GUARD.again - 0.01)).toBe(false);
    expect(g.press(1.4)).toBe(true);
    expect(g.turns(1.6)).toBe(true);
  });

  it('cools after a press that turned nothing, so pressing all the while is no shield', () => {
    const g = createGuard();
    g.press(0);
    expect(g.press(GUARD.up + GUARD.cool - 0.01)).toBe(false);
    expect(g.press(GUARD.up + GUARD.cool)).toBe(true);
    const spam = createGuard();
    let raised = 0;
    for (let s = 0; s < 3; s += 0.05) raised += spam.press(s) ? 1 : 0;
    expect(raised).toBeLessThanOrEqual(Math.ceil(3 / (GUARD.up + GUARD.cool)));
    expect(spam.presses).toBe(raised);
    expect(spam.press(NaN)).toBe(false);
    // up under half the time: most bolts get through
    let up = 0;
    let n = 0;
    for (let s = 0; s < 3; s += 0.01, n++) up += spam.up(s) > 0 ? 1 : 0;
    expect(up / n).toBeLessThan(0.5);
  });

  it('says to deflect from just before a bolt is fired till it lands, and not otherwise', () => {
    const shooters = shootersOf('gate', [], () => 0.5);
    const [first] = shotsBy('gate', shooters, 9);
    expect(promptAt('gate', shooters, first.launch - 0.7)).toBeNull();
    expect(promptAt('gate', shooters, first.launch - 0.3)).toBe('ready');
    expect(promptAt('gate', shooters, first.arrive)).toBe('ready');
    const shots = shotsBy('gate', shooters, 9);
    const last = shots.filter((s) => s.round === 0).at(-1);
    expect(promptAt('gate', shooters, last.arrive + 0.3)).toBeNull();
    expect(BACK).toBeGreaterThan(0);
  });
});

describe('a bolt turned back', () => {
  it('finds a Gromflomite that fired it still in front of the camera', () => {
    for (let seed = 1; seed < 60; seed++) {
      const foes = foesOf('rift', seeded(seed));
      const shooters = shootersOf('rift', foes);
      for (const sh of shotsBy('rift', shooters, 12)) {
        const back = shooterAt(shooters[sh.by], sh.arrive + BACK);
        expect(back).not.toBeNull();
        expect(back.z).toBeLessThan(-2);
      }
    }
  });
});

describe('the TIEs through the Star Wars gates', () => {
  it('come through both gates, in pairs, a leader and its wingman off its outer side and just behind', () => {
    expect(foeKindOf('gate')).toBe('tie');
    expect(foeKindOf('gatehome')).toBe('tie');
    expect(foeKindOf('rift')).toBe('gromflomite');
    for (let seed = 1; seed < 40; seed++) {
      const ties = foesOf('gate', seeded(seed));
      expect(ties.length % 2).toBe(0);
      expect(ties.length / 2).toBeGreaterThanOrEqual(TIES.leaders[0]);
      expect(ties.length / 2).toBeLessThanOrEqual(TIES.leaders[1]);
      for (let i = 0; i < ties.length; i += 2) {
        const [lead, wing] = [ties[i], ties[i + 1]];
        expect(lead.kind).toBe('tie');
        expect(wing.wing).toBe(true);
        expect(wing.at - lead.at).toBeCloseTo(TIES.wing[2], 9);
        expect(Math.abs(wing.x)).toBeGreaterThan(Math.abs(lead.x)); // (off its outer side)
        expect(lead.at).toBeGreaterThanOrEqual(TIES.at[0]);
        expect(wing.at).toBeLessThanOrEqual(TIES.at[1]);
      }
    }
  });

  it('keep clear of the ship, hang ahead while they fire, and peel off outward past the camera', () => {
    for (let seed = 1; seed < 60; seed++) {
      for (const f of foesOf('gatehome', seeded(seed))) {
        for (let u = 0; u <= 1; u += 0.05) {
          const p = foePlace(f, u);
          expect(Math.hypot(p.x - SHIP[0], p.y - SHIP[1])).toBeGreaterThan(1.1);
        }
        expect(foePlace(f, 0).z).toBeCloseTo(-TIES.far, 9);
        expect(foePlace(f, 1).z).toBeGreaterThan(0);
        expect(Math.abs(foePlace(f, 1).x)).toBeGreaterThan(Math.abs(f.x) + TIES.peel * 0.8); // (peeled off)
        expect(Math.abs(foeBank(f, 0.95))).toBeGreaterThan(0.1); // (banking into the peel)
      }
    }
  });

  it('fire their twin cannons, two shots a breath apart from either wing, from where each hangs', () => {
    const rand = seeded(11);
    const ties = foesOf('gate', rand);
    const shooters = shootersOf('gate', ties, rand);
    expect(shooters[0].ship.kind).toBe('destroyer'); // (the Star Destroyer first, as ever)
    const fromTies = shotsBy('gate', shooters, 12).filter((sh) => shooters[sh.by].foe);
    expect(fromTies.length).toBeGreaterThanOrEqual(2 * ties.length);
    const byShooter = new Map();
    for (const sh of fromTies) byShooter.set(sh.id.split(':').slice(0, 2).join(':'), [...(byShooter.get(sh.id.split(':').slice(0, 2).join(':')) ?? []), sh]);
    for (const list of byShooter.values()) {
      const [a, b] = list;
      expect(b.launch - a.launch).toBeCloseTo(TIES.twin, 6);
      expect(Math.sign(a.from[0] - b.from[0])).not.toBe(0); // (either wing)
      const tie = shooters[a.by].ship;
      const u = (a.launch - a.round * shooters[a.by].every - tie.at) / tie.pass;
      const p = foePlace(tie, u);
      expect(p.z).toBeGreaterThanOrEqual(TIES.hold[0] - 1e-9);
      expect(p.z).toBeLessThanOrEqual(TIES.hold[1] + 1e-9);
    }
    // every shot its own id, every shooter its own place in the list
    const all = shotsBy('gate', shooters, 12);
    expect(new Set(all.map((s) => s.id)).size).toBe(all.length);
    shooters.forEach((sh, i) => expect(sh.by).toBe(i));
  });

  it('come after the Star Destroyer has opened up, and find a TIE that fired a bolt turned back still ahead', () => {
    for (let seed = 1; seed < 40; seed++) {
      const rand = seeded(seed);
      const shooters = shootersOf('gate', foesOf('gate', rand), rand);
      const first = shotsBy('gate', shooters, 20)[0];
      expect(shooters[first.by].foe).toBe(false);
      for (const sh of shotsBy('gate', shooters, 12).filter((x) => shooters[x.by].foe)) {
        const back = shooterAt(shooters[sh.by], sh.arrive + BACK);
        expect(back).not.toBeNull();
        expect(back.z).toBeLessThan(-2);
      }
    }
  });
});

describe('the strays', () => {
  it('go wide of the ship, on past it and the camera, and are no shot to parry', () => {
    for (const look of ['gate', 'rift']) {
      for (let seed = 1; seed < 20; seed++) {
        const rand = seeded(seed);
        const shooters = shootersOf(look, foesOf(look, rand), rand);
        const strays = straysBy(look, shooters, 14);
        const shots = shotsBy(look, shooters, 14);
        for (const st of strays) {
          expect(Math.hypot(...st.off)).toBeGreaterThan(0.8);
          expect(shots.some((sh) => sh.id === st.id)).toBe(false);
          expect(st.launch).toBeGreaterThanOrEqual(FIRE[look].from);
          const past = strayAt(st, st.arrive + 0.6 * (st.arrive - st.launch), SHIP);
          expect(past.at[2]).toBeGreaterThan(SHIP[2]); // (on past the ship, toward the camera and beyond)
          expect(strayAt(st, st.launch + 2.01 * (st.arrive - st.launch), SHIP)).toBeNull();
        }
      }
      const rand = seeded(3);
      expect(straysBy(look, shootersOf(look, foesOf(look, rand), rand), 14).length).toBeGreaterThan(0);
    }
  });
});
