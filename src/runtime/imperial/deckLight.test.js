import { describe, expect, it, vi } from 'vitest';
import * as T from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { SHADOW_MAX, deckLight } from './deckLight';

describe('light through the Star Destroyer’s apertures', () => {
  it.each([['low', 512], ['mid', 1024], ['high', 2048], ['ultra', 2048]])('keeps one static shadow on %s, held to 2,048', (level, px) => {
    const scene = new T.Scene();
    const key = new T.DirectionalLight();
    key.position.set(-5, 6, -30);
    const deck = new Reflector(new T.PlaneGeometry());
    const solid = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 1);
    const glass = new T.Mesh(solid.geometry, new T.MeshStandardMaterial({ transparent: true }));
    const lamp = new T.Mesh(solid.geometry, new T.MeshBasicMaterial());
    scene.add(key, deck, solid, glass, lamp);
    const dispose = deckLight(scene, key, 14, level);
    expect(key.castShadow).toBe(true);
    expect(key.shadow.mapSize.toArray()).toEqual([px, px]);
    expect(key.shadow.autoUpdate).toBe(false);
    expect(key.shadow.needsUpdate).toBe(true);
    expect(key.shadow.camera.left).toBe(-14);
    expect(key.shadow.camera.far).toBeGreaterThan(key.position.length() + 14);
    expect(solid.castShadow && solid.receiveShadow).toBe(true);
    expect(glass.castShadow || lamp.castShadow).toBe(false);
    expect(deck.receiveShadow && deck.material.lights).toBe(true);
    expect(deck.material.uniforms.directionalShadowMatrix).toBeDefined();
    expect(deck.material.fragmentShader).toContain('shadowmask_pars_fragment');
    key.shadow.map = { dispose: vi.fn() };
    dispose();
    expect(key.shadow.map.dispose).toHaveBeenCalledOnce();
  });

  it('holds Ultra’s map to SHADOW_MAX, its offsets in the texels it is drawn at', () => {
    const light = (level) => {
      const key = new T.DirectionalLight();
      key.position.set(-5, 6, -30);
      deckLight(new T.Scene(), key, 14, level);
      return key.shadow;
    };
    const high = light('high');
    const ultra = light('ultra');
    expect(SHADOW_MAX).toBe(2048);
    expect(ultra.mapSize.x).toBe(SHADOW_MAX);
    // (the same map at the same span: the same offsets as High's)
    expect(ultra.normalBias).toBeCloseTo(high.normalBias, 9);
    expect(ultra.bias).toBeCloseTo(high.bias, 9);
    expect(ultra.autoUpdate).toBe(false);
  });
});
