import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FLUME, GOO_LIGHT, cruiserFlume, flumeAt, flumeLook, portalDisc } from './cruiserFlume';
import { plan } from '../timeline';

const P = plan('cruiser');
const fresh = () => ({ in: 0, cut: null });

describe('the cruiser’s way through its portal', () => {
  it('with no cruise, dives at the launch’s own time and never goes into the flume', () => {
    const s = fresh();
    for (const lt of [0, 1500, 2900, 3200, 3300]) expect(flumeAt(s, { launching: true, lt, plan: P })).toEqual({ at: lt, through: false, exit: 0 });
    expect(flumeAt(s, { launching: false, lt: 0, plan: P }).through).toBe(false);
  });

  it('in a cruise, dives on at the launch’s pace from where its time stands, then is through', () => {
    const s = fresh();
    const span = P.peak - P.cruise;
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: 0 })).toEqual({ at: P.cruise, through: false, exit: 0 });
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: span / 2 }).at).toBe(P.cruise + span / 2);
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: span }).through).toBe(true);
    // (and stays through, the far mouth still far)
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: 9000 })).toEqual({ at: P.peak, through: true, exit: 0 });
  });

  it('after a cruise it was through, brings the far mouth in from nothing to all of it at the flash', () => {
    const s = fresh();
    flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: 5000 });
    const at = (lt) => flumeAt(s, { launching: true, lt, plan: P, cruised: true });
    expect(at(P.cruise).exit).toBe(0);
    expect(at((P.cruise + P.peak) / 2).exit).toBeCloseTo(0.5);
    expect(at(P.peak)).toEqual({ at: P.peak, through: true, exit: 1 });
  });

  it('after a cruise over before it got through, finishes the dive from where it got to, with no jump back', () => {
    const s = fresh();
    const span = P.peak - P.cruise;
    flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: span / 4 });
    const at = (lt) => flumeAt(s, { launching: true, lt, plan: P, cruised: true });
    expect(at(P.cruise)).toEqual({ at: P.cruise + span / 4, through: false, exit: 0 });
    expect(at(P.peak).at).toBe(P.peak);
    // a launch begun again starts clean
    flumeAt(s, { launching: false, lt: 0, plan: P });
    expect(s).toEqual({ in: 0, cut: null });
  });
});

describe('the cruiser’s portal as the Curve’s loading', () => {
  it('the cruise it always flies takes it through the portal and down the flume, then the far mouth out', () => {
    const s = fresh();
    const span = P.peak - P.cruise;
    // in the flume once through, with most of its least still to fly there
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: span }).through).toBe(true);
    expect(P.least - span).toBeGreaterThanOrEqual(800);
    expect(flumeAt(s, { launching: true, lt: P.cruise, plan: P, cruise: P.least })).toEqual({ at: P.peak, through: true, exit: 0 });
    // over, it stays in the flume while the far mouth comes in for the flash: no cut back to the street
    const at = (lt) => flumeAt(s, { launching: true, lt, plan: P, cruised: true });
    for (const lt of [P.cruise, (P.cruise + P.peak) / 2, P.peak]) expect(at(lt).through).toBe(true);
    expect(at(P.peak).exit).toBe(1);
  });
});

describe('the flume: the portal’s own tunnel', () => {
  it('lights the cab in the show’s greens', () => {
    expect(GOO_LIGHT.lime.getHexString()).toBe('97ce4c');
    expect(GOO_LIGHT.crest.getHexString()).toBe('ccff00');
  });

  it('is lib/three/portal/’s tunnel wall drawn from within, its sparks and a far mouth of the same goo', () => {
    const { tube, sparks, disc } = flumeLook();
    expect(tube.material.side).toBe(THREE.BackSide);
    for (const k of ['uTime', 'uFade', 'uBlue', 'uSpeed', 'uLen', 'uRad', 'uMouth', 'uExit', 'uTunnel', 'uTunnelFlow']) expect(tube.uniforms, k).toHaveProperty(k);
    expect([tube.uniforms.uLen.value, tube.uniforms.uRad.value, tube.uniforms.uMouth.value]).toEqual([FLUME.TUBE, FLUME.RAD, FLUME.MOUTH]);
    // (the wall rises to the far mouth’s light by uMouth: no shader of the flume’s own)
    expect(tube.material.fragmentShader).toContain('smoothstep(uMouth * 0.5, uMouth, vZ)');
    expect(Object.keys(sparks.uniforms).sort()).toEqual(['fade', 'px', 't']);
    // (the far mouth a portal face on its funnel; its drops would fly past the bore, so it throws none)
    expect(disc.mesh.geometry.userData.portal.lip).toBeCloseTo(FLUME.LIP, 9);
    expect(disc.uniforms.uSeed.value).toBe(9.1);
    expect(disc.droplets).toBe(null);
    tube.dispose();
    sparks.dispose();
    disc.dispose();
  });

  it('opens the cruiser’s portal as a face of Houdini’s goo with its drops, its lip where the old disc’s was', () => {
    const p = portalDisc();
    expect(p.mesh.geometry.type).not.toBe('CircleGeometry');
    expect(p.mesh.geometry.userData.portal.lip).toBeCloseTo(1 / 1.22, 9);
    expect(p.material.premultipliedAlpha).toBe(true);
    expect(p.mesh.children).toContain(p.droplets.mesh);
    const before = Array.from(p.droplets.mesh.instanceMatrix.array);
    p.update(2.5, 0.6);
    expect([p.uniforms.uTime.value, p.uniforms.uOpen.value, p.uniforms.uSeed.value]).toEqual([2.5, 0.6, 3.7]);
    expect(Array.from(p.droplets.mesh.instanceMatrix.array)).not.toEqual(before);
    p.dispose();
  });

  it('hangs the far mouth where the wall has its light, the cap just behind, its lip over the bore: no dark ring between', () => {
    const f = cruiserFlume();
    const [tube] = f.group.children.filter((o) => o.geometry?.userData.portal?.len);
    const [mouth] = f.group.children.filter((o) => o.material?.uniforms?.uOpen);
    const wall = tube.material.uniforms;
    const pos = tube.geometry.attributes.position;
    const { len } = tube.geometry.userData.portal;
    expect(tube.material.side).toBe(THREE.BackSide);
    expect(tube.position.z).toBe(FLUME.NEAR);
    expect(len).toBe(FLUME.TUBE);
    // the wall’s widest in the two rings either side of z (the tube’s own z, from its open end)
    const zs = [...new Set(Array.from({ length: pos.count }, (_, i) => pos.getZ(i)))].sort((a, b) => b - a);
    const boreAt = (z) => {
      const i = Math.max(0, zs.findIndex((v) => v <= z) - 1);
      let r = 0;
      for (let k = 0; k < pos.count; k++) if (pos.getZ(k) === zs[i] || pos.getZ(k) === zs[i + 1]) r = Math.max(r, Math.hypot(pos.getX(k), pos.getY(k)));
      return r;
    };
    const lipOf = () => mouth.geometry.userData.portal.lip * mouth.scale.x;
    const check = (exit) => {
      f.update(4, { through: true, exit });
      const z = mouth.position.z - FLUME.NEAR;
      const bore = boreAt(z);
      expect(lipOf(), `exit ${exit}`).toBeGreaterThan(bore);
      expect(lipOf(), `exit ${exit}`).toBeLessThan(bore * 1.25 * (1 + 0.6 * exit ** 3));
      expect(mouth.scale.z).toBe(mouth.scale.x);
      expect(wall.uExit.value).toBe(exit);
      return mouth.position.z;
    };
    // at rest: at the wall’s uMouth, the cap a little behind it, the funnel’s throat clear of it
    expect(check(0)).toBe(FLUME.NEAR - wall.uMouth.value);
    const cap = FLUME.NEAR - len;
    const throat = mouth.geometry.userData.portal.depth * mouth.geometry.userData.portal.radius * mouth.scale.z;
    expect(mouth.position.z - cap).toBeGreaterThan(throat + 1);
    expect(mouth.position.z - cap).toBeLessThanOrEqual(4);
    // and rushing in for the flash, the bore filled all the way, at the cab by the flash
    let z = check(0);
    for (const exit of [0.3, 0.6, 0.8, 0.95]) {
      const next = check(exit);
      expect(next).toBeGreaterThan(z);
      z = next;
    }
    expect(check(1)).toBeCloseTo(0, 9);
    // its time on all three, and hidden till it is through
    expect([wall.uTime.value, mouth.material.uniforms.uTime.value, f.group.children.find((o) => o.isPoints).material.uniforms.t.value]).toEqual([4, 4, 4]);
    f.update(5, { through: false, exit: 0 });
    expect(f.group.visible).toBe(false);
    f.dispose();
  });
});
