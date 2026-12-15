// Run the actual export through three and the same two dressing stages as flight.
// Node can load a local blob. Only the browser image decoder needs a substitute.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { SRGBColorSpace, NoColorSpace } from 'three';
import { budget } from '../../lib/budgets';
import { imperialHull } from '../../lib/three/imperial';
import { loadGLTF } from '../../lib/three/gltfCache';
import { lighterUrl } from '../../lib/three/lighter';
import { heroFile, loadHeroModel } from './heroModel';
import { buildShip } from './shipModels';

vi.mock('../../lib/three/gltfCache', async (original) => ({ ...await original(), loadGLTF: vi.fn() }));

async function parse(file) {
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 256, height: 256 }));
  const bytes = readFileSync(new URL('../../../public' + file, import.meta.url));
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '');
}

const master = imperialHull('destroyer', 'near', 'ultra').url;
const small = lighterUrl(master, 512);
const far = imperialHull('destroyer', 'far').url;

describe('the captain’s own Imperial II', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it.each([['ultra', master], ['low', small]])('keeps the exported material through loading, mounting, flight and parking on %s', async (level, file) => {
    const original = await parse(file);
    loadGLTF.mockResolvedValueOnce(original);
    const ao = readFileSync(new URL('../../lib/three/destroyerAO.bin', import.meta.url));
    vi.stubGlobal('fetch', async () => new Response(ao));
    const root = await loadHeroModel(heroFile('destroyer', master, level));
    expect(loadGLTF.mock.calls).toEqual([[file]]);
    const ship = buildShip('destroyer');
    ship.mount(ship.dress(root));
    const hull = root.getObjectByName('Hull');
    const paint = hull.material;
    expect(paint.map?.colorSpace).toBe(SRGBColorSpace);
    expect(paint.normalMap?.colorSpace).toBe(NoColorSpace);
    expect(paint.roughnessMap?.colorSpace).toBe(NoColorSpace);
    expect(paint.metalnessMap).toBe(paint.roughnessMap);
    expect(paint.vertexColors).toBe(true);
    expect(paint.color.toArray()).toEqual([0.89, 0.9, 0.95]);
    expect(paint.metalness).toBe(1);
    expect(paint.roughness).toBe(1);
    expect(ship.group.userData.destroyer).toBe(true);
    expect(hull.geometry.getAttribute('_ao')?.count).toBe(hull.geometry.getAttribute('position').count);
    let triangles = 0;
    const lamps = [];
    root.traverse(o => {
      if (o.isPointLight) lamps.push(o);
      if (!o.isMesh) return;
      triangles += o.geometry.index.count / 3 * o.count;
      expect(o.castShadow && o.receiveShadow, o.name).toBe(true);
      expect(o.material.envMapIntensity, o.name).toBe(1);
      if (o.material.name === 'Service galleries') {
        const source = original.scene.getObjectByName(o.name);
        const stride = level === 'low' ? 4 : 1;
        expect(o.count).toBe(Math.ceil(source.count / stride));
        expect(o.instanceMatrix.getX(1)).toBe(source.instanceMatrix.getX(stride));
        expect(o.instanceColor.getX(1)).toBe(source.instanceColor.getX(stride));
        expect(o.geometry.attributes._ao.getX(1)).toBe(source.geometry.attributes._ao.getX(stride));
        expect(o.instanceColor?.count).toBe(o.count);
        // (the file's own factors, whatever its bake: #2697 moved them into packed maps)
        expect(o.material).toMatchObject({ roughness: source.material.roughness, metalness: source.material.metalness, roughnessMap: expect.anything() });
      }
    });
    // Colour, the key's shadow and the tighter deck cascade.
    expect(2 * triangles + hull.geometry.index.count / 3).toBeLessThan(budget(level).tris);
    expect(lamps).toHaveLength(3);
    expect(lamps.every(l => l.distance > 0 && l.intensity > 0)).toBe(true);
    const casings = original.scene.getObjectByName('Reactor_and_bells').material;
    expect(root.getObjectByName('Reactor_and_bells').material).toMatchObject({ roughness: casings.roughness, metalness: casings.metalness });
    for (const power of [0, 1, null]) {
      if (power === null) ship.park(true);
      else ship.setThrottle(power);
      for (const name of ['Hull', 'Reactor_and_bells', 'cast', 'tube', 'box', 'cyl']) {
        const m = root.getObjectByName(name).material;
        expect(m.map?.colorSpace, name).toBe(SRGBColorSpace);
        expect(m.emissiveMap, name).toBeNull();
        expect(m.emissive.getHex(), name).toBe(0);
      }
      for (const [name, strength, colour] of [['Drives', 3.6, [0.93, 1, 1]], ['Drive_vanes', 1.2, [0.48, 0.73, 1]]]) {
        const m = root.getObjectByName(name).material;
        expect(m.emissiveMap?.colorSpace).toBe(SRGBColorSpace);
        expect(m.emissive.toArray()).toEqual(colour);
        expect(m.emissiveIntensity).toBe(power === null ? 0 : strength);
      }
    }
    ship.park(false);
    expect(root.getObjectByName('Drives').material.emissiveIntensity).toBe(3.6);
    ship.dispose();
  });

  it('retains the fleet silhouette if the close cut fails on Low', async () => {
    loadGLTF.mockResolvedValueOnce(null).mockResolvedValueOnce(await parse(far));
    expect(await loadHeroModel(far)).toBeTruthy();
    expect(loadGLTF.mock.calls).toEqual([[small], [far]]);
  });
});
