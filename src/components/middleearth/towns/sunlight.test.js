import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ENV_BAND, LIGHT_LAYER, SHADOW_SPAN, createTownLight, envBand, envShare, instancedCasters, shadowProxy, shadowFocus, skyDue, skyMoved, snapTo, texelOf, townShadows } from './sunlight';

const HIGH = { tier: 'high', shadows: true, shadowMap: 2048 };
const ULTRA = { tier: 'high', shadows: true, shadowMap: 4096 };
const MID = { tier: 'mid', shadows: true, shadowMap: 1024 };
const LOW = { tier: 'low', shadows: false, shadowMap: 512 };

describe('a town’s sun shadows', () => {
  it('are drawn on High and Ultra only, at the row’s map, and never by touch', () => {
    expect(townShadows(HIGH)).toEqual({ size: 2048, span: 96 });
    expect(townShadows(ULTRA)).toEqual({ size: 4096, span: 128 });
    expect(townShadows(MID)).toBeNull();
    expect(townShadows(LOW)).toBeNull();
    expect(townShadows(HIGH, { coarse: true })).toBeNull();
    expect(townShadows(null)).toBeNull();
  });

  it('follow the view: a square where the view meets the ground, its centre on a whole texel', () => {
    expect(SHADOW_SPAN[2048]).toBe(96);
    expect(texelOf(96, 2048)).toBeCloseTo(0.09375, 6);
    expect(snapTo(1.07, 0.1)).toBeCloseTo(1.1, 9);
    expect(snapTo(-0.04, 0.1)).toBeCloseTo(0, 9);
    // looking down at 45° from 10 m up: the ground 10 m ahead
    const f = shadowFocus({ x: 0, y: 10, z: 0 }, { x: 0, y: -Math.SQRT1_2, z: Math.SQRT1_2 }, 0, 80);
    expect(f.x).toBeCloseTo(0, 6);
    expect(f.z).toBeCloseTo(10, 6);
    // looking level: half the reach ahead; looking far down a long slope: no further than the reach
    expect(shadowFocus({ x: 0, y: 2, z: 0 }, { x: 1, y: 0, z: 0 }, 0, 80).x).toBeCloseTo(40, 6);
    expect(shadowFocus({ x: 0, y: 2, z: 0 }, { x: 1, y: -0.002, z: 0 }, 0, 80).x).toBeCloseTo(80, 6);
  });
});

describe('the sky as a town’s light', () => {
  it('measures how far the sky has moved as its largest change', () => {
    expect(skyMoved([0, 0.5, 1], [0, 0.5, 1])).toBe(0);
    expect(skyMoved([0, 0.5, 1], [0.1, 0.5, 0.7])).toBeCloseTo(0.3, 6);
    expect(skyMoved(null, [1])).toBe(Infinity);
  });

  it('is baked first, then after a step and a wait, and at once after a cut', () => {
    expect(skyDue(null, [0], 0)).toBe(true);
    const last = { sig: [0, 0], at: 1000 };
    expect(skyDue(last, [0.005, 0], 9000)).toBe(false);
    expect(skyDue(last, [0.05, 0], 1500)).toBe(false);
    expect(skyDue(last, [0.05, 0], 3000)).toBe(true);
    expect(skyDue(last, [0.5, 0], 1001)).toBe(true);
  });

  it('takes over the sky light’s share, matched on an upward face, and keeps the rest', () => {
    // a sky light of luma 0.6 at 1.4 and a dome of luma 0.4 overhead
    const s = envShare({ hemiLuma: 0.6, hemi: 1.4, domeLuma: 0.4, share: 0.35 });
    expect(s.hemi).toBeCloseTo(1.4 * 0.35, 6);
    // three lights a face with albedo·E/π from a sky light and albedo·L from an environment
    expect(s.env * 0.4).toBeCloseTo(((1 - 0.35) * 0.6 * 1.4) / Math.PI, 6);
  });

  it('holds the environment to a band by how bright the dome is: 0.14-0.28 sunlit, 0.08-0.16 dark, the sky light keeping the rest', () => {
    expect(envBand(0.5)).toEqual(ENV_BAND.lit);
    expect(envBand(0.001)).toEqual(ENV_BAND.dark);
    const [lo, hi] = envBand(0.09);
    expect(lo).toBeGreaterThan(0.08);
    expect(hi).toBeLessThan(0.28);
    // a bright dome would ask for 0.43: capped, and the upward face as lit as before
    const [min, max] = envBand(0.4);
    const s = envShare({ hemiLuma: 0.6, hemi: 1.4, domeLuma: 0.4, share: 0.35, min, max });
    expect(s.env).toBe(0.28);
    expect((s.hemi * 0.6) / Math.PI + s.env * 0.4).toBeCloseTo((1.4 * 0.6) / Math.PI, 9);
    // a dim sky light that would ask for less is lifted to the floor, taken from the sky light
    const dim = envShare({ hemiLuma: 0.6, hemi: 0.1, domeLuma: 0.4, share: 0.35, min, max });
    expect(dim.env).toBe(0.14);
    expect(dim.hemi).toBeGreaterThanOrEqual(0);
  });

  it('never blows a dark dome up past its cap, and gives a sky light nothing back when there is no dome', () => {
    const night = envShare({ hemiLuma: 0.1, hemi: 1.1, domeLuma: 0.0005, share: 0.35 });
    expect(night.env).toBe(6);
    // (what the capped environment can't give, the sky light keeps: the upward face as lit as before)
    expect(night.hemi * 0.1 / Math.PI + night.env * 0.0005).toBeCloseTo((1.1 * 0.1) / Math.PI, 9);
    expect(night.hemi).toBeGreaterThan(1.1 * 0.35);
    const none = envShare({ hemiLuma: 0.6, hemi: 1, domeLuma: 0, share: 0.35 });
    expect(none).toEqual({ hemi: 1, env: 0 });
  });
});

const lit = () => new THREE.MeshStandardMaterial();
const many = (geometry, material, scale = 1) => {
  const mesh = new THREE.InstancedMesh(geometry, material, 2);
  const m = new THREE.Matrix4().makeScale(scale, scale, scale);
  mesh.setMatrixAt(0, m);
  mesh.setMatrixAt(1, m);
  return mesh;
};

describe('a town’s instanced statics', () => {
  it('cast as themselves: opaque, lit, unswayed and big enough, and never in the merged proxy', () => {
    const root = new THREE.Group();
    const rock = many(new THREE.BoxGeometry(1, 1, 1), lit());
    const pebble = many(new THREE.BoxGeometry(1, 1, 1), lit(), 0.05);
    const leaf = many(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ alphaTest: 0.5 }));
    const glow = many(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    root.add(rock, pebble, leaf, glow);
    expect(instancedCasters([root])).toEqual([rock]);
    expect(instancedCasters([root], { skip: [rock] })).toEqual([]);
    expect(shadowProxy([root])).toBeNull();
  });

  it('cast while the town’s shadows are on, stop when shed, and come back', () => {
    const scene = new THREE.Scene();
    const zones = [new THREE.Group(), new THREE.Group()];
    const rock = many(new THREE.BoxGeometry(), lit());
    zones[0].add(rock, new THREE.Mesh(new THREE.BoxGeometry(), lit()));
    zones[1].add(new THREE.Mesh(new THREE.BoxGeometry(), lit()));
    zones[1].visible = false;
    const sun = new THREE.DirectionalLight();
    scene.add(...zones, sun, sun.target);
    const stage = { shadows: true };
    const light = createTownLight({ scene, camera: new THREE.PerspectiveCamera(), stage, sun, outdoors: zones, fit: HIGH });
    expect(rock.castShadow).toBe(true);
    expect(rock.layers.isEnabled(LIGHT_LAYER)).toBe(true);
    const proxies = () => scene.children.filter((o) => o.name === 'shadowProxy').map((o) => o.visible);
    light.frame();
    expect(proxies()).toEqual([true, false]);
    stage.onShadows(false);
    expect([light.shadows, rock.castShadow, ...proxies()]).toEqual([false, false, false, false]);
    stage.onShadows(true);
    expect([light.shadows, rock.castShadow, ...proxies()]).toEqual([true, true, true, false]);
    light.dispose();
    expect(proxies()).toEqual([]);
  });
});
