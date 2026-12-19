import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { OPEN, SHEET_DEPTH, openShare, sheetDepthMaterial } from '../../lib/three/light/sheetShadow';
import { PCSS_UNIFORMS } from '../../lib/three/light/starShadow';
import { SUN_DISC, createHullShadow, sunAngle } from './hullShadow';

function rig(detail = 'high') {
  const scene = new THREE.Scene();
  const key = new THREE.DirectionalLight();
  key.position.set(30, 70, 60);
  const camera = new THREE.PerspectiveCamera(60, 1.5, 0.01, 900);
  camera.position.set(0, 0, 5);
  camera.updateMatrixWorld();
  const hero = new THREE.Group();
  const ship = new THREE.Mesh(new THREE.BoxGeometry(1, 0.35, 2), new THREE.MeshStandardMaterial());
  const pane = new THREE.Mesh(ship.geometry, new THREE.MeshStandardMaterial({ transparent: true }));
  const flare = new THREE.Mesh(ship.geometry, new THREE.MeshBasicMaterial());
  hero.add(ship, pane, flare);
  scene.add(key, key.target, camera, hero);
  const renderer = { shadowMap: { enabled: false, type: THREE.BasicShadowMap, autoUpdate: false, needsUpdate: false }, capabilities: { maxTextureSize: 4096 } };
  const shadows = createHullShadow(renderer, key, detail);
  function capital(z) {
    const holder = new THREE.Group();
    const model = ship.clone();
    model.scale.setScalar(8);
    holder.position.z = z;
    holder.add(model);
    scene.add(holder);
    return { holder, size: 16, kind: 'destroyer', model };
  }
  return { renderer, key, shadows, camera, hero, ship, pane, flare, capital };
}

describe('the sun’s size', () => {
  it('is the disc the sky draws: about 0.43° a unit of a system’s size, so the edge widens with it', () => {
    expect((sunAngle(1) * 180) / Math.PI).toBeCloseTo(0.4255, 3);
    expect(sunAngle(2)).toBeGreaterThan(sunAngle(1));
    expect(sunAngle(1)).toBeCloseTo(Math.atan(SUN_DISC), 12);
  });
  it('sets the edge’s scale as the box is fitted: tan θ in the cube', () => {
    const { shadows, hero, camera } = rig();
    shadows.frame(camera, hero, [], 1.5);
    expect(PCSS_UNIFORMS.uSlPenumbra.value).toBeCloseTo(Math.tan(sunAngle(1.5)), 9);
  });
});

describe('the first sun over the galaxy', () => {
  it('frames the flown hull as it moves and refits on a model swap', () => {
    const { renderer, key, shadows, hero, ship, pane, flare, camera } = rig();
    shadows.frame(camera, hero, []);
    expect(renderer.shadowMap).toMatchObject({ enabled: true, type: THREE.BasicShadowMap, needsUpdate: true }); // (raw depth: the star's edge)
    // (what takes the shadow takes the traced part of the finish and the star's edge; nothing of the map's look)
    for (const m of [ship.material, pane.material]) {
      expect(m.userData.slPcss).toBe('high');
      expect(m.customProgramCacheKey()).toContain('|parts:traced,aa|pcss12.20');
    }
    expect(flare.material.userData.slPcss).toBeUndefined();
    expect(key.castShadow && ship.castShadow && ship.receiveShadow).toBe(true);
    expect(pane.receiveShadow && !pane.castShadow).toBe(true);
    expect(flare.castShadow || flare.receiveShadow).toBe(false);
    const c = key.shadow.camera;
    const span = c.right - c.left;
    expect(key.shadow.normalBias).toBeCloseTo(span / 2048);
    expect(key.shadow.radius).toBe(2);
    const before = c.left;
    hero.position.x = 40;
    hero.rotation.y = 2;
    shadows.frame(camera, hero, []);
    expect(c.left).not.toBeCloseTo(before);
    expect(c.right - c.left).toBeCloseTo(span);
    const larger = ship.clone();
    larger.scale.setScalar(2);
    hero.add(larger);
    shadows.frame(camera, hero, []);
    expect(c.right - c.left).toBeCloseTo(span * 2);
  });

  it('covers the nearest visible capital and the fighter, then returns to the fighter alone', () => {
    const { key, shadows, camera, hero, capital } = rig('ultra');
    const near = capital(-10), far = capital(-19), behind = capital(19);
    shadows.frame(camera, hero, [behind, far, near]);
    expect(near.model.castShadow && near.model.receiveShadow).toBe(true);
    expect(far.model.castShadow || behind.model.castShadow).toBe(false);
    const c = key.shadow.camera;
    expect(c.right - c.left).toBeGreaterThan(16);
    key.shadow.updateMatrices(key);
    for (const p of [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -18)]) {
      const v = p.project(c);
      expect(Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z))).toBeLessThan(1);
    }
    const battle = new THREE.Group();
    near.holder.parent.add(battle);
    battle.add(near.holder, far.holder);
    battle.visible = false;
    shadows.frame(camera, hero, [near, far]);
    expect(c.right - c.left).toBeLessThan(3);
    battle.visible = true;
    near.holder.position.z = -90;
    shadows.frame(camera, hero, [near]);
    expect(c.right - c.left).toBeLessThan(3);
  });

  it('uses the camera’s world position and covers the current capital model after a swap', () => {
    const { key, shadows, camera, hero, capital } = rig('ultra');
    const boom = new THREE.Group();
    camera.parent.add(boom);
    boom.add(camera);
    boom.position.set(0, 0, -120);
    const slot = capital(-130);
    hero.visible = false;
    shadows.setStep(3);
    shadows.frame(camera, hero, [slot]);
    expect(key.shadow.mapSize.x).toBe(4096);
    expect(key.shadow.radius).toBe(4);
    expect(slot.model.castShadow).toBe(true);
    slot.holder.remove(slot.model);
    slot.model = new THREE.Mesh(new THREE.BoxGeometry(5, 2, 16), new THREE.MeshStandardMaterial());
    slot.holder.add(slot.model);
    shadows.frame(camera, hero, [slot]);
    expect(slot.model.castShadow && slot.model.receiveShadow).toBe(true);
    slot.holder.removeFromParent();
    shadows.frame(camera, hero, [slot]);
    expect(key.shadow.intensity).toBe(0);
  });

  it('keeps a nearby hull in the cockpit view and stops drawing an empty or inactive shadow', () => {
    const { key, shadows, hero, camera, capital } = rig('mid');
    hero.visible = false;
    shadows.frame(camera, hero, [capital(-13)]);
    expect(key.shadow.intensity).toBe(1);
    shadows.frame(camera, hero, []);
    expect(key.shadow.intensity).toBe(0);
    hero.visible = true;
    shadows.frame(camera, hero, []);
    expect(key.shadow.intensity).toBe(1);
    shadows.sleep();
    expect(key.shadow.intensity).toBe(0);
    expect(key.shadow.needsUpdate).toBe(false);
  });

  it('follows the pace and returns the shared renderer and depth target on leaving', () => {
    const { renderer, key, shadows, hero, camera } = rig('low');
    shadows.frame(camera, hero, []);
    const oldMap = { dispose: vi.fn() };
    key.shadow.map = oldMap;
    expect(key.shadow.mapSize.x).toBe(512);
    shadows.setStep(2);
    shadows.frame(camera, hero, []);
    expect(oldMap.dispose).toHaveBeenCalledOnce();
    expect(key.shadow.mapSize.x).toBe(256);
    expect(key.shadow.radius).toBe(1.5);
    shadows.setStep(0);
    shadows.frame(camera, hero, []);
    expect(key.shadow.mapSize.x).toBe(512);
    const last = { dispose: vi.fn() };
    key.shadow.map = last;
    shadows.dispose();
    expect(last.dispose).toHaveBeenCalledOnce();
    expect(renderer.shadowMap).toEqual({ enabled: false, type: THREE.BasicShadowMap, autoUpdate: false, needsUpdate: false });
    expect(key.castShadow).toBe(false);
  });
});

describe('an open sheet on a ship', () => {
  it('is told from a closed hull, its seams welded', () => {
    expect(openShare(new THREE.PlaneGeometry(3, 3, 8, 8))).toBeGreaterThan(OPEN);
    expect(openShare(new THREE.BoxGeometry(1, 1, 1, 4, 4, 4))).toBe(0);
    expect(openShare(new THREE.SphereGeometry(1, 32, 16))).toBe(0);
    expect(openShare(new THREE.BoxGeometry(1, 1, 1).toNonIndexed())).toBe(0);
  });

  it('casts from both sides, pushed back by its slope, where only open parts wear its material', () => {
    const { shadows, camera, hero, ship } = rig();
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 4, 4), new THREE.MeshStandardMaterial());
    // (a sheet sharing the hull's material: that material stays one-sided, as three takes the side from it)
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), ship.material);
    hero.add(fin, plate);
    shadows.frame(camera, hero, []);
    expect(fin.material.shadowSide).toBe(THREE.DoubleSide);
    expect(fin.customDepthMaterial).toBe(sheetDepthMaterial(fin.material));
    expect(fin.customDepthMaterial).toMatchObject({ polygonOffset: true, polygonOffsetFactor: SHEET_DEPTH.factor, polygonOffsetUnits: SHEET_DEPTH.units, depthPacking: THREE.RGBADepthPacking });
    expect(ship.material.shadowSide).toBeNull();
    expect(ship.customDepthMaterial).toBeUndefined();
    expect(plate.customDepthMaterial).toBeUndefined();
  });

  it('gives each open material a depth material of its own, so a cut-out sheet keeps its holes', () => {
    const { shadows, camera, hero } = rig();
    const plain = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 4, 4), new THREE.MeshStandardMaterial());
    const grille = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 4, 4), new THREE.MeshStandardMaterial({ map: new THREE.Texture(), alphaTest: 0.5 }));
    const twin = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5, 2, 2), plain.material);
    hero.add(plain, grille, twin);
    shadows.frame(camera, hero, []);
    expect(grille.customDepthMaterial).not.toBe(plain.customDepthMaterial);
    expect(twin.customDepthMaterial).toBe(plain.customDepthMaterial);
  });
});

describe('the Star Destroyer keeps three’s back faces', () => {
  it('leaves a destroyer capital’s open parts one-sided, unlike the flown ship’s', () => {
    const { shadows, camera, hero, capital } = rig();
    const fin = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 4, 4), new THREE.MeshStandardMaterial());
    hero.add(fin);
    const big = capital(-12);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 4, 4), new THREE.MeshStandardMaterial());
    big.model.add(panel);
    shadows.frame(camera, hero, [big]);
    expect(fin.material.shadowSide).toBe(THREE.DoubleSide);
    expect(panel.material.shadowSide).toBeNull();
    expect(panel.customDepthMaterial).toBeUndefined();
  });
});
