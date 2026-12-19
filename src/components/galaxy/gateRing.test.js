import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CHASE, DETAIL, DETAIL_NORMAL, NODE_AT, PYLON, RING, TILE, blinkAt, buildRing, chargeOf, fieldLight, lightsOf, reachOf, sectionsOf } from './gateRing';
import { MOUTH_EDGE } from './gatewayGlsl';

const find = (root, name) => root.getObjectByName(name);

describe('the gate’s ring, as numbers', () => {
  it('has its inner rim inside the field’s edge, so the field’s edge is behind the hull', () => {
    expect(RING.inner).toBeLessThan(MOUTH_EDGE);
    expect(RING.trench[0]).toBeGreaterThan(RING.inner);
    expect(RING.trench[1]).toBeLessThan(RING.outer);
    expect(NODE_AT).toBeLessThan(RING.inner);
  });

  it('stands four pylons on the diagonals, out past the rim and forward over the mouth', () => {
    expect(PYLON.angles).toHaveLength(4);
    PYLON.angles.forEach((a, i) => expect(a).toBeCloseTo(((2 * i + 1) * Math.PI) / 4, 9));
    expect(PYLON.out).toBeGreaterThan(RING.outer);
    expect(PYLON.fore).toBeGreaterThan(RING.depth);
  });

  it('places a node a section, a head a pylon and two running lights a section, red and white by turns', () => {
    for (const small of [false, true]) {
      const n = sectionsOf(small);
      const lights = lightsOf(n);
      const of = (k) => lights.filter((l) => l.kind === k);
      expect(of('node')).toHaveLength(n);
      expect(of('tip')).toHaveLength(4);
      expect(of('red').length + of('white').length).toBe(n * 2);
      expect(of('red')).toHaveLength(n);
      // (the nodes where the crackle's shader has them: the first at angle 0, on NODE_AT)
      const [x, y] = of('node')[0].at;
      expect(Math.atan2(y, x)).toBeCloseTo(0, 9);
      expect(Math.hypot(x, y)).toBeCloseTo(NODE_AT, 9);
      // (the running lights in sequence round the ring, once each)
      const seqs = [...of('red'), ...of('white')].map((l) => l.seq).sort((a, b) => a - b);
      seqs.forEach((s, i) => expect(s).toBeCloseTo(i / (n * 2), 9));
    }
    expect(sectionsOf(true)).toBeLessThan(sectionsOf(false));
  });

  it('blinks the running lights in sequence: each lit as the chase passes, dark between', () => {
    expect(blinkAt(0, 0)).toBe(1);
    expect(blinkAt(0.25, CHASE.lap * 0.25)).toBe(1);
    expect(blinkAt(0.25, 0)).toBe(0);
    // lit for its tail of a lap, fading, then dark till the next lap
    expect(blinkAt(0, CHASE.lap * CHASE.tail * 0.5)).toBeGreaterThan(0);
    expect(blinkAt(0, CHASE.lap * CHASE.tail * 0.5)).toBeLessThan(1);
    expect(blinkAt(0, CHASE.lap * (CHASE.tail + 0.01))).toBe(0);
    expect(blinkAt(0, CHASE.lap * 3)).toBeCloseTo(1, 9);
    // (one light ahead in the sequence lights after the one before it)
    const n = 32;
    let lit = 0;
    for (let i = 0; i < n; i++) lit += blinkAt(i / n, CHASE.lap * 0.5) > 0 ? 1 : 0;
    expect(lit).toBeGreaterThan(0);
    expect(lit).toBeLessThan(n / 4);
  });

  it('charges the emitters with the show: 1 at rest, brighter in a surge', () => {
    expect(chargeOf(0.5, 0)).toBe(1);
    expect(chargeOf(0.2, 0)).toBe(1);
    expect(chargeOf(0.5, 1)).toBeGreaterThan(2.5);
    expect(chargeOf(2, 0)).toBeGreaterThan(1);
  });
});

describe('buildRing', () => {
  it('draws the ring in three draws, every section and pylon an instance', () => {
    const ring = buildRing();
    const meshes = [];
    ring.group.traverse((o) => o.isMesh && meshes.push(o));
    expect(meshes).toHaveLength(3);
    expect(meshes.every((o) => o.isInstancedMesh)).toBe(true);
    expect(find(ring.group, 'gate-sections').count).toBe(sectionsOf(false));
    expect(find(ring.group, 'gate-pylons').count).toBe(4);
    expect(find(ring.group, 'gate-lights').count).toBe(lightsOf(sectionsOf(false)).length);
    ring.dispose();
  });

  it('builds round where it is round and in the hull’s grey, its shades in the vertices', () => {
    const ring = buildRing();
    const hull = find(ring.group, 'gate-sections').material;
    expect(hull.isMeshStandardMaterial).toBe(true);
    expect(hull.flatShading).toBe(false);
    expect(hull.vertexColors).toBe(true);
    expect(find(ring.group, 'gate-pylons').material).toBe(hull);
    const c = find(ring.group, 'gate-sections').geometry.getAttribute('color');
    const shades = new Set(Array.from(c.array, (v) => v.toFixed(2)));
    expect(shades.size).toBeGreaterThan(3); // (plates, trench, housings, greebles)
    ring.dispose();
  });

  it('comes no further from the middle than reachOf says, every instance', () => {
    for (const small of [false, true]) {
      const ring = buildRing({ small });
      const n = sectionsOf(small);
      let most = 0;
      const v = new THREE.Vector3();
      const m = new THREE.Matrix4();
      for (const name of ['gate-sections', 'gate-pylons', 'gate-lights']) {
        const mesh = find(ring.group, name);
        const p = mesh.geometry.getAttribute('position');
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, m);
          for (let j = 0; j < p.count; j++) most = Math.max(most, v.fromBufferAttribute(p, j).applyMatrix4(m).length());
        }
      }
      expect(most).toBeLessThanOrEqual(reachOf(n) + 1e-6);
      // and goes all the way round, its inner rim at the field's edge
      expect(most).toBeGreaterThan(RING.outer);
      ring.dispose();
    }
  });

  it('faces out: its front faces look forward and its outer rim out, the pylons’ fronts too', () => {
    for (const small of [false, true]) {
      const ring = buildRing({ small });
      for (const name of ['gate-sections', 'gate-pylons']) {
        const geo = find(ring.group, name).geometry;
        const p = geo.getAttribute('position');
        const nrm = geo.getAttribute('normal');
        let front = 0;
        let back = 0;
        // (each triangle's winding, against which way it stands out from the middle of the part)
        const [a, b, c, e1, e2, n] = [0, 0, 0, 0, 0, 0].map(() => new THREE.Vector3());
        for (let i = 0; i < p.count; i += 3) {
          a.fromBufferAttribute(p, i);
          b.fromBufferAttribute(p, i + 1);
          c.fromBufferAttribute(p, i + 2);
          n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a));
          if (n.lengthSq() < 1e-14) continue;
          // the shading normal agrees with the winding
          if (n.dot(new THREE.Vector3().fromBufferAttribute(nrm, i)) > 0) front++;
          else back++;
        }
        expect(back / (front + back), name).toBeLessThan(0.02);
        // and the face most forward looks forward
        let most = -Infinity;
        for (let i = 0; i < p.count; i++) most = Math.max(most, p.getZ(i));
        let up = -1;
        for (let i = 0; i < p.count; i++) if (p.getZ(i) > most - 1e-6) up = Math.max(up, nrm.getZ(i));
        expect(up, name).toBeGreaterThan(0.9);
      }
      ring.dispose();
    }
  });

  it('is plainer on a small device', () => {
    const tris = (o) => find(o.group, 'gate-sections').geometry.getAttribute('position').count;
    const [big, small] = [buildRing(), buildRing({ small: true })];
    expect(tris(small)).toBeLessThan(tris(big) / 2);
    big.dispose();
    small.dispose();
  });

  it('lights its nodes and blinks its running lights by the clock, and charges in a surge', () => {
    const ring = buildRing();
    const lit = find(ring.group, 'gate-lights');
    const lights = lightsOf(sectionsOf(false));
    const at = (i) => new THREE.Color().fromArray(lit.instanceColor.array, i * 3);
    const red = lights.findIndex((l) => l.kind === 'red');
    ring.light(lights[red].seq * CHASE.lap, 0.5, 0);
    const on = at(red);
    ring.light((lights[red].seq + 0.5) * CHASE.lap, 0.5, 0);
    const off = at(red);
    expect(on.r).toBeGreaterThan(off.r * 4);
    expect(on.r).toBeGreaterThan(on.g * 4); // (red)
    ring.light(0, 0.5, 0);
    const rest = at(0).b;
    const glow = find(ring.group, 'gate-sections').material.lightMapIntensity;
    ring.light(0, 0.5, 1);
    expect(at(0).b).toBeGreaterThan(rest * 2.5);
    expect(find(ring.group, 'gate-sections').material.lightMapIntensity).toBeGreaterThan(glow * 2); // (the field's light on the hull)
    // (restrained, filmic emitter levels and crisp small lenses)
    ring.light(lights[red].seq * CHASE.lap, 0.5, 0);
    expect(at(red).r).toBeLessThanOrEqual(1.2);
    const white = lights.findIndex((l) => l.kind === 'white');
    ring.light(lights[white].seq * CHASE.lap, 0.5, 0);
    expect(at(white).b).toBeLessThanOrEqual(1.1);
    ring.light(0, 0.5, 0);
    expect(at(0).b).toBeLessThanOrEqual(1.35);
    expect(lights.find((l) => l.kind === 'node').size).toBeLessThanOrEqual(0.02);
    expect(lights.find((l) => l.kind === 'red').size).toBeLessThanOrEqual(0.012);
    ring.dispose();
  });

  it('is lit by the field where it sees the mouth and nowhere else: baked a corner, no glow of its own', () => {
    // (the inner rim, facing the mouth: all of it; the face that looks forward, away from it: none; a pylon's head over the mouth: some)
    expect(fieldLight([1, 0, 0], [-1, 0, 0])).toBeCloseTo(1, 6);
    expect(fieldLight([1.2, 0, 0.12], [0, 0, 1])).toBe(0);
    expect(fieldLight([1.3, 0, -0.12], [0, 0, -1])).toBe(0);
    const head = fieldLight([0.75, 0.75, 0.5], [0, 0, -1]);
    expect(head).toBeGreaterThan(0.02);
    expect(head).toBeLessThan(1);
    const ring = buildRing({ glow: [0.05, 0.12, 0.3] });
    const hull = find(ring.group, 'gate-sections').material;
    expect(hull.emissive.getHex()).toBe(0);
    expect(hull.lightMap.channel).toBe(1);
    expect(Array.from(hull.lightMap.image.data)).toEqual([0, 0, 0, 255, 43, 102, 255, 255]); // (dark to the field's hue)
    for (const name of ['gate-sections', 'gate-pylons']) {
      const g = find(ring.group, name).geometry;
      const light = g.getAttribute('uv1');
      const lit = Array.from({ length: light.count }, (_, i) => light.getX(i));
      expect(Math.max(...lit), name).toBeGreaterThan(0.3);
      expect(Math.min(...lit), name).toBe(0);
      expect(g.getAttribute('uv').count).toBe(g.getAttribute('position').count);
    }
    ring.dispose();
  });

  it('wears the hull’s plating at the level’s size once it is in, a repeat a TILE, and stays plain grey without it', async () => {
    const load = vi.fn(async () => new THREE.Texture());
    const ring = buildRing({ level: 'high', load });
    const hull = find(ring.group, 'gate-sections').material;
    expect(hull.map).toBe(null);
    expect(await ring.ready).toBe(true);
    expect(load.mock.calls.map(([url]) => url)).toEqual(['color', 'normal', 'arm'].map((role) => `/textures/space/hull/plating-${role}-4k.ktx2`));
    for (const k of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap']) expect(hull[k]?.isTexture, k).toBe(true);
    // (a face one mouth radius long runs 1 / TILE repeats)
    const uv = find(ring.group, 'gate-pylons').geometry.getAttribute('uv');
    const us = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
    expect(Math.max(...us) - Math.min(...us)).toBeGreaterThan(0.5 / TILE);
    ring.dispose();
    const small = buildRing({ small: true, load });
    await small.ready;
    expect(load).toHaveBeenLastCalledWith('/textures/space/hull/plating-arm-2k.ktx2', expect.anything());
    small.dispose();
    const none = buildRing({ load: async () => Promise.reject(new Error('no maps')) });
    expect(await none.ready).toBe(false);
    expect(find(none.group, 'gate-sections').material.map).toBe(null);
    none.dispose();
    // (let go before its maps come: they are not laid on a ring that is gone)
    const late = buildRing({ load });
    late.dispose();
    expect(await late.ready).toBe(false);
  });

  it('lays its plating round the ring at a section’s scale, with ribs over the seams, and its relief again finer close up', () => {
    const ring = buildRing();
    const g = find(ring.group, 'gate-sections').geometry;
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    // (on the front face, u runs along the arc: across one section's outer plate, its arc over TILE)
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const r = Math.hypot(pos.getX(i), pos.getY(i));
      if (nor.getZ(i) > 0.99 && r > 1.3 && r < 1.36) {
        lo = Math.min(lo, uv.getX(i));
        hi = Math.max(hi, uv.getX(i));
      }
    }
    const arc = ((2 * Math.PI) / sectionsOf(false)) * 1.33;
    expect(hi - lo).toBeGreaterThan((arc * 0.85) / TILE);
    expect(hi - lo).toBeLessThan((arc * 1.1) / TILE);
    // (a repeat is about a third of a ring's width: panels the ring's size, not a chequer)
    expect(TILE).toBeGreaterThan((RING.outer - RING.inner) * 1.5);
    // (the ribs, the darkest raised shade on the faces, stand over the plates)
    const col = g.getAttribute('color');
    let rib = -Infinity;
    for (let i = 0; i < pos.count; i++) if (Math.abs(col.getX(i) - 0.36) < 1e-6) rib = Math.max(rib, pos.getZ(i));
    expect(rib).toBeGreaterThan(RING.depth + 0.015);
    // (the material reads its normal map twice: its own repeat and DETAIL times finer, faded by its size on screen)
    const hull = find(ring.group, 'gate-sections').material;
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>' };
    hull.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain(DETAIL_NORMAL);
    expect(shader.fragmentShader).toContain(`vNormalMapUv * ${DETAIL.toFixed(1)}`);
    expect(DETAIL).toBeGreaterThan(2);
    // (and it is the kit's own lit material, unweathered: the owner's grey gate)
    expect(hull.grime.value).toBe(0);
    ring.dispose();
  });

  it('lets go of everything it made', () => {
    const ring = buildRing();
    const made = new Set();
    ring.group.traverse((o) => o.isMesh && made.add(o.material).add(o.geometry));
    let gone = 0;
    for (const x of made) x.addEventListener('dispose', () => gone++);
    ring.dispose();
    expect(gone).toBe(made.size);
  });
});
