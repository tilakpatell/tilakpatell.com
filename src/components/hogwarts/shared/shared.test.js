import { describe, expect, it } from 'vitest';
import { ANCHORS_C as WORLD_ANCHORS, SPAWN as WORLD_SPAWN } from '../module';
import { BEHIND } from '../rules/behind';
import { placeById } from '../rules/places';
import { SAVE as WORLD_SAVE, landsInArrival as worldLands, migrate as worldMigrate } from '../rules/save';
import { WALK } from '../rules/walk';
import { heightAt } from '../world/terrain';
import { shotFor } from '../world/arrival/shots';
import * as castle from './castle';
import * as cutscene from './cutscene';
import * as duel from './duel';

// Hogwarts' face: exactly these names and nothing else, so a world that
// reads Hogwarts through it knows what it may lean on
const FACE = [
  [castle, ['CASTLE_SIZE', 'castleParts']],
  [cutscene, ['ANCHORS_C', 'SAVE', 'SPAWN', 'arrivalShot', 'groundAt', 'landsInArrival', 'migrate', 'openingPose', 'stationAt']],
  [duel, ['BASE', 'CARRY', 'DUEL', 'NEUTRAL', 'artOf', 'backfires', 'castArt', 'foundById', 'lands', 'modsOf', 'reach', 'side', 'why']],
];

describe('hogwarts/shared', () => {
  it.each(FACE.map(([mod, names], i) => [i, mod, names]))('face %i lends exactly its names', (_, mod, names) => {
    expect(Object.keys(mod).sort()).toEqual([...names].sort());
    for (const n of names) expect(['function', 'object', 'number']).toContain(typeof mod[n]);
  });
});

// what the entry cutscene may lean on: the very numbers the world uses, so the film and the world cannot drift
describe('hogwarts/shared/cutscene', () => {
  it('lends the world’s own anchors, spawn and save', () => {
    expect(cutscene.ANCHORS_C).toBe(WORLD_ANCHORS);
    expect(cutscene.SPAWN).toBe(WORLD_SPAWN);
    expect(cutscene.SAVE).toBe(WORLD_SAVE);
    expect(cutscene.landsInArrival).toBe(worldLands);
    expect(cutscene.migrate).toBe(worldMigrate);
    expect(cutscene.groundAt).toBe(heightAt);
  });

  it('keeps the Astronomy Tower’s crown over its place and the station at its place', () => {
    const [cx, , cz] = cutscene.ANCHORS_C.crown;
    expect([cx, cz]).toEqual(placeById('astronomy-tower').at);
    const [x, y, z] = cutscene.stationAt();
    expect([x, z]).toEqual(placeById('station').at);
    expect(y).toBe(heightAt(x, z));
  });

  it('opens a later visit behind the walker on the lawn, at its eye', () => {
    const [x, z] = cutscene.SPAWN.at;
    const eye = [x, heightAt(x, z) + WALK.eye, z];
    const { at, look, fov } = cutscene.openingPose();
    const f = [-Math.sin(cutscene.SPAWN.yaw), 0, -Math.cos(cutscene.SPAWN.yaw)];
    const { back, up, reach } = BEHIND.foot;
    expect(fov).toBe(55);
    for (let i = 0; i < 3; i++) {
      expect(at[i]).toBeCloseTo(eye[i] + (i === 1 ? up : 0) - f[i] * back, 6);
      expect(look[i]).toBeCloseTo(eye[i] + f[i] * reach, 6);
    }
  });

  it('opens a first visit on the arrival’s first shot', () => {
    expect(cutscene.arrivalShot()).toEqual(shotFor('station', 0));
  });
});
