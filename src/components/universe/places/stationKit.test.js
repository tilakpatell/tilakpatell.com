import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { ARCHETYPES, FAMILIES, MOUTHS, MOUTH_GLOW, SPAN, archetypeOf, familyOf, mouthIn, mouthOf, stationKindOf, stationModelOf, stationUrl } from './stationKit';
import { PLANS, planned } from './stationPlans';
import { AREAS } from '../market/areas';
import { stationFor } from '../market/trade';
import { STATION_MODELS } from '../../../../scripts/meshy-stations.mjs';

const area = (id) => ({ id, kind: AREAS[id].kind });
const ids = Array.from({ length: 400 }, (_, i) => `E:${i % 37},${-i % 23}:w${10000 + i}`);

describe('a station’s look', () => {
  it('is its area’s family: Rick and Morty’s in the Curve and its Rift, Star Wars’ at the Maelstrom and in its galaxy', () => {
    expect(familyOf(area('rift'))).toBe('rm');
    expect(familyOf(area('curve'))).toBe('rm');
    expect(familyOf(area('maelstrom'))).toBe('sw');
    expect(familyOf(area('starwars'))).toBe('sw');
    for (const id of ['core', 'heroes', 'oldroads', 'earthside', 'stage', 'arcade', 'ice', 'reef', 'grave', 'haven', 'cradle', 'deep', 'forge']) expect(familyOf(area(id)), id).toBe('own');
    expect(familyOf(null)).toBe('own');
  });

  it('wears the market’s own type, or a haven’s or a graveyard’s look, only ever one the family has', () => {
    for (const id of Object.keys(AREAS)) {
      for (const sid of ids.slice(0, 60)) {
        const a = area(id);
        const k = stationKindOf({ id: sid }, a);
        expect(ARCHETYPES[k.family]).toContain(k.archetype);
        if (id === 'haven' || id === 'grave') expect(k.archetype).toBe(id);
        else expect(k.archetype).toBe(k.type);
      }
    }
    // (the type the dock's market reads for the same station: market/trade.js's stationFor, at the Core)
    for (const sid of ids) expect(stationKindOf({ id: sid }, stationFor({ id: sid, cube: [0, 0, 0] }).area).type).toBe(stationFor({ id: sid, cube: [0, 0, 0] }).type);
    expect(archetypeOf('mining', area('rift'))).toBe('mining');
    expect(archetypeOf('nonsense', area('rift'))).toBe('frontier');
  });

  it('has a station for every family and archetype and nothing else: a plan built from the kit, or a model made and its light cut', () => {
    const want = FAMILIES.flatMap((f) => ARCHETYPES[f].map((a) => stationModelOf(f, a))).sort();
    expect(Object.keys(STATION_MODELS).sort()).toEqual(want);
    for (const m of Object.keys(PLANS)) expect(want, m).toContain(m);
    for (const m of want) {
      for (const light of [false, true]) {
        const file = new URL(`../../../../public${stationUrl(m, { light })}`, import.meta.url);
        // (a planned station's old model is gone from the site: nothing fetches it)
        expect(existsSync(file), file).toBe(!planned(m));
      }
    }
  });

  it('is turned and tinted by its own seed: the same station alike every time, two of a kind not alike', () => {
    const a = area('core');
    const k = stationKindOf({ id: ids[0] }, a);
    expect(stationKindOf({ id: ids[0] }, a)).toEqual(k);
    expect(k.yaw).toBeGreaterThanOrEqual(0);
    expect(k.yaw).toBeLessThan(Math.PI * 2);
    for (const t of k.tilt) expect(Math.abs(t)).toBeLessThanOrEqual(0.15);
    const kinds = ids.map((id) => stationKindOf({ id }, a));
    for (const s of kinds) {
      for (const c of s.tint) {
        expect(c).toBeGreaterThanOrEqual(0.82);
        expect(c).toBeLessThanOrEqual(1);
      }
    }
    const yaws = new Set(kinds.map((s) => s.yaw.toFixed(3)));
    expect(yaws.size).toBeGreaterThan(ids.length * 0.95);
    // (every archetype turns up in the core, some time)
    expect(new Set(kinds.map((s) => s.archetype)).size).toBeGreaterThanOrEqual(4);
  });

  it('points at its file, and its light cut beside it', () => {
    expect(stationUrl('st-sw-military')).toBe('/models/universe/stations/sw-military.glb');
    expect(stationUrl('st-own-haven', { light: true })).toBe('/models/universe/stations/own-havenlo.glb');
  });

  it('has a hangar mouth on every station, inside its box, opening sideways: read off a Meshy model, built into a plan', () => {
    const models = Object.keys(STATION_MODELS);
    expect(Object.keys(MOUTHS).sort()).toEqual(models.filter((m) => !planned(m)).sort());
    for (const model of models) {
      const { at, face, r } = mouthIn(model);
      for (const v of at) expect(Math.abs(v), model).toBeLessThanOrEqual(0.5);
      expect(Math.hypot(...face), model).toBeCloseTo(1, 9);
      expect(face[1], model).toBe(0);
      expect(r, model).toBeGreaterThan(0.04);
      expect(r, model).toBeLessThanOrEqual(0.15);
    }
    for (const f of FAMILIES) expect(MOUTH_GLOW[f]).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('puts a station’s mouth where the map draws it: turned, tipped and SPAN × its size across, as three.js would', () => {
    const at = [1000, -40, 250];
    for (const id of ids.slice(0, 40)) {
      const kind = stationKindOf({ id }, area(['core', 'rift', 'maelstrom', 'haven'][id.length % 4]));
      const got = mouthOf(kind, at, 25);
      const mouth = mouthIn(kind.model);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(kind.tilt[0], kind.yaw, kind.tilt[1]));
      const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), q, new THREE.Vector3(25 * SPAN, 25 * SPAN, 25 * SPAN));
      const want = new THREE.Vector3(...mouth.at).applyMatrix4(m);
      expect(new THREE.Vector3(...got.at).distanceTo(want)).toBeLessThan(1e-9);
      expect(new THREE.Vector3(...got.face).distanceTo(new THREE.Vector3(...mouth.face).applyQuaternion(q))).toBeLessThan(1e-12);
      expect(got.r).toBeCloseTo(mouth.r * 25 * SPAN, 9);
    }
    // (the built station: its cradle under the pole, as big as it's drawn)
    expect(mouthOf(null, [0, 10, 0], 20)).toEqual({ at: [0, 10 - 0.79 * 20, 0], face: [0, -1, 0], r: 0.17 * 20 });
  });
});
