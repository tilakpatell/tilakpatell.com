import { describe, expect, it } from 'vitest';
import { makeSector } from '../gen/sector.js';
import { UNIVERSE } from '../gen/seed.js';
import { GOODS } from '../../universe/market/goods.js';
import { planetRowOf } from '../../../lib/space/planetLook.js';
import { ANOMALIES, HAZARDS, RARE, REGION_FLAVOUR, SECRETS, traitsOfPlanet } from '../../../lib/space/traits.js';

function rows(n) {
  const out = [];
  for (let i = 0; out.length < n; i++) for (const s of makeSector(UNIVERSE, (i % 31) - 15, Math.floor(i / 31) - 15).systems) for (const p of s.planets) out.push({ ...planetRowOf(p), system: { hazard: s.hazard } });
  return out.slice(0, n);
}

describe('a planet’s traits', () => {
  const all = rows(4000);
  const traits = all.map((r) => traitsOfPlanet(r));

  it('are the same whenever they’re asked for', () => {
    expect(all.slice(0, 100).map((r) => traitsOfPlanet({ ...r }))).toEqual(traits.slice(0, 100));
  });

  it('name only goods the market knows', () => {
    const known = new Set(Object.keys(GOODS));
    for (const t of traits) {
      expect(t.resources.length).toBeGreaterThanOrEqual(1);
      expect(t.resources.length).toBeLessThanOrEqual(3);
      for (const r of t.resources) {
        expect(known.has(r.id) || r.id === 'organics', r.id).toBe(true);
        expect(r.amount).toBeGreaterThanOrEqual(0.2);
        expect(r.amount).toBeLessThanOrEqual(1);
      }
      if (t.rare) expect(known.has(t.rare.id), t.rare.id).toBe(true);
    }
  });

  it('give each kind of trait its share, so most stops have something and few have everything', () => {
    const share = (f) => traits.filter(f).length / traits.length;
    expect(share((t) => t.hazard)).toBeGreaterThan(0.3);
    expect(share((t) => t.rare)).toBeGreaterThan(RARE.least / 2);
    expect(share((t) => t.anomaly)).toBeGreaterThan(0.02);
    expect(share((t) => t.anomaly)).toBeLessThan(0.12);
    expect(share((t) => t.secret)).toBeGreaterThan(0.03);
    expect(share((t) => t.tags.length > 0)).toBeGreaterThan(0.5);
    expect(share((t) => t.tags.length >= 5)).toBeLessThan(0.02);
  });

  it('keep to their tables, and a secret to a moon the planet has', () => {
    for (let i = 0; i < all.length; i++) {
      const t = traits[i];
      if (t.hazard && t.hazard.id !== 'pirates') expect(HAZARDS[all[i].type]).toContain(t.hazard.id);
      if (t.anomaly) expect(ANOMALIES).toContain(t.anomaly.id);
      if (t.secret) {
        expect(SECRETS).toContain(t.secret.kind);
        expect(t.secret.moon).toBeLessThan(all[i].moons);
      }
    }
  });

  it('find rare goods more often further out', () => {
    const at = (d) => all.filter((r) => traitsOfPlanet(r, { d }).rare).length;
    expect(at(30)).toBeGreaterThan(at(0));
  });
});

describe('a region’s lean on its planets', () => {
  const all = rows(3000);
  const share = (region, f) => all.filter((r) => f(traitsOfPlanet(r, { region }))).length / all.length;
  const region = (kind) => ({ kind, danger: 0.3, richness: 0.4 });

  it('leaves a planet outside every region as it always was', () => {
    for (const r of all.slice(0, 200)) expect(traitsOfPlanet(r, { region: null })).toEqual(traitsOfPlanet(r));
  });

  it('gives the Rime’s planets ice, a graveyard’s relics and wreckage, the Quiet’s anomalies, a forge’s and a haven’s stations', () => {
    expect(share(region('ice'), (t) => t.resources.some((x) => x.id === 'ice'))).toBeGreaterThan(share(null, (t) => t.resources.some((x) => x.id === 'ice')));
    expect(share(region('grave'), (t) => t.rare?.id === 'relics')).toBeGreaterThan(share(null, (t) => t.rare?.id === 'relics'));
    expect(share(region('grave'), (t) => t.hazard?.id === 'debris')).toBeGreaterThan(share(null, (t) => t.hazard?.id === 'debris'));
    expect(share(region('deep'), (t) => t.anomaly)).toBeGreaterThan(1.5 * share(null, (t) => t.anomaly));
    expect(share(region('forge'), (t) => t.station)).toBeGreaterThan(2 * share(null, (t) => t.station));
    expect(share(region('haven'), (t) => t.hazard?.id === 'pirates')).toBeGreaterThan(share(null, (t) => t.hazard?.id === 'pirates'));
  });

  it('names only goods the market knows, whatever the region', () => {
    const known = new Set(Object.keys(GOODS));
    for (const kind of Object.keys(REGION_FLAVOUR))
      for (const r of all.slice(0, 400)) {
        const t = traitsOfPlanet(r, { region: region(kind) });
        for (const x of t.resources) expect(known.has(x.id), `${kind} ${x.id}`).toBe(true);
        if (t.rare) expect(known.has(t.rare.id), `${kind} ${t.rare.id}`).toBe(true);
      }
  });
});
