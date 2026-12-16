// What every named world that is new to the site (a row with its own `site`: ../namedAstra.js) is held to, for its
// own test beside its row (../named/<id>.test.js): the base is the kind of world the row says, the planet's own
// radius is over it, the spot and every place stand on gentle dry ground (or over open water, for a world afloat),
// everything authored is carried, and every model that stands on it is a file in the repository with its credit.
//
//   ownWorldChecks(row, { k, temp: [least, most], star, moonOf?, spotSlope? }) → the spec, after its expectations
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';
import { lookup } from '../../../../astra/expedition.js';
import { sequelIn } from '../../../../components/galaxy/sequel.js';
import { GENTLE, heightOn } from '../hosted.js';
import { planetSpecOf } from '../planetSpec.js';
import { WORLDS } from '../planetTables.js';
import { chartOf } from '../sphere.js';

const PUBLIC = fileURLToPath(new URL('../../../../../public/', import.meta.url));
const credits = JSON.parse(readFileSync(`${PUBLIC}games/credits.json`, 'utf8'));
// (a part's files: the one every level may load, and its finer cuts)
const filesOf = (part) => [part.url.replace(/^\//, ''), part.hq, part.ultra].filter(Boolean);

export function ownWorldChecks(row, { k, temp, star, moonOf = null, spotSlope = 0.06 }) {
  const { id, site } = row;
  // (its own name: no world the site already has, nothing of the sequel era)
  expect(WORLDS.some((w) => w.id === id || w.name.toLowerCase() === site.name.toLowerCase()), id).toBe(false);
  expect(sequelIn(`${id} ${site.name} ${site.pois.map((p) => p.name).join(' ')}`)).toBeNull();

  const base = lookup(row.base);
  expect(base.k, 'the base’s kind').toBe(k);
  expect(base.temp, 'the base’s temperature').toBeGreaterThanOrEqual(temp[0]);
  expect(base.temp, 'the base’s temperature').toBeLessThanOrEqual(temp[1]);
  expect(String(base.star.spec).startsWith(star), `a ${star} star, not ${base.star.spec}`).toBe(true);
  expect(base.primary ? [base.primary.k] : [], 'a moon of a giant, or a planet').toEqual(moonOf ? [expect.toBeOneOf(moonOf)] : []);

  const spec = planetSpecOf(id, { asAstra: true });
  expect(spec).toMatchObject({ id, name: site.name, type: site.type, address: `n1:${id}`, buildable: true });
  expect(spec.round.radius).toBe(row.astra.r * 1000);
  // (a world keeps near its base's size: what follows from its mass is the base's)
  expect(Math.abs(row.astra.r - base.r) / base.r).toBeLessThan(0.1);
  expect(spec.pois.map((p) => p.id)).toEqual(site.pois.map((p) => p.id));
  expect(spec.landmarks).toEqual(site.landmarks ?? []);
  expect(spec.clutter).toEqual(site.clutter ?? []);
  // (a world that still needs something of Astra stays off)
  expect(row.on && row.needs.length > 0).toBe(false);

  const chart = chartOf(spec.round.at, spec.round.radius);
  const h = (x, z) => heightOn(spec.hosted, chart.toDir(x, z));
  const fall = (x, z, r) => Math.max(...[[r, 0], [-r, 0], [0, r], [0, -r]].map(([dx, dz]) => Math.abs(h(x + dx, z + dz) - h(x, z)))) / r;
  if (row.afloat) {
    // (a world afloat: its spot and every place over open water, each exactly where it was written, the sea across it)
    expect(h(0, 0), 'the spot is over water').toBeLessThanOrEqual(0);
    for (const [i, p] of spec.pois.entries()) {
      expect(p.at, `${p.id} stands where it was written`).toEqual([...site.pois[i].at]);
      for (const [dx, dz] of [[0, 0], [p.r, 0], [-p.r, 0], [0, p.r], [0, -p.r]]) expect(h(p.at[0] + dx, p.at[1] + dz), `${p.id} stands over water`).toBeLessThanOrEqual(0);
    }
  } else {
    // (the spot itself: dry, and level enough to come down on across 300 m)
    expect(h(0, 0), 'the spot is dry').toBeGreaterThan(0);
    expect(fall(0, 0, 300), 'the spot is level').toBeLessThanOrEqual(spotSlope);
    for (const [i, p] of spec.pois.entries()) {
      expect(p.at, `${p.id} stands where it was written`).toEqual([...site.pois[i].at]);
      expect(h(p.at[0], p.at[1]), `${p.id} is dry`).toBeGreaterThan(0);
      expect(fall(p.at[0], p.at[1], p.r), `${p.id} stands on gentle ground`).toBeLessThanOrEqual(GENTLE.slope);
    }
  }

  for (const l of site.landmarks ?? []) {
    expect(site.pois.some((p) => p.id === l.at), `${l.id} stands on a place`).toBe(true);
    for (const part of l.parts) {
      for (const file of filesOf(part)) expect(existsSync(`${PUBLIC}${file}`), file).toBe(true);
      const name = part.url.replace(/^\/models\//, '').replace(/\.glb$/, '');
      expect(credits[name], `${name} is credited`).toMatchObject({ source: expect.stringMatching(/^https:\/\//), license: expect.any(String) });
    }
  }
  return spec;
}
