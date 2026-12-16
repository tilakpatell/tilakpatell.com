// Every ship's finest cut carries its PBR maps (colour, normal, metal-rough) at
// FLOOR or more, and every ship loader dresses it in shadow (lib/three/shipLook.js).
// SHORT records what each file still lacks without its sidecar maps
// (docs/superpowers/evidence/ship-pbr/README.md). It may only shrink: a ship that
// passes must leave it, and a ship not on it must pass.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bindPlates } from '../src/components/galaxy/hullPlates';
import { auditFile, shipFiles } from './ship-audit.mjs';

const ROOT = join(import.meta.dirname, '..');
export const FLOOR = 1024; // the colour map's longest side on a ship's Ultra or High cut

// Keep the file check strict even where a sidecar fills the gap at runtime.
// A future replacement with complete maps must come off this list.
const SHORT = {
  '/models/galaxy/hq/nebulon.glb': 'no metal-rough',
  '/models/galaxy/executor.glb': 'no normal, 512 colour',
  '/models/galaxy/shuttle.glb': 'no maps (Sketchfab)',
  '/models/galaxy/lightcruiser.glb': 'the fleet cut at 256',
  '/models/galaxy/gozanti.glb': 'no metal-rough, 512 colour',
  '/models/galaxy/lucrehulk.glb': 'the fleet cut at 256',
  '/models/galaxy/coreship.glb': 'colour only at 512',
  '/models/galaxy/delta7.glb': '512 colour',
  '/models/galaxy/freighter.pbr.glb': '512 colour, its own: the plates lay their detail over it at run time',
  '/models/galaxy/transport.glb': 'no normal, 512 colour',
  '/models/galaxy/ig2000.glb': 'colour only',
};

const top = shipFiles(ROOT).filter((f) => ['max', 'ultra', 'high'].includes(f.level) && existsSync(join(ROOT, 'public', f.url)));

describe('every ship is served with its PBR maps', () => {
  it('reads the ships', () => expect(top.length).toBeGreaterThan(40));

  for (const { kind, url } of top) {
    it(`${kind}: ${url}`, async () => {
      const a = await auditFile(join(ROOT, 'public', url));
      const ok = (a.maps.baseColor ?? 0) >= FLOOR && a.maps.normal > 0 && a.maps.metalRough > 0;
      if (SHORT[url]) expect(ok, `${url} now passes: take it off SHORT`).toBe(false);
      else expect({ url, ...a.maps, ok }).toMatchObject({ ok: true });
    });
  }

  // The GLBs stay small. Check the names from their actual material tables
  // against the same code that binds the plates to their near copies. The
  // sidecars, dimensions and projections are checked in hullPlates.test.js.
  for (const { kind, url } of top.filter(({ url }) => SHORT[url] && url.startsWith('/models/galaxy/'))) {
    it(`${kind}: binds the plate maps to the shipped hull`, () => {
      const data = readFileSync(join(ROOT, 'public', url));
      const { materials } = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)));
      const root = new THREE.Group();
      const plates = { colour: new THREE.Texture(), normal: new THREE.Texture(), orm: new THREE.Texture() };
      for (const { name, pbrMetallicRoughness } of materials) {
        const map = pbrMetallicRoughness?.baseColorTexture ? new THREE.Texture() : null;
        root.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name, map })));
      }
      // (a baked finest cut, galaxy/models.js's PBR, keeps its own maps: the plates as detail over them)
      const own = url.endsWith('.pbr.glb');
      bindPlates(root, kind, plates, { own });
      const clad = root.children.filter((o) => o.geometry.attributes.uv3);
      expect(clad.length).toBeGreaterThan(0);
      for (const { material: m } of clad) {
        if (own && m.map !== plates.colour) {
          expect(m.plateColourMap).toBe(plates.colour);
          expect(m.plateReliefMap).toBe(plates.normal);
          continue;
        }
        expect(m.map).toBeTruthy();
        expect(m.normalMap).toBe(plates.normal);
        expect(m.roughnessMap).toBe(plates.orm);
        expect(m.metalnessMap).toBe(plates.orm);
        expect(m.metalness).toBeGreaterThan(0);
      }
    });
  }

  it('lists no ship that is not served', () => {
    for (const url of Object.keys(SHORT)) expect(top.map((f) => f.url)).toContain(url);
  });
});

describe('every ship loader dresses its ship in shadow and its layers', () => {
  for (const file of ['src/components/galaxy/models.js', 'src/components/universe/heroModel.js']) {
    it(file, () => expect(readFileSync(join(ROOT, file), 'utf8')).toMatch(/dressShip\(/));
  }
});
