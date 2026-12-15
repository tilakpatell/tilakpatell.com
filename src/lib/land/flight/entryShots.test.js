import { describe, expect, it } from 'vitest';
import { SHOTS, createEntryShots, easeShot, lensFov } from './entryShots';

const gateAt = (when) => {
  let now = 0;
  return { tick: (dt) => (now += dt), passed: () => now >= when, progress: () => Math.min(1, now / when) };
};

const run = (gate, seconds, opts = () => ({})) => {
  const shots = createEntryShots({ gate });
  const seen = [];
  let firstControl = null;
  for (let t = 0; t < seconds; t += 1 / 60) {
    gate.tick(1 / 60);
    const s = shots.step(1 / 60, opts(t));
    if (seen.at(-1) !== s.shot) seen.push(s.shot);
    if (s.control && firstControl == null) firstControl = t;
  }
  return { seen, firstControl };
};

describe('the entry shots are the load’s picture', () => {
  it('plays wide, cloud, then the held site, in order', () => {
    const { seen } = run(gateAt(3), 30);
    expect(seen).toEqual(SHOTS.map((s) => s.name));
  });

  it('never returns control before the gate passes, however long it takes', () => {
    const { firstControl, seen } = run(gateAt(60), 120);
    expect(firstControl).toBeGreaterThanOrEqual(60 - 1e-9);
    expect(seen.at(-1)).toBe('site'); // (held on the site all the while)
  });

  it('returns control at once when the gate passes after the held shot', () => {
    const { firstControl } = run(gateAt(40), 60);
    expect(firstControl).toBeLessThan(40 + 2 / 60);
  });

  it('skip goes to the held site but still waits for the gate', () => {
    const { firstControl, seen } = run(gateAt(25), 60, (t) => ({ skip: t > 1 }));
    expect(seen).toEqual(['wide', 'site']);
    expect(firstControl).toBeGreaterThanOrEqual(25 - 1e-9);
  });

  it('eases without a step at either end, and has real lenses', () => {
    expect(easeShot(0)).toBe(0);
    expect(easeShot(1)).toBe(1);
    expect(easeShot(0.001)).toBeLessThan(1e-6);
    expect(lensFov(50)).toBeCloseTo(27, 0);
    expect(lensFov(135)).toBeLessThan(lensFov(24));
  });
});

describe('entry shots follow the glide through the atmosphere', () => {
  it('keeps elapsed time across cuts on slow frames, and measures hull buffeting and cloud separately', () => {
    const sample = (hull) => {
      const film = createEntryShots({ gate: { passed: () => true }, hull, air: 42000 });
      const hot = film.step(1.5);
      expect(hot.shot).toBe('wide');
      expect(hot.entry.plasma).toBeGreaterThan(0.99);
      const cloud = film.step(7);
      expect(cloud.shot).toBe('cloud');
      expect(cloud.entry.inCloud).toBe(1);
      expect(cloud.entry.plasma).toBe(0);
      const site = film.step(5);
      expect(site.shot).toBe('site');
      expect(site.travel).toBe(1);
      expect(site.control).toBe(true);
      return hot.entry.buffet;
    };
    expect(sample(1600)).toBeLessThan(sample(13));
  });

  it('skips to a held view even on a world with no air, waiting on the gate', () => {
    let ready = false;
    const film = createEntryShots({ gate: { passed: () => ready }, air: 0 });
    expect(film.step(1.5).entry).toBeNull();
    expect(film.step(0, { skip: true })).toMatchObject({ shot: 'site', still: true, travel: 1, control: false });
    ready = true;
    expect(film.step(0).control).toBe(true);
  });
});
