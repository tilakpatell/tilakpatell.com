import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { ARCHETYPES, FAMILIES, archetypeOf, familyOf, mouthIn, mouthOf, stationKindOf, stationModelOf } from './stationKit';
import { PLANS, lengthOf, planned } from './stationPlans';
import { MAP_METRE } from '../../../data/hulls';
import { MOUTH } from '../../../data/stationSizes';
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

  it('has a station for every family and archetype and nothing else, each a plan built from the kit, no model of it left', () => {
    const want = FAMILIES.flatMap((f) => ARCHETYPES[f].map((a) => stationModelOf(f, a))).sort();
    expect(Object.keys(STATION_MODELS).sort()).toEqual(want);
    expect(Object.keys(PLANS).sort()).toEqual(want);
    for (const m of want) {
      for (const cut of ['', 'lo']) {
        const file = new URL(`../../../../public/models/universe/stations/${m.replace(/^st-/, '')}${cut}.glb`, import.meta.url);
        // (its old generated model is gone from the site: nothing fetches it)
        expect(existsSync(file), file).toBe(false);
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

  it('has a hangar mouth on every station, inside its box, opening sideways, built into its plan', () => {
    const models = Object.keys(STATION_MODELS);
    for (const model of models) expect(planned(model), model).toBe(true);
    for (const model of models) {
      const { at, face, r } = mouthIn(model);
      const L = lengthOf(model);
      for (const v of at) expect(Math.abs(v), model).toBeLessThanOrEqual(L / 2);
      expect(Math.hypot(...face), model).toBeCloseTo(1, 9);
      expect(face[1], model).toBe(0);
      expect(r, model).toBeCloseTo(MOUTH.freighter.width / 2, 9);
    }
  });

  it('puts a station’s mouth where the map draws it: turned, tipped and its plan’s metres on the one ruler, whatever its size, as three.js would', () => {
    const at = [1000, -40, 250];
    for (const id of ids.slice(0, 40)) {
      const kind = stationKindOf({ id }, area(['core', 'rift', 'maelstrom', 'haven'][id.length % 4]));
      const got = mouthOf(kind, at, 25);
      expect(mouthOf(kind, at, 36)).toEqual(got); // (a planned station is its plan's size: its row's size sizes nothing of it)
      const mouth = mouthIn(kind.model);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(kind.tilt[0], kind.yaw, kind.tilt[1]));
      const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), q, new THREE.Vector3(MAP_METRE, MAP_METRE, MAP_METRE));
      const want = new THREE.Vector3(...mouth.at).applyMatrix4(m);
      expect(new THREE.Vector3(...got.at).distanceTo(want)).toBeLessThan(1e-9);
      expect(new THREE.Vector3(...got.face).distanceTo(new THREE.Vector3(...mouth.face).applyQuaternion(q))).toBeLessThan(1e-12);
      expect(got.r).toBeCloseTo(mouth.r * MAP_METRE, 9);
    }
    // (the built station: its cradle under the pole, as big as it's drawn)
    expect(mouthOf(null, [0, 10, 0], 20)).toEqual({ at: [0, 10 - 0.79 * 20, 0], face: [0, -1, 0], r: 0.17 * 20 });
  });
});
