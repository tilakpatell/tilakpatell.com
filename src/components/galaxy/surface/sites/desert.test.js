import { describe, expect, it } from 'vitest';
import { siteOf, withDistrict } from '.';
import { heightFor } from './validity';

// Tatooine on the game's level: what the site adds to ground the level
// leaves level, and what each of its other maps keeps for itself.
const site = siteOf('tatooine');
const height = heightFor(site);
const quest = (id) => site.quests.find((q) => q.id === id);

describe('Beggar’s Canyon', () => {
  const race = quest('canyonrun').steps.find((s) => s.type === 'race');
  // (the gates the mesa stands over: the run's northern half)
  const inMesa = race.gates.filter(([, z]) => z > 120 && z < 320);

  it('is a gorge: its floor on the sand, a mesa’s cliffs either side', () => {
    expect(inMesa.length).toBeGreaterThanOrEqual(4);
    for (const [x, z] of inMesa) {
      expect(height(x, z), `floor at ${x}, ${z}`).toBeLessThan(1);
      const rim = Math.max(height(x - 24, z), height(x + 24, z));
      expect(rim, `rim at ${x}, ${z}`).toBeGreaterThan(10);
    }
  });

  it('can be ridden into and out of on the level', () => {
    const run = [quest('canyonrun').steps.find((s) => s.type === 'reach').at, ...race.gates];
    for (let i = 0; i < run.length - 1; i++) {
      const [a, b] = [run[i], run[i + 1]];
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
      for (let j = 0; j <= n; j++) {
        const [x, z] = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n];
        expect(height(x, z), `the run at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBeLessThan(1.5);
      }
    }
  });

  it('keeps the womp rats and the Stone Needle on its floor', () => {
    const rats = [].concat(quest('womprats').steps.find((s) => s.type === 'shoot').spawn);
    for (const sp of rats) expect(height(...sp.at), `rats at ${sp.at}`).toBeLessThan(1);
    const needle = site.things_all.find((t) => t.kind === 'needle');
    expect(height(...needle.at)).toBeLessThan(1);
  });

  it('leaves Ben’s hut, the Sarlacc and the speeder at its mouth on the level', () => {
    for (const at of [site.places.find((p) => p.id === 'benhut').at, site.places.find((p) => p.id === 'sarlacc').at.map((v) => v - 30), [452, 332]]) expect(Math.abs(height(...at)), `${at}`).toBeLessThan(0.5);
  });
});

describe('the krayt dragon’s call', () => {
  const steps = quest('kraytcall').steps;
  it('is howled from a ridge that is there, over a camp that is not on it', () => {
    const ridge = steps[0].at;
    expect(steps[1].at).toEqual(ridge);
    expect(height(...ridge)).toBeGreaterThan(5);
    const camp = site.places.find((p) => p.id === 'tuskens').at;
    expect(Math.abs(height(...camp))).toBeLessThan(0.5);
    const far = Math.hypot(ridge[0] - camp[0], ridge[1] - camp[1]);
    expect(far).toBeGreaterThan(40);
    expect(far).toBeLessThan(90);
    // (the droid, the farmhand and the Tuskens' fire stay on the level)
    for (const at of [steps[2].spots[0], site.life.find((a) => a.id === 'hand').at]) expect(Math.abs(height(...at)), `${at}`).toBeLessThan(0.5);
  });
});

describe('Tatooine’s other maps', () => {
  it('keep none of the main map’s places, things, people, rides or quests', () => {
    for (const d of site.districts) {
      const there = withDistrict(site, d.id);
      for (const row of ['places', 'things', 'things_all', 'scatter', 'rides', 'wants', 'quests']) expect(there[row], `${d.id}: ${row}`).toEqual([]);
      for (const a of there.life) expect(site.life, `${d.id}: ${a.name}`).not.toContain(a);
    }
  });
});
