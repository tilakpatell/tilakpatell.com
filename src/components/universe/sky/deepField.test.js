import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { reservedIn } from '../__fixtures__/glsl';
import { SECTOR } from '../../../lib/space/address';
import { GALAXY_CELL } from '../../../lib/space/galaxies';
import { DEEP_GLSL, bandWidth, deepBuild, deepMost, deepRings } from './deep';
import { DEEP_FRAG, DEEP_VERT, createDeepField } from './deepField';
import { HOME_GALAXY } from './place';

const CELL = GALAXY_CELL * SECTOR;
const HERE = [CELL * 0.5, 0.2 * CELL, CELL * 0.5];
const attr = (f, name) => f.mesh.geometry.attributes[name];
const read = (f, name, i) => {
  const a = attr(f, name);
  return Array.from(a.array.subarray(i * a.itemSize, (i + 1) * a.itemSize));
};
const f32 = (list) => Array.from(new Float32Array(list));
// (the small tier: five rings, the quickest to walk in a test)
const field = (place = HERE) => {
  const f = createDeepField({ small: true });
  if (place) f.setPlace(place, place, { quick: true });
  return f;
};
const whole = (point) => {
  const b = deepBuild(point, { rings: deepRings({ small: true }), home: HOME_GALAXY });
  b.step(Infinity);
  return b;
};

describe('the deep field, drawn', () => {
  it('is one draw, room for a galaxy a cell, and nothing until it knows where the ship is', () => {
    const f = field(null);
    expect(f.rings).toBe(deepRings({ small: true }));
    expect(f.most).toBe(deepMost(f.rings));
    expect(createDeepField({ level: 'high' }).most).toBe(deepMost(deepRings({ level: 'high' })));
    expect(f.mesh.geometry.isInstancedBufferGeometry).toBe(true);
    expect(f.mesh.geometry.instanceCount).toBe(0);
    const sizes = { aAt: 3, aReach: 2, aShape: 4, aU: 3, aV: 3, aOld: 3, aYoung: 3 };
    for (const [name, size] of Object.entries(sizes)) {
      expect([attr(f, name).itemSize, attr(f, name).count]).toEqual([size, f.most]);
      expect(DEEP_VERT).toMatch(new RegExp(`attribute vec${size} ${name};`));
    }
    expect(f.rows()).toEqual([]);
    expect(f.settled()).toBe(true);
    f.dispose();
  });

  it('rides behind the near field’s galaxies and over the band, its light added, never culled', () => {
    const f = field(null);
    const m = f.mesh.material;
    expect(f.mesh.renderOrder).toBe(-19.7);
    expect(f.mesh.frustumCulled).toBe(false);
    expect(m.name).toBe('sky.deep');
    expect([m.blending, m.transparent, m.depthWrite, m.depthTest]).toEqual([THREE.AdditiveBlending, true, false, true]);
    expect([m.vertexShader, m.fragmentShader]).toEqual([DEEP_VERT, DEEP_FRAG]);
    f.dispose();
  });

  it('writes every galaxy its cells show where it lies about the place they were made from', () => {
    const f = field();
    const b = whole(HERE);
    expect(f.rows().map((r) => r.id)).toEqual(b.rows.map((r) => r.id));
    expect(f.mesh.geometry.instanceCount).toBe(b.rows.length);
    const kinds = { spiral: 0, barred: 1, elliptical: 2, ring: 3 };
    b.rows.forEach((g, i) => {
      expect(read(f, 'aAt', i)).toEqual(f32(g.at));
      expect(read(f, 'aReach', i)).toEqual(f32([g.reach, 0]));
      expect(read(f, 'aShape', i)).toEqual(f32([kinds[g.kind], g.arms, g.wind, g.seed]));
      expect(read(f, 'aU', i)).toEqual(f32(g.u));
      expect(read(f, 'aV', i)).toEqual(f32(g.v));
      expect(read(f, 'aOld', i)).toEqual(f32(g.old));
      expect(read(f, 'aYoung', i)).toEqual(f32(g.young));
    });
    // (and the ship told where it is about the same place: here, nothing)
    expect(f.mesh.material.uniforms.uPlace.value.toArray()).toEqual([0, 0, 0]);
    expect(f.mesh.material.uniforms.uReach.value).toBe(f.rings * CELL);
    f.dispose();
  });

  it('moves nothing on a cruise in its cell but the ship’s place, and walks the next cell a slab a frame', () => {
    const f = field();
    const rows = f.rows();
    const wrote = attr(f, 'aAt').version;
    const near = [HERE[0] + 3 * SECTOR, HERE[1], HERE[2] - SECTOR];
    f.setPlace(near);
    expect(f.rows()).toBe(rows);
    expect(attr(f, 'aAt').version).toBe(wrote);
    f.mesh.material.uniforms.uPlace.value.toArray().forEach((v, i) => expect(v).toBeCloseTo(near[i] - HERE[i], 0));
    // (into the next cell: the old rows drawn till the new are whole, 2·rings + 1 frames)
    const next = [HERE[0] + CELL, HERE[1], HERE[2]];
    for (let n = 0; n < 2 * f.rings; n++) {
      f.setPlace(next);
      expect(f.rows()).toBe(rows);
      expect(f.settled()).toBe(false);
    }
    f.setPlace(next);
    expect(f.settled()).toBe(true);
    expect(f.rows()).not.toBe(rows);
    expect(f.rows().map((r) => r.id)).toEqual(whole(next).rows.map((r) => r.id));
    expect(attr(f, 'aAt').version).toBeGreaterThan(wrote);
    expect(f.mesh.material.uniforms.uPlace.value.toArray()).toEqual([0, 0, 0]);
    f.dispose();
  });

  it('makes a jump’s far end whole at once, drawn from where the ship still is', () => {
    const f = field();
    const far = [HERE[0] + 40 * CELL, HERE[1], HERE[2]];
    f.setPlace(HERE, far, { quick: true });
    expect(f.settled()).toBe(true);
    expect(f.rows().map((r) => r.id)).toEqual(whole(far).rows.map((r) => r.id));
    f.mesh.material.uniforms.uPlace.value.toArray().forEach((v, i) => expect(v).toBeCloseTo(HERE[i] - far[i], -2));
    // (a broken place is no place)
    const rows = f.rows();
    f.setPlace([NaN, 0, 0]);
    f.setPlace(null);
    expect(f.rows()).toBe(rows);
    f.dispose();
  });

  it('leaves out what the near field draws, and writes only when that changes', () => {
    const f = field();
    const [a, b] = f.rows();
    f.hide([a.id, 'G:home']);
    expect(read(f, 'aReach', 0)[1]).toBe(1);
    expect(read(f, 'aReach', 1)[1]).toBe(0);
    const v = attr(f, 'aReach').version;
    f.hide(['G:home', a.id]);
    expect(attr(f, 'aReach').version).toBe(v);
    f.hide([b.id]);
    expect([read(f, 'aReach', 0)[1], read(f, 'aReach', 1)[1]]).toEqual([0, 1]);
    // (and still left out when the rows are made again)
    f.setPlace([HERE[0] + CELL, HERE[1], HERE[2]], undefined, { quick: true });
    const i = f.rows().findIndex((r) => r.id === b.id);
    if (i >= 0) expect(read(f, 'aReach', i)[1]).toBe(1);
    expect(DEEP_VERT).toContain('(1.0 - aReach.y)');
    f.dispose();
  });

  it('is dimmed behind the band’s own plane', () => {
    const f = field(null);
    const u = f.mesh.material.uniforms;
    f.setBand({ axis: [0, 0, 3], band: 0.4, near: 0.25 });
    expect(u.uAxis.value.toArray()).toEqual([0, 0, 1]);
    expect([u.uBand.value, u.uWidth.value]).toEqual([0.4, bandWidth(0.25)]);
    expect(DEEP_VERT).toContain('avoidance(dot(dir, uAxis), uWidth, uBand)');
    f.dispose();
  });

  it('works its size and light out on the chip by the near field’s rules, and stores no picture', () => {
    expect(DEEP_VERT).toContain(DEEP_GLSL);
    expect(DEEP_VERT).toContain('float span = atan(aReach.x, dist);');
    expect(DEEP_VERT).toContain('deepDrawn(span)');
    expect(DEEP_VERT).toContain('deepLight(span) * deepFade(dist, uReach)');
    expect(DEEP_VERT).toContain('deepInside(uBand)');
    expect(DEEP_VERT).toMatch(/gl_Position = show > 0\.002 \? .+ : vec4\(2\.0, 2\.0, 2\.0, 1\.0\);/);
    expect(DEEP_FRAG).toMatch(/if \(r >= 1\.0\) discard;/);
    expect(DEEP_FRAG).not.toMatch(/texture2D|texture\(|sampler/);
    expect(DEEP_FRAG).toContain('#include <colorspace_fragment>');
    for (const s of [DEEP_VERT, DEEP_FRAG]) expect(reservedIn(s)).toEqual([]);
  });

  it('does nothing once disposed, and can be disposed twice', () => {
    const f = field();
    const rows = f.rows();
    const spies = [vi.spyOn(f.mesh.geometry, 'dispose'), vi.spyOn(f.mesh.material, 'dispose')];
    f.dispose();
    f.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
    f.setPlace([HERE[0] + 9 * CELL, 0, 0], undefined, { quick: true });
    f.hide(['x']);
    f.setBand({ band: 1 });
    expect(f.rows()).toBe(rows);
    expect(f.settled()).toBe(true);
  });
});
