import { describe, expect, it } from 'vitest';
import { terrainHeight } from '../../../../vendor/astra/src/terrain.js';
import { DRY, GENTLE, HOSTED_KINDS, dryLandNear, gentleNear, hostedField, hostedOf, hostedSpecOf, heightOn, placedRound } from './hosted';
import { planetField, fieldKey } from './field';
import { makeLeaf } from './leafMesh';
import { MAX_DEPTH, leafOf, sizeAt } from './quadtree';
import { chartOf } from './sphere';
import { chartedAt, generatedSpecOf } from './generated';
import { randomSystems } from './fixtures/generated';

const rows = randomSystems(26, 84).flat();
const rowOf = (type) => rows.find((r) => r.type === type);
const solid = ['rock', 'desert', 'forest', 'ice', 'lava', 'ocean'];

describe('a generated planet on Astra’s own ground', () => {
  it('hosts the worlds Astra has a ground for, and never a giant', () => {
    expect(HOSTED_KINDS).toEqual([0, 1, 2, 6]);
    for (const type of solid) {
      const spec = generatedSpecOf(rowOf(type), type);
      const h = hostedOf(spec.astra);
      expect(h, type).toEqual({ k: spec.astra.k, seed: spec.astra.seed, radiusKm: spec.astra.radiusKm, climate: spec.astra.eq || spec.astra.temp || 0 });
      expect(HOSTED_KINDS).toContain(h.k);
    }
    for (const k of [3, 4, 5, 7]) expect(hostedOf({ k, seed: 12, radiusKm: 60000, temp: 120 })).toBeNull();
    expect(hostedOf(undefined)).toBeNull();
    const gas = rows.find((r) => r.type === 'gas' || r.type === 'ringed');
    if (gas) {
      const spec = generatedSpecOf(gas, gas.type);
      expect(hostedSpecOf(spec)).toBe(spec);
    }
  });

  it('flies Astra’s real sphere: the spec’s radius is the world’s own, in metres, and the site’s cover is not made', () => {
    const spec = generatedSpecOf(rowOf('forest'), 'forest');
    const hosted = hostedSpecOf(spec);
    expect(hosted.hosted).toEqual(hostedOf(spec.astra));
    expect(hosted.round.radius).toBe(spec.astra.radiusKm * 1000);
    expect(hosted.clutter).toEqual([]);
    // (a spec hosted already is left as it is; an authored planet has no Astra profile and is not touched)
    expect(hostedSpecOf(hosted)).toBe(hosted);
    const authored = { id: 'hoth', round: null };
    expect(hostedSpecOf(authored)).toBe(authored);
    // one field a planet and a spot, apart from the site's own for the same row
    expect(fieldKey(hosted)).not.toBe(fieldKey(spec));
  });

  it('comes down on dry land: the spot is moved along a spiral to ground between a beach and a summit', () => {
    let moved = 0;
    for (const type of solid) {
      const spec = generatedSpecOf(rowOf(type), type);
      const hosted = hostedSpecOf(spec);
      const here = heightOn(hosted.hosted, hosted.round.at);
      const found = dryLandNear(hosted.hosted, spec.round.at);
      if (found) {
        expect(hosted.round.at).toEqual(found);
        expect(here, type).toBeGreaterThanOrEqual(DRY.least);
        expect(here, type).toBeLessThanOrEqual(DRY.most);
        // (a unit direction, and the same one every time)
        expect(Math.hypot(...found)).toBeCloseTo(1, 12);
        expect(dryLandNear(hosted.hosted, spec.round.at)).toEqual(found);
        if (found.some((v, i) => v !== spec.round.at[i])) moved++;
      } else expect(hosted.round.at).toEqual(spec.round.at);
      // the chart's own middle is that ground
      expect(planetField(hosted).heightAt(0, 0)).toBe(here);
    }
    // (the ocean row's old spot is in Astra's sea: at least it was moved)
    expect(moved).toBeGreaterThan(0);
    // a spot already on dry land is kept where it is
    const rock = hostedSpecOf(generatedSpecOf(rowOf('rock'), 'rock'));
    expect(dryLandNear(rock.hosted, rock.round.at)).toEqual(rock.round.at);
  });

  it('keeps its places round the spot as far off and the same way as they were, on gentle dry ground', () => {
    let seen = 0;
    for (const type of solid) {
      const spec = generatedSpecOf(rowOf(type), type);
      const hosted = hostedSpecOf(spec);
      expect(hosted.pois.map((p) => p.id)).toEqual(spec.pois.map((p) => p.id));
      const chart = chartOf(hosted.round.at, hosted.round.radius);
      for (const [i, p] of hosted.pois.entries()) {
        // (its offset is the one it had on the site's chart, in metres)
        expect(p.off).toEqual(spec.pois[i].at);
        // charted where its direction is, within a spiral's reach of that offset
        const [x, z] = chart.toChart(p.dir);
        expect(x).toBeCloseTo(p.at[0], 1);
        expect(z).toBeCloseTo(p.at[1], 1);
        expect(Math.hypot(p.at[0] - p.off[0], p.at[1] - p.off[1])).toBeLessThanOrEqual(GENTLE.step * Math.sqrt(GENTLE.tries) + 1);
        if (gentleNear(hosted.hosted, chart, p.off, p.r)) {
          const h = heightOn(hosted.hosted, p.dir);
          expect(h).toBeGreaterThanOrEqual(DRY.least);
          seen++;
        }
      }
      // chartedAt round another spot moves them with it, the same metres off
      const far = chart.toDir(250000, -90000);
      const moved = chartedAt(hosted, far);
      expect(moved).toEqual(placedRound(hosted, far));
      expect(moved.round.at).toEqual(far);
      expect(moved.pois.map((p) => p.off)).toEqual(hosted.pois.map((p) => p.off));
    }
    expect(seen).toBeGreaterThan(3);
  });

  it('puts the sea at Astra’s datum', () => {
    const spec = generatedSpecOf(rowOf('ocean'), 'ocean');
    expect(hostedSpecOf(spec).water.level).toBe(0);
  });

  it('stands on terrainHeight itself: the field’s height is Astra’s for the chart point’s direction, to the bit', () => {
    for (const type of solid) {
      const spec = hostedSpecOf(generatedSpecOf(rowOf(type), type));
      const field = planetField(spec);
      const chart = chartOf(spec.round.at, spec.round.radius);
      const { k, seed, radiusKm, climate } = spec.hosted;
      for (const [x, z] of [[0, 0], [12.5, -7], [-830, 2400], [41000, -3900], [-900000, 640000]]) {
        const [dx, dy, dz] = chart.toDir(x, z);
        const want = terrainHeight({ x: dx, y: dy, z: dz }, k, seed, radiusKm, false, climate) * radiusKm * 1000;
        expect(field.heightAt(x, z), `${type} ${x},${z}`).toBe(want);
        expect(heightOn(spec.hosted, [dx, dy, dz])).toBe(want);
        expect(Number.isFinite(want)).toBe(true);
      }
      expect(planetField(spec)).toBe(hostedField(spec) === field ? field : planetField(spec));
    }
  });

  it('makes whole leaves whose edges meet their neighbours’, with no tint, climate or clutter of the site’s', () => {
    const spec = hostedSpecOf(generatedSpecOf(rowOf('rock'), 'rock'));
    const field = planetField(spec);
    const n = 33;
    const a = makeLeaf(spec, leafOf(MAX_DEPTH, 0, 0), { n, field, tier: 'high' });
    const b = makeLeaf(spec, leafOf(MAX_DEPTH, 1, 0), { n, field, tier: 'high' });
    expect(a.heights.length).toBe(n * n);
    expect(a.tints).toBeNull();
    expect(a.clutter.length).toBe(0);
    for (const h of a.heights) expect(Number.isFinite(h)).toBe(true);
    // the east edge of one is the west edge of the next: the same samples of the same field
    for (let iz = 0; iz < n; iz++) expect(a.heights[iz * n + (n - 1)]).toBe(b.heights[iz * n]);
    // and the ground is land a ship can stand on: not one flat sheet over a leaf
    const lo = Math.min(...a.heights), hi = Math.max(...a.heights);
    expect(hi - lo).toBeGreaterThan(0);
    expect(hi - lo).toBeLessThan(sizeAt(MAX_DEPTH) * 20);
  });
});
