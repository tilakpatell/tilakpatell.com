import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SKY_REFLECT, captureClock, createSkyReflect, reflectTier } from './skyReflect';

// a frame's ticks till one draws a face, and the faces a run of frames draws
const run = (clock, frames, dt, opts) => Array.from({ length: frames }, () => clock.tick(dt, opts));

describe('what metal reflects, taken from the sky round the ship', () => {
  it('takes a sharper cube where the chip can, none on the weakest tier', () => {
    expect(reflectTier({ level: 'high' })).toBe(SKY_REFLECT.high);
    expect(reflectTier({ level: 'mid' })).toBe(SKY_REFLECT.mid);
    expect(reflectTier({ small: true, level: 'high' })).toBe(SKY_REFLECT.mid);
    expect(reflectTier({ level: 'low' })).toBe(SKY_REFLECT.low);
    expect(SKY_REFLECT.low.every).toBeGreaterThan(SKY_REFLECT.mid.every);
    expect(SKY_REFLECT.high.size).toBeGreaterThan(SKY_REFLECT.mid.size);
  });

  it('gives Ultra a sharper cube, taken more often, and its environment made at that size', () => {
    expect(reflectTier({ level: 'ultra' })).toBe(SKY_REFLECT.ultra);
    expect(reflectTier({ small: true, level: 'ultra' })).toBe(SKY_REFLECT.mid);
    expect(SKY_REFLECT.ultra.size).toBeGreaterThan(SKY_REFLECT.high.size);
    expect(SKY_REFLECT.ultra.every).toBeLessThan(SKY_REFLECT.high.every);
    expect(SKY_REFLECT.ultra.pmrem).toBe(SKY_REFLECT.ultra.size);
    // (below Ultra the environment stays at fromScene's own 256: no level made more blurred than it was)
    for (const l of ['high', 'mid', 'low']) expect(SKY_REFLECT[l].pmrem).toBe(256);
  });

  it('draws nothing till the sky is made, then a face a frame at once, whole on the sixth', () => {
    const clock = captureClock({ every: 3 });
    expect(run(clock, 5, 0.016, { ready: false })).toEqual([-1, -1, -1, -1, -1]);
    const faces = [];
    const whole = [];
    for (let i = 0; i < 6; i++) {
      faces.push(clock.tick(0.016));
      whole.push(clock.whole());
    }
    expect(faces).toEqual([0, 1, 2, 3, 4, 5]);
    expect(whole).toEqual([false, false, false, false, false, true]);
    // (and no more till `every` has gone by)
    expect(run(clock, 10, 0.1)).toEqual(Array(10).fill(-1));
    expect(clock.whole()).toBe(false);
    expect(run(clock, 25, 0.1).filter((f) => f >= 0)[0]).toBe(0);
  });

  it('takes the sky again at once when a jump has made it anew, or when asked', () => {
    const clock = captureClock({ every: 60 });
    run(clock, 6, 0.016);
    expect(run(clock, 3, 0.016)).toEqual([-1, -1, -1]);
    // (a jump: the sky being made, then made)
    run(clock, 4, 0.016, { ready: false });
    expect(clock.tick(0.016)).toBe(0);
    run(clock, 5, 0.016);
    expect(SKY_REFLECT.ultra.every).toBe(6);
    expect(SKY_REFLECT.high.every).toBe(9);
    expect(SKY_REFLECT.mid.every).toBe(15);
    expect(SKY_REFLECT.low.every).toBe(24);
    expect(clock.tick(0.016, { soon: true })).toBe(0);
    // (asked while one draws: the next starts once it is whole)
    run(clock, 2, 0.016);
    clock.tick(0.016, { soon: true });
    run(clock, 2, 0.016);
    expect(clock.whole()).toBe(true);
    expect(clock.tick(0.016)).toBe(0);
  });

  it('holds repeat captures when moved is false while letting initial, soon and jump captures run', () => {
    const clock = captureClock({ every: 3 });
    expect(run(clock, 6, 0.016, { moved: false })).toEqual([0, 1, 2, 3, 4, 5]);
    expect(run(clock, 4, 1, { moved: false })).toEqual([-1, -1, -1, -1]);
    expect(clock.tick(0.016, { moved: true })).toBe(0);
    run(clock, 5, 0.016, { moved: false });
    expect(clock.whole()).toBe(true);
    expect(clock.tick(0.016, { soon: true, moved: false })).toBe(0);
  });

  it('draws one face of the sky into its cube a frame, in the sky’s own axes, and puts the renderer back', () => {
    const sky = new THREE.Group();
    sky.rotation.y = 0.7;
    const target = { id: 'screen' };
    const renderer = {
      coordinateSystem: THREE.WebGLCoordinateSystem,
      xr: { enabled: false },
      getRenderTarget: () => target,
      getActiveCubeFace: () => 0,
      getActiveMipmapLevel: () => 0,
      setRenderTarget: vi.fn(),
      clear: vi.fn(),
      render: vi.fn(),
    };
    const reflect = createSkyReflect({ renderer, sky, size: 16, every: 3 });
    // (the cameras ride in the sky's group, so its cube turns with it)
    expect(sky.children).toHaveLength(1);
    expect(reflect.texture.isCubeTexture || reflect.texture.isTexture).toBe(true);
    const whole = Array.from({ length: 6 }, () => reflect.step(0.016));
    expect(whole).toEqual([false, false, false, false, false, true]);
    expect(renderer.render).toHaveBeenCalledTimes(6);
    for (let i = 0; i < 6; i++) expect(renderer.render.mock.calls[i][0]).toBe(sky);
    expect(renderer.setRenderTarget.mock.calls.map((c) => c[1]).filter((_, i) => i % 2 === 0)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(renderer.setRenderTarget).toHaveBeenLastCalledWith(target, 0, 0);
    // (the scene drawn, at the ship and not the camera, the ship hidden for it and shown again)
    const scene = new THREE.Scene();
    scene.add(sky);
    sky.position.set(100, 0, 0);
    const ship = new THREE.Group();
    let seen = null;
    renderer.render.mockImplementation((root, cam) => {
      seen = { root, shipShown: ship.visible, at: cam.getWorldPosition(new THREE.Vector3()) };
    });
    const atShip = new THREE.Vector3(130, 5, -20);
    const round = createSkyReflect({ renderer, sky, root: scene, size: 16, every: 3 });
    round.step(0.016, { at: atShip, hide: [ship] });
    expect(seen.root).toBe(scene);
    expect(seen.shipShown).toBe(false);
    expect(ship.visible).toBe(true);
    expect(seen.at.distanceTo(atShip)).toBeLessThan(1e-6);
    // (just after the frame was drawn: neither the world's matrices nor the shadow map again, and both as they were after)
    renderer.shadowMap = { autoUpdate: true };
    const moved = vi.spyOn(sky, 'updateMatrixWorld');
    renderer.render.mockImplementation((root) => {
      seen = { auto: root.matrixWorldAutoUpdate, shadows: renderer.shadowMap.autoUpdate };
    });
    round.step(0.016, { at: atShip, hide: [ship], drawn: true });
    expect(moved).not.toHaveBeenCalled();
    expect(seen).toEqual({ auto: false, shadows: false });
    expect(scene.matrixWorldAutoUpdate).toBe(true);
    expect(renderer.shadowMap.autoUpdate).toBe(true);
    round.dispose();
    reflect.dispose();
    expect(sky.children).toHaveLength(0);
    expect(reflect.step(0.016)).toBe(false);
  });
});
