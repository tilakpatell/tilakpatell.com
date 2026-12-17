import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { reservedIn } from '../__fixtures__/glsl';
import { picturesIn } from '../../../lib/three/gpuWork';
import { SECTOR } from '../../../lib/space/address';
import { DEEP_GLSL, bandWidth } from './deep';
import { galaxyMost, galaxySky, galaxyTargets } from './galaxies';
import { GALAXY_FRAG, GALAXY_VERT, createGalaxyField } from './galaxyField';
import { HOME_GALAXY } from './place';
import { bakedSteps } from './bakedGalaxies';
import { BAKED_GALAXY_FRAG } from './bakedGalaxyShader';
import { GALAXY_VOLUME_VERT } from './galaxyVolume';

// well outside the home galaxy, so it is on the sky with the rest
const FAR = [60 * SECTOR, 20 * SECTOR, 10 * SECTOR];
const field = (place = FAR) => {
  const f = createGalaxyField({ small: true });
  if (place) f.setPlace(place);
  return f;
};
const attr = (f, name) => f.mesh.geometry.attributes[name];
// instance i of an attribute, as numbers
const read = (f, name, i) => {
  const a = attr(f, name);
  return Array.from(a.array.subarray(i * a.itemSize, (i + 1) * a.itemSize));
};
const f32 = (list) => Array.from(new Float32Array(list));
const marked = (f) => Array.from({ length: f.count }, (_, i) => i).filter((i) => read(f, 'aShow', i)[3] === 1);

describe('the far galaxies, drawn', () => {
  it('has the turbulence map in the picture upload list before the first draw, once per field', async () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    const f = createGalaxyField({ level: 'high' });
    const small = field();
    try {
      f.setPlace(FAR);
      await small.ahead();
      expect(spy).not.toHaveBeenCalled();
      const pending = f.ahead();
      const again = f.ahead();
      const [url, loaded] = spy.mock.calls[0];
      expect(url).toBe('/astra/galaxy-turbulence.webp');
      const texture = new THREE.Texture();
      loaded(texture);
      await Promise.all([pending, again]);
      expect(picturesIn(f.mesh.material)).toEqual([texture]);
      expect([texture.flipY, texture.wrapS, texture.wrapT]).toEqual([false, THREE.RepeatWrapping, THREE.RepeatWrapping]);
      f.mesh.onBeforeRender();
      expect(spy).toHaveBeenCalledOnce();
    } finally {
      spy.mockRestore();
      f.dispose();
      small.dispose();
    }
  });

  it('keeps the neutral field on failure and disposes a texture that arrives after leaving', async () => {
    const spy = vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(() => {});
    const f = createGalaxyField({ level: 'high' });
    const left = createGalaxyField({ level: 'high' });
    try {
      const neutral = f.mesh.material.uniforms.turbulence.value;
      const failed = f.ahead();
      spy.mock.calls[0][3](new Error('offline'));
      await failed;
      expect(f.mesh.material.uniforms.turbulence.value).toBe(neutral);
      const pending = left.ahead();
      left.dispose();
      const texture = new THREE.Texture();
      const disposed = vi.spyOn(texture, 'dispose');
      spy.mock.calls[1][1](texture);
      await pending;
      expect(disposed).toHaveBeenCalledOnce();
    } finally {
      spy.mockRestore();
      f.dispose();
      left.dispose();
    }
  });

  it('integrates one volume per galaxy above the low tier, in the disc’s original frame', () => {
    for (const [level, steps] of [['mid', 32], ['high', 64], ['ultra', 98]]) {
      const f = createGalaxyField({ level });
      f.setPlace(FAR);
      expect(f.count).toBe(galaxyMost({ level }));
      expect(f.mesh.geometry.instanceCount).toBe(f.count);
      expect(f.mesh.material.side).toBe(THREE.BackSide);
      expect(f.mesh.material.defines.GALAXY_STEPS).toBe(steps);
      expect(f.mesh.geometry.attributes.position.count).toBe(24);
      const g = f.rows()[0];
      expect(read(f, 'aShape', 0).slice(1)).toEqual(f32([g.arms, g.wind, g.seed]));
      expect(read(f, 'aOld', 0)).toEqual(f32(g.old));
      expect(read(f, 'aShow', 0)[0]).toBeCloseTo(g.fade * g.light, 6);
      f.focus(f.targets()[0].id);
      expect(marked(f)).toHaveLength(1);
      expect(f.mesh.material.uniforms.turbulence.value.image.data.slice(0, 3)).toEqual(new Uint8Array([128, 128, 128]));
      const stars = f.mesh.children[0];
      expect(stars.isPoints).toBe(true);
      expect(stars.visible).toBe(true);
      expect(stars.geometry.attributes.position.count).toBe({ mid: 12000, high: 56000, ultra: 186000 }[level]);
      const version = stars.geometry.attributes.position.version;
      f.focus(null);
      expect(stars.geometry.attributes.position.version).toBe(version);
      f.dispose();
    }
  });

  it('draws the baked family on every level only behind ?galaxies=baked, the same picture with fewer steps', () => {
    expect(createGalaxyField({ level: 'ultra' }).mode).toBe('off');
    for (const [level, small] of [['ultra', false], ['high', false], ['mid', false], ['low', false], ['ultra', true]]) {
      const off = createGalaxyField({ level, small });
      const f = createGalaxyField({ level, small, mode: 'baked' });
      f.setPlace(FAR);
      expect(f.mode).toBe('baked');
      expect(f.mesh.material.fragmentShader).toBe(BAKED_GALAXY_FRAG);
      expect(f.mesh.material.vertexShader).toBe(GALAXY_VOLUME_VERT);
      expect(f.mesh.material.defines).toEqual({ BAKED_STEPS: bakedSteps({ small, level }) });
      expect(f.mesh.material.side).toBe(THREE.BackSide);
      expect(f.mesh.geometry.attributes.position.count).toBe(24);
      // (one box a galaxy, as many galaxies as the level shows today, no turbulence and no resolved stars)
      expect(f.count).toBe(galaxyMost({ small, level }));
      expect(f.mesh.material.uniforms.turbulence).toBeUndefined();
      expect(f.mesh.children).toHaveLength(0);
      expect(f.mesh.material.uniforms.uBakedReady.value).toBe(0);
      // (and the switch off is today's field, untouched)
      expect(off.mesh.material.fragmentShader).not.toBe(BAKED_GALAXY_FRAG);
      expect(off.mesh.material.uniforms.bakedA).toBeUndefined();
      f.dispose();
      off.dispose();
    }
  });

  it('is one draw: a disc and a heart for each galaxy the tier shows', () => {
    const f = field(null);
    const most = galaxyMost({ small: true });
    expect(f.mesh).toBeInstanceOf(THREE.Mesh);
    expect(f.mesh.geometry.isInstancedBufferGeometry).toBe(true);
    expect([f.count, f.mesh.geometry.instanceCount]).toEqual([most * 2, most * 2]);
    expect(createGalaxyField({ small: true, level: 'ultra' }).count).toBe(most * 2);
    const sizes = { aCentre: 3, aU: 3, aV: 3, aShape: 4, aOld: 3, aYoung: 3, aShow: 4 };
    for (const [name, size] of Object.entries(sizes)) {
      expect(attr(f, name).isInstancedBufferAttribute).toBe(true);
      expect([attr(f, name).itemSize, attr(f, name).count]).toEqual([size, f.count]);
      expect(GALAXY_VERT).toMatch(new RegExp(`attribute vec${size} ${name};`));
    }
    // (a quad from corner to corner, so its own −1 … 1 is the disc’s)
    expect(Array.from(attr(f, 'position').array).filter((_, i) => i % 3 < 2).every((v) => Math.abs(v) === 1)).toBe(true);
    // (nothing shows, and there is nothing to aim at, until it is told where the ship is)
    expect(Array.from(attr(f, 'aShow').array).every((v) => v === 0)).toBe(true);
    expect([f.rows(), f.targets()]).toEqual([[], []]);
    f.dispose();
  });

  it('rides between the band and the stars, its light added, never culled, seen from either side', () => {
    const f = field(null);
    const m = f.mesh.material;
    expect(f.mesh.renderOrder).toBe(-19.5);
    expect(f.mesh.frustumCulled).toBe(false);
    expect(m.name).toBe('sky.galaxies');
    expect(m.blending).toBe(THREE.AdditiveBlending);
    expect(m.transparent).toBe(true);
    expect(m.depthWrite).toBe(false);
    expect(m.side).toBe(THREE.DoubleSide);
    expect([m.vertexShader, m.fragmentShader]).toEqual([GALAXY_VERT, GALAXY_FRAG]);
    f.setTime(7.5);
    expect(m.uniforms.uTime.value).toBe(7.5);
    f.dispose();
  });

  it('writes each galaxy where it lies, as big as it is drawn there, in its own plane and colours', () => {
    const f = field();
    const rows = f.rows();
    expect(rows).toEqual(galaxySky(FAR, { most: galaxyMost({ small: true }) }));
    expect(rows.length).toBeGreaterThan(5);
    expect(rows.map((r) => r.id)).toContain(HOME_GALAXY.id);
    const radius = Math.hypot(...read(f, 'aCentre', 0));
    // (inside the band’s sphere)
    expect(radius > 5000 && radius < 5200).toBe(true);
    const kinds = new Map();
    rows.forEach((g, n) => {
      const [disc, heart] = [n * 2, n * 2 + 1];
      const size = Math.tan(g.drawn) * radius;
      expect(g.drawn).toBeGreaterThanOrEqual(g.span); // (./galaxies.js's galaxyDrawn: never smaller than it is)
      for (const i of [disc, heart]) {
        read(f, 'aCentre', i).forEach((c, j) => expect(c / radius).toBeCloseTo(g.dir[j], 5));
        expect(read(f, 'aOld', i)).toEqual(f32(g.old));
        expect(read(f, 'aYoung', i)).toEqual(f32(g.young));
        expect(read(f, 'aShape', i).slice(1)).toEqual(f32([g.arms, g.wind, g.seed]));
        expect(read(f, 'aShow', i)[0]).toBeCloseTo(g.fade * g.light, 6);
        expect(read(f, 'aShow', i)[0]).toBeGreaterThan(0);
        expect(read(f, 'aShow', i)[3]).toBe(0);
      }
      // (its disc: its own two ways, as long as its radius is on the sky)
      read(f, 'aU', disc).forEach((c, j) => expect(c / size).toBeCloseTo(g.u[j], 4));
      read(f, 'aV', disc).forEach((c, j) => expect(c / size).toBeCloseTo(g.v[j], 4));
      expect(read(f, 'aShow', disc)[1]).toBe(0);
      // (its heart: a round light that faces the ship, no wider than its disc)
      expect(read(f, 'aShow', heart)[1]).toBe(1);
      const [wide, ...rest] = read(f, 'aU', heart);
      expect(wide > 0 && wide <= size * 1.0001).toBe(true);
      expect(rest).toEqual([0, 0]);
      // (and its disc's axis, across its two ways, for the dust lane across it edge on)
      const axis = read(f, 'aV', heart);
      expect(Math.hypot(...axis)).toBeCloseTo(1, 5);
      expect(Math.abs(axis[0] * g.u[0] + axis[1] * g.u[1] + axis[2] * g.u[2])).toBeLessThan(1e-5);
      expect(Math.abs(axis[0] * g.v[0] + axis[1] * g.v[1] + axis[2] * g.v[2])).toBeLessThan(1e-5);
      // (seen edge on a disc is as much light in less sky: lifted, and never without end; a heart is not)
      const lift = read(f, 'aShow', disc)[2];
      expect(lift).toBeGreaterThanOrEqual(1);
      expect(lift).toBeLessThan(4);
      if (g.face > 0.5) expect(lift).toBeCloseTo(1 / g.face, 5);
      expect(read(f, 'aShow', heart)[2]).toBe(1);
      const kind = read(f, 'aShape', disc)[0];
      expect(kinds.get(g.kind) ?? kind).toBe(kind);
      kinds.set(g.kind, kind);
    });
    expect(new Set(kinds.values()).size).toBe(kinds.size);
    // (and nothing where there is no galaxy to show)
    for (let i = rows.length * 2; i < f.count; i++) expect(read(f, 'aShow', i)).toEqual([0, 0, 0, 0]);
    f.dispose();
  });

  it('makes its rows again only when the ship has flown a way, and at once after a leap', () => {
    const f = field();
    const rows = f.rows();
    const wrote = attr(f, 'aShow').version;
    expect(wrote).toBeGreaterThan(0);
    for (const p of [FAR, [FAR[0] + 100, FAR[1] - 100, FAR[2] + 100], [NaN, 0, 0], null]) f.setPlace(p);
    expect(f.rows()).toBe(rows);
    expect(attr(f, 'aShow').version).toBe(wrote);
    f.setPlace([FAR[0] + SECTOR, FAR[1], FAR[2]]);
    expect(f.rows()).not.toBe(rows);
    expect(f.rows()).toEqual(galaxySky([FAR[0] + SECTOR, FAR[1], FAR[2]], { most: galaxyMost({ small: true }) }));
    for (const name of Object.keys(f.mesh.geometry.attributes)) if (name !== 'position') expect(attr(f, name).version).toBeGreaterThan(wrote);
    // (into a galaxy: its picture is gone, it is the band now)
    f.setPlace([0, 0, 0]);
    expect(f.rows().map((r) => r.id)).not.toContain(HOME_GALAXY.id);
    f.dispose();
  });

  it('lends the aim its targets, and says which galaxy a target is the way into', () => {
    const f = field();
    const targets = f.targets();
    expect(targets).toEqual(galaxyTargets(f.rows()));
    expect(targets.length).toBeGreaterThan(3);
    // (kept until the rows are made again)
    expect(f.targets()).toBe(targets);
    for (const t of targets) expect(f.nameOf(t.id)).toBe(t.name);
    expect(f.nameOf(targets.find((t) => t.galaxy === HOME_GALAXY.id).id)).toBe('The Home Galaxy');
    for (const junk of ['E:999,999:0', HOME_GALAXY.id, '', null, undefined]) expect(f.nameOf(junk)).toBeNull();
    f.setPlace([FAR[0] + SECTOR, FAR[1], FAR[2]]);
    expect(f.targets()).not.toBe(targets);
    f.dispose();
  });

  it('has the one aimed at beat: its disc and its heart, and no other', () => {
    const f = field();
    const [first, second] = f.targets();
    const at = (t) => f.rows().findIndex((r) => r.id === t.galaxy);
    expect(marked(f)).toEqual([]);
    f.focus(first.id);
    expect(marked(f)).toEqual([at(first) * 2, at(first) * 2 + 1]);
    f.focus(second.id);
    expect(marked(f)).toEqual([at(second) * 2, at(second) * 2 + 1]);
    // (still the one when the rows are made again)
    f.setPlace([FAR[0] + SECTOR, FAR[1], FAR[2]]);
    expect(marked(f)).toEqual([at(second) * 2, at(second) * 2 + 1]);
    for (const id of [null, 'E:999,999:0', second.galaxy]) {
      f.focus(second.id);
      expect(marked(f)).toHaveLength(2);
      f.focus(id);
      expect(marked(f)).toEqual([]);
    }
    // (and held bright, not beating, when told nothing moves)
    expect(GALAXY_VERT).toMatch(/float beat = aShow\.w \* .*sin\(uTime[^;]*\) \* uLive\);/);
    f.setTime(3, false);
    expect([f.mesh.material.uniforms.uTime.value, f.mesh.material.uniforms.uLive.value]).toEqual([3, 0]);
    f.setTime(4);
    expect(f.mesh.material.uniforms.uLive.value).toBe(1);
    f.dispose();
  });

  it('works its look out a pixel: nothing is stored, and one with nothing to show is not drawn', () => {
    expect(GALAXY_FRAG).not.toMatch(/texture2D|texture\(|sampler/);
    expect(Object.keys(field(null).mesh.material.uniforms).sort()).toEqual(['uAxis', 'uBand', 'uGain', 'uLive', 'uSeenBand', 'uSeenDim', 'uSeenLit', 'uSeenSat', 'uSeenTime', 'uSeenTwinkle', 'uTime', 'uWidth']);
    // (round, never a lit square; put off the screen when there is none of it)
    expect(GALAXY_FRAG).toMatch(/if \(r >= 1\.0\) discard;/);
    expect(GALAXY_VERT).toMatch(/gl_Position = aShow\.x > 0\.0 \? .+ : vec4\(2\.0, 2\.0, 2\.0, 1\.0\);/);
    expect(GALAXY_FRAG).toContain('#include <colorspace_fragment>');
    for (const v of ['vec2 vUv', 'vec4 vShape', 'vec3 vOld', 'vec3 vYoung', 'vec3 vShow', 'vec3 vLane']) for (const s of [GALAXY_VERT, GALAXY_FRAG]) expect(s).toContain(`varying ${v};`);
    for (const s of [GALAXY_VERT, GALAXY_FRAG]) expect(reservedIn(s)).toEqual([]);
  });

  it('is dimmed behind the band’s own plane, as the deep field is', () => {
    const f = field(null);
    const u = f.mesh.material.uniforms;
    expect([u.uBand.value, u.uWidth.value]).toEqual([0, bandWidth(0)]);
    f.setBand({ axis: [0, 2, 0], band: 0.6, near: 0.5 });
    expect(u.uAxis.value.toArray()).toEqual([0, 1, 0]);
    expect([u.uBand.value, u.uWidth.value]).toEqual([0.6, bandWidth(0.5)]);
    // (no axis given: the last one kept)
    f.setBand({ band: 1 });
    expect([u.uAxis.value.toArray(), u.uBand.value, u.uWidth.value]).toEqual([[0, 1, 0], 1, bandWidth(0)]);
    expect(GALAXY_VERT).toContain(DEEP_GLSL);
    expect(GALAXY_VERT).toMatch(/float avoid = avoidance\(dot\(normalize\(aCentre\), uAxis\), uWidth, uBand\);/);
    f.dispose();
  });

  it('does nothing once disposed, and can be disposed twice', () => {
    const f = field();
    const rows = f.rows();
    const id = f.targets()[0].id;
    const spies = [vi.spyOn(f.mesh.geometry, 'dispose'), vi.spyOn(f.mesh.material, 'dispose')];
    f.dispose();
    f.dispose();
    for (const spy of spies) expect(spy).toHaveBeenCalledTimes(1);
    f.setPlace([0, 0, 0]);
    f.focus(id);
    expect(f.rows()).toBe(rows);
    expect(marked(f)).toEqual([]);
    expect(f.targets()).toEqual([]);
    expect(f.nameOf(id)).toBeNull();
  });
});
