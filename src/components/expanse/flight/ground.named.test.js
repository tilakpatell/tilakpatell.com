import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createGround } from './ground';
import { fakeWorkers } from './fixtures/ground';
import { STRIP } from './look';
import { planetSpecOf } from './planets';
import { createOrigin } from '../../../runtime/origin';
import { createEvents } from '../../../runtime/runtime';
import { hostedField } from '../../../lib/land/flight/hosted';
import { makeLeaf } from '../../../lib/land/flight/leafMesh';

// A named world on Astra's ground keeps every scattered model it had, dressed as it was: only the ground changes
// (the owner, 2026-12-15: "stop replacing models ... if I made it dont change things").

function fakeRt() {
  const renderer = { toneMapping: 0, toneMappingExposure: 1, shadowMap: { enabled: true }, render() {} };
  const workers = fakeWorkers();
  workers.define = () => {};
  return { gfx: { renderer }, quality: { tier: 'ultra' }, input: { bind() {}, unbind() {} }, workers, origin: createOrigin(), events: createEvents() };
}

const poolsOf = (spec) => {
  const scene = new THREE.Scene();
  const ground = createGround(scene, { rt: fakeRt(), spec, tier: 'mid', palette: STRIP });
  const out = {};
  scene.traverse((o) => {
    if (o.isInstancedMesh && /^flight-(rock|spire|debris)$/.test(o.name)) out[o.name] = { colour: o.material.color.getHexString(), cap: o.instanceMatrix.count, verts: o.geometry.attributes.position.count };
  });
  ground.dispose();
  return out;
};

describe('Tatooine’s scattered models on Astra’s ground', () => {
  const made = planetSpecOf('tatooine');
  const astra = planetSpecOf('tatooine', { asAstra: true });

  it('are the same pools, the same shapes and the same colours as on its hand-made ground', () => {
    expect(astra.hosted).toBeTruthy();
    const was = poolsOf(made);
    expect(Object.keys(was).sort()).toEqual(['flight-debris', 'flight-rock', 'flight-spire']);
    expect(poolsOf(astra)).toEqual(was);
  });

  it('stand on Astra’s height, as many a leaf as the same rule gives', () => {
    const field = hostedField(astra);
    const leaf = { key: 'k', size: 256, d: 6, x0: 0, z0: 0 };
    const rows = makeLeaf(astra, leaf, { n: 33, field, tier: 'ultra' }).clutter;
    expect(rows.length).toBeGreaterThan(0);
    // (a row is six numbers: x, its foot's height, z, its turn, its scale, its kind. Its foot is sunk a little into
    // Astra's ground under it, never floating over it and never buried)
    expect(rows.length % 6).toBe(0);
    for (let i = 0; i < rows.length; i += 6) expect(Math.abs(rows[i + 1] - field.heightAt(rows[i], rows[i + 2])), `row ${i / 6}`).toBeLessThan(1.5);
  });
});
