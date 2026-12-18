import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

const joined = [];
vi.mock('../../lib/three/picture', () => ({
  joinPicture: (opts) => {
    const handle = { opts, disposed: false, dispose: () => (handle.disposed = true) };
    joined.push(handle);
    return handle;
  },
}));
vi.mock('../../lib/device', () => ({ device: () => ({ detail: 'low' }) }));

const { WALL_PASS, heartFlicker, portalAt, wallPass, portalDome, ridePicture, tunnelAt, tunnelDome } = await import('./ridePicture');
const { TUNNEL_LOOK } = await import('./tunnel');

const keyAt = (from, to = [0, 0, 0]) => {
  const key = new THREE.DirectionalLight();
  key.position.set(...from);
  key.target.position.set(...to);
  return key;
};

describe('a jump in the one picture', () => {
  it('joins in space, its key where its light comes from, the tunnel its dome', () => {
    const renderer = {};
    const scene = new THREE.Scene();
    const key = keyAt([0, 0, -10], [0, 0, 2]);
    const picture = ridePicture({ renderer, scene, sun: key, span: 2 });
    const { opts } = joined.at(-1);
    expect(opts).toMatchObject({ renderer, scene, sun: key, space: true, span: 2, tier: 'low' });
    expect(opts.sunDir.toArray().map((v) => +v.toFixed(6))).toEqual([0, 0, -1]); // (toward the light: ahead)
    expect(opts.dome.drawn).toBe('picture'); // (the tunnel's colours as they show)
    expect(opts.dome.material.isMeshBasicMaterial).toBe(true); // (no shader of its own)
    expect(opts.dome.material.toneMapped).toBe(false);
    // (no ground, no air: in space)
    expect(opts.ground).toBeUndefined();
    expect(opts.visibility).toBeUndefined();
    const material = opts.dome.material;
    const gone = vi.spyOn(material, 'dispose');
    picture.dispose();
    expect(joined.at(-1).disposed).toBe(true);
    expect(gone).toHaveBeenCalled();
  });

  it('through a portal, uses tunnelDome for Star Wars gates and portalDome for Rick and Morty portals', () => {
    ridePicture({ renderer: {}, scene: new THREE.Scene(), sun: keyAt([-0.6, 0.62, 0.48]), crossing: 'rift', rim: [0.72, 1, 0.42], tier: 'high' });
    const riftOpts = joined.at(-1).opts;
    expect(riftOpts.tier).toBe('high');
    expect(riftOpts.dome.material.map.image.width).toBeGreaterThan(0);
    expect(riftOpts.sunDir.y).toBeGreaterThan(0);
    const riftTex = riftOpts.dome.material.map.image.data;

    const tunTex = tunnelDome(TUNNEL_LOOK).map.image.data;
    for (const look of ['gate', 'gatehome']) {
      ridePicture({ renderer: {}, scene: new THREE.Scene(), sun: keyAt([0.04, 0.08, -1]), crossing: look, rim: TUNNEL_LOOK.azure, tier: 'high' });
      const gateOpts = joined.at(-1).opts;
      expect(gateOpts.dome.material.map.image.data).toBe(tunTex);
      expect(gateOpts.dome.material.map.image.data).not.toBe(riftTex);
    }
  });

  it('draws its domes on the inside, as light all round, the heart ahead where the camera looks', () => {
    const close = (a, b, eps = 0.01) => a.every((v, i) => Math.abs(v - b[i]) < eps);
    // (the tunnel: its white heart dead ahead, its walls round it, near black behind)
    expect(close(tunnelAt([0, 0, -1]), TUNNEL_LOOK.core)).toBe(true);
    expect(close(tunnelAt([0, 0, 1]), TUNNEL_LOOK.deep)).toBe(true);
    const wall = tunnelAt([1, 0, 0]);
    expect(wall[2]).toBeGreaterThan(wall[0]); // (blue)
    // (the portal: its light ahead, the dark of space elsewhere)
    expect(close(portalAt([0, 0, -1], [1, 0.82, 0.6]), [3 / 255 + 0.85, 7 / 255 + 0.85 * 0.82, 18 / 255 + 0.85 * 0.6])).toBe(true);
    expect(close(portalAt([0, 1, 0], [1, 0.82, 0.6]), [3 / 255, 7 / 255, 18 / 255])).toBe(true);
    for (const m of [tunnelDome(), portalDome([1, 0.82, 0.6])]) {
      expect(m.side).toBe(THREE.BackSide);
      expect(m.depthWrite).toBe(false);
      expect(m.toneMapped).toBe(false);
      expect(m.map.type).toBe(THREE.HalfFloatType);
    }
    // (laid as three's SphereGeometry lays its UVs: straight ahead, −z, is the middle row, three quarters round)
    const { data, width, height } = tunnelDome().map.image;
    const i = (Math.floor(height / 2) * width + Math.floor(width * 0.75)) * 4;
    const texel = [0, 1, 2].map((k) => THREE.DataUtils.fromHalfFloat(data[i + k]));
    expect(close(texel, TUNNEL_LOOK.core, 0.05)).toBe(true);
    // (and a sphere's own vertex there is ahead)
    const sphere = new THREE.SphereGeometry(1, 4, 2);
    const at = new THREE.Vector3().fromBufferAttribute(sphere.attributes.position, 1 * 5 + 3);
    expect(sphere.attributes.uv.getX(1 * 5 + 3)).toBeCloseTo(0.75, 9);
    expect(at.z).toBeCloseTo(-1, 6);
  });

  it('makes each dome’s picture once, and frees only its own texture', () => {
    const a = tunnelDome();
    const b = tunnelDome();
    expect(a.map.image.data).toBe(b.map.image.data);
    expect(a.map).not.toBe(b.map);
    const gone = vi.spyOn(a.map, 'dispose');
    a.dispose();
    expect(gone).toHaveBeenCalled();
  });

  it('flickers its heart between 0.7 and 1 of its light, as the tunnel’s rim did', () => {
    let lo = 1;
    let hi = 0;
    for (let t = 0; t < 20; t += 0.01) {
      lo = Math.min(lo, heartFlicker(t));
      hi = Math.max(hi, heartFlicker(t));
    }
    expect(lo).toBeGreaterThanOrEqual(0.7);
    expect(hi).toBeLessThanOrEqual(1);
    expect(hi - lo).toBeGreaterThan(0.1);
  });
});

describe('the walls light the ship as they pass', () => {
  const at = (clock, i) => wallPass(clock, i);
  it('comes from ahead as a billow nears and from behind as it goes, one unit away', () => {
    const P = WALL_PASS.period;
    // the first light's pass begins on a whole period
    const start = at(P * 3 + 0.02 * P, 0);
    const end = at(P * 3 + 0.98 * P, 0);
    expect(start.dir[2]).toBeLessThan(-0.5); // ahead: down the tunnel is -z
    expect(end.dir[2]).toBeGreaterThan(0.5);
    for (const { dir } of [start, end, at(1.234, 1)]) expect(Math.hypot(...dir)).toBeCloseTo(1, 6);
  });
  it('is brightest abeam and gone at either end, so a pass never pops', () => {
    const P = WALL_PASS.period;
    const mid = at(P * 5 + 0.5 * P, 0);
    expect(Math.abs(mid.dir[2])).toBeLessThan(0.05);
    expect(mid.level).toBeGreaterThan(0.3);
    expect(at(P * 5 + 0.001 * P, 0).level).toBeLessThan(0.01);
    expect(at(P * 5 + 0.999 * P, 0).level).toBeLessThan(0.01);
    for (let c = 0; c < 20; c += 0.037) for (const i of [0, 1]) {
      const { level } = at(c, i);
      expect(level).toBeGreaterThanOrEqual(0);
      expect(level).toBeLessThanOrEqual(1);
    }
  });
  it('takes turns: the second light half a pass behind the first, each billow from its own side', () => {
    const P = WALL_PASS.period;
    expect(at(P * 2 + 0.5 * P, 0).dir[2]).toBeCloseTo(at(P * 2, 1).dir[2], 6);
    const sides = new Set();
    for (let k = 0; k < 12; k++) {
      const { dir } = at(P * k + 0.5 * P, 0);
      sides.add(Math.round(Math.atan2(dir[1], dir[0]) * 2));
    }
    expect(sides.size).toBeGreaterThan(3);
    expect(at(7.77, 1)).toEqual(at(7.77, 1));
  });
});
