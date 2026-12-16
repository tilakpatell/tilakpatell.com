import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { loadDestroyer } from '../../lib/three/destroyer';
import { bankOf } from '../../lib/three/engineBank';
import { taughtNozzles } from '../../lib/three/nozzleGlow';
import { SUN } from '../../lib/three/pictureRules';
import { exterior } from './exterior';

vi.mock('../../lib/three/destroyer', async (original) => ({ ...await original(), loadDestroyer: vi.fn() }));

it('lights the exterior tour with the sky and both shadow maps and gives its renderer back', async () => {
  const ship = new T.Group();
  ship.name = 'Imperial_II';
  ship.userData.destroyer = true;
  const plate = new T.Mesh(new T.BoxGeometry(960, 480, 1600), new T.MeshStandardMaterial({ name: 'Painted alloy', map: new T.Texture() }));
  plate.name = 'Hull';
  plate.material.userData.destroyer = true;
  plate.geometry.setAttribute('_ao', new T.Uint8BufferAttribute(new Uint8Array(24), 1, true));
  plate.geometry.userData.aoMean = 0.8;
  ship.add(plate);
  loadDestroyer.mockResolvedValueOnce(ship);
  const loader = vi.spyOn(T.TextureLoader.prototype, 'loadAsync').mockImplementation(async () => new T.Texture());
  const renderer = {
    domElement: new EventTarget(), extensions: { has: () => true },
    shadowMap: { enabled: false, type: T.BasicShadowMap },
    capabilities: { maxTextureSize: 4096, maxSamples: 4 },
    toneMapping: T.ACESFilmicToneMapping, toneMappingExposure: 1,
    getDrawingBufferSize: (size) => size.set(640, 360),
    getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    setRenderTarget: vi.fn(), render: vi.fn(), autoClear: true,
  };
  const room = await exterior(null, { renderer, reduced: true });
  const { scene, camera } = room;
  const sky = scene.environment;
  expect(sky.mapping).toBe(T.EquirectangularReflectionMapping);
  expect(sky.colorSpace).toBe(T.SRGBColorSpace);
  expect(scene.environmentIntensity).toBeGreaterThan(0);
  const disposed = vi.spyOn(sky, 'dispose');
  expect(scene.getObjectByName('Ventral bay').isPointLight).toBe(true);
  // its engines are a bank on its own hull (lib/three/engineBank.js): a light a nozzle for all seven bells, in the
  // hull's own shader on every level, and no point light standing aft of a mouth
  expect(scene.getObjectByName('Engine bank').isMesh ?? false).toBe(false);
  expect(bankOf(ship).lights()).toHaveLength(7);
  expect(taughtNozzles(plate.material)?.count).toBe(7);
  expect(ship.children.some((o) => o.isPointLight && o.position.z > 700)).toBe(false);
  expect(plate.material.emissiveMap).toBeNull();
  expect(plate.material.emissive.getHex()).toBe(0);
  const lights = scene.children.filter((o) => o.isLight);
  expect(lights).toHaveLength(1);
  const [sun] = lights;
  expect(sun.intensity).toBe(SUN);
  expect(sun.castShadow && plate.castShadow && plate.receiveShadow).toBe(true);
  expect(sun.shadow.camera.right - sun.shadow.camera.left).toBeGreaterThan(1600);
  expect(plate.material.defines.SL_AO).toBeDefined();
  for (const view of room.spots) {
    camera.position.fromArray(view.position);
    camera.lookAt(...view.target);
    room.select(view);
    room.draw(() => false, 0);
  }
  expect(renderer.render).toHaveBeenCalledTimes(1 + room.spots.length * 2);
  const shader = { ...T.ShaderLib.standard, uniforms: {} };
  plate.material.onBeforeCompile(shader, renderer);
  expect(shader.uniforms.uDetailDepth.value.isDepthTexture).toBe(true);
  expect(shader.uniforms.uSlLift.value).toBe(1.25);
  room.dispose();
  expect(disposed).toHaveBeenCalledOnce();
  expect(scene.environment).toBe(null);
  expect(renderer.shadowMap).toEqual({ enabled: false, type: T.BasicShadowMap });
  expect(renderer.toneMapping).toBe(T.ACESFilmicToneMapping);
  expect(renderer.toneMappingExposure).toBe(1);
  loader.mockRestore();
});
