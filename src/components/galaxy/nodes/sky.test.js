import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import * as glsl from '../sky';
import * as nodes from './sky';
import { starSeen } from '../../../lib/space/starSky';
import { SYSTEMS, systemById } from '../systems';
import { wildsSeen } from '../skyBeacons';
import { allWilds, wildsNear } from '../wilds';

// a renderer as far as the bake uses it: where it draws to, what it draws
// (and, for the node renderer's prepare, compileAsync)
const fakeRenderer = () => {
  const before = new THREE.RenderTarget(4, 4);
  return {
    before,
    coordinateSystem: THREE.WebGLCoordinateSystem,
    autoClear: false,
    toneMapping: THREE.ACESFilmicToneMapping,
    xr: { enabled: false },
    target: before,
    getRenderTarget() {
      return this.target;
    },
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    setRenderTarget: vi.fn(function (t) {
      this.target = t;
    }),
    render: vi.fn(function (scene) {
      this.scene = scene;
      this.drew = { autoClear: this.autoClear, toneMapping: this.toneMapping };
    }),
  };
};
const plain = (v) => (Array.isArray(v) ? v.map(plain) : v?.toArray ? v.toArray() : v);
const flags = (m) => ({ transparent: m.transparent, blending: m.blending, side: m.side, depthWrite: m.depthWrite, depthTest: m.depthTest, fog: m.fog });
const bakeOf = (sky) => {
  const r = fakeRenderer();
  sky.bake(r);
  return r.scene.children[0].material;
};

// the stars. Both skies draw the atlas's systems (../skyStars.js), each where it lies from the system; ../sky.js
// with every sky's star look (lib/three/starLook.js: a way and the light that arrives, a waver, the one the
// nose is on), the twin with the look it had (a place, a size and a colour a star). So the twin is held to the
// same stars in the same places, each as big and as bright as that light makes it (starSeen), and to nothing
// drawn past them; it has none of the look's own uniforms, nor `stars`, the list the nose is put on
const ATLAS = [...SYSTEMS, ...allWilds()];
const atlas = () => ATLAS;
const STARS = 1; // (the stars are the sky's second child)
const LOOK_ONLY = ['uTime', 'uLive', 'uFocus', 'uStarBeta', 'uStarFwd']; // (the last two the Starlight shift's, at rest in the galaxy)
// → { count: how many ../sky.js draws, off: the most any of the twin's numbers for them is out by (a place, by
//   its share of the radius), dark: nothing of the twin's past them has a size or a colour }
const starsBeside = (a, n) => {
  const from = a.group.children[STARS];
  const to = n.group.children[STARS].geometry.attributes;
  const { position, aStops, aColor } = from.geometry.attributes;
  const count = from.geometry.drawRange.count;
  const radius = Number(from.material.defines.STAR_R);
  let off = to.position.count === position.count ? 0 : Infinity;
  for (let i = 0; i < count; i++) {
    const seen = starSeen(aStops.getX(i));
    off = Math.max(off, Math.abs(to.aSize.getX(i) - seen.size));
    for (let j = i * 3; j < i * 3 + 3; j++) off = Math.max(off, Math.abs(to.position.array[j] / radius - position.array[j]), Math.abs(to.aColor.array[j] - aColor.array[j] * seen.bright));
  }
  const dark = to.aSize.array.subarray(count).every((v) => v === 0) && to.aColor.array.subarray(count * 3).every((v) => v === 0);
  return { count, off, dark };
};

describe('galaxy/nodes/sky, the twin of galaxy/sky', () => {
  it('goes deep as the sky does: off unless asked, held to 0…2', () => {
    const a = glsl.createSky();
    const n = nodes.createSky();
    const deep = (s) => s.group.children[0].material.uniforms.uDeep.value;
    expect(deep(n)).toBe(deep(a));
    expect(deep(a)).toBe(0);
    for (const k of [1, 0.4, 3, -1]) {
      a.setDeep(k);
      n.setDeep(k);
      expect(deep(n)).toBe(deep(a));
    }
    expect(deep(a)).toBe(0);
    a.dispose();
    n.dispose();
  });
  it('exports what sky exports, and its numbers are the same', () => {
    expect(Object.keys(nodes).sort()).toEqual(Object.keys(glsl).sort());
    for (const s of SYSTEMS) expect(nodes.nebulaeOf(s)).toEqual(glsl.nebulaeOf(s));
    for (const small of [false, true])
      for (const level of [null, 'low', 'mid', 'high', 'ultra']) {
        expect(nodes.bakeSize({ small, level })).toBe(glsl.bakeSize({ small, level }));
        expect(nodes.starCount({ small, level })).toBe(glsl.starCount({ small, level }));
      }
  });

  it('draws the same things in the same order, each a node material with the same flags and uniforms', () => {
    const a = glsl.createSky({ level: 'low' });
    const n = nodes.createSky({ level: 'low' });
    // (all it has but `stars`: nothing aims by the twin)
    expect(Object.keys(n).sort()).toEqual(Object.keys(a).filter((k) => k !== 'stars').sort());
    expect(n.group.renderOrder).toBe(a.group.renderOrder);
    expect(n.group.children).toHaveLength(a.group.children.length);
    a.group.children.forEach((o, i) => {
      const t = n.group.children[i];
      expect(t.material.isNodeMaterial, `child ${i}`).toBe(true);
      expect(flags(t.material), `child ${i}`).toEqual(flags(o.material));
      // (the stars' material is the twin's own still: of the shared look's uniforms it has the ratio alone)
      const names = Object.keys(o.material.uniforms).filter((k) => i !== STARS || !LOOK_ONLY.includes(k));
      expect(Object.keys(t.material.uniforms).sort(), `child ${i}`).toEqual(names.sort());
      expect([t.renderOrder, t.frustumCulled, t.visible]).toEqual([o.renderOrder, o.frustumCulled, o.visible]);
    });
    expect(Object.keys(n.group.children[STARS].material.uniforms)).toEqual(['uDpr']);
    expect(Object.keys(a.group.children[STARS].material.uniforms).sort()).toEqual(['uDpr', ...LOOK_ONLY].sort());
    a.dispose();
    n.dispose();
  });

  it('bakes with a node material that has the same flags, and the same uniforms by name and value for a system', () => {
    for (const id of ['hoth', 'tatooine', 'kashyyyk']) {
      const a = glsl.createSky({ level: 'high' });
      const n = nodes.createSky({ level: 'high' });
      a.setSystem(systemById(id));
      n.setSystem(systemById(id));
      const ma = bakeOf(a);
      const mn = bakeOf(n);
      expect(mn.isNodeMaterial).toBe(true);
      expect(flags(mn)).toEqual(flags(ma));
      expect(Object.keys(mn.uniforms).sort()).toEqual(Object.keys(ma.uniforms).sort());
      for (const k of Object.keys(ma.uniforms)) expect(plain(mn.uniforms[k].value), `${id} ${k}`).toEqual(plain(ma.uniforms[k].value));
      a.dispose();
      n.dispose();
    }
    // and without the clouds (the universe map's sky), the same again
    const a = glsl.createSky({ level: 'high', clouds: false });
    const n = nodes.createSky({ level: 'high', clouds: false });
    a.setSystem(systemById('kashyyyk'));
    n.setSystem(systemById('kashyyyk'));
    const ma = bakeOf(a);
    const mn = bakeOf(n);
    for (const k of Object.keys(ma.uniforms)) expect(plain(mn.uniforms[k].value), `clouds off ${k}`).toEqual(plain(ma.uniforms[k].value));
    expect(plain(ma.uniforms.uNebCol.value)).toEqual([[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
    a.dispose();
    n.dispose();
  });

  it('places the same stars, suns and beacons for a system, and writes the frame’s uniforms by name', () => {
    const a = glsl.createSky({ level: 'mid', atlas });
    const n = nodes.createSky({ level: 'mid', atlas });
    for (const s of [a, n]) {
      s.setSystem(systemById('tatooine'));
      s.focus(s.beacons[3].id);
      s.update(new THREE.PerspectiveCamera(), 2.5);
      s.setRatio(1.5);
    }
    a.group.children.forEach((o, i) => {
      const t = n.group.children[i];
      // (the stars' buffers are each look's own: held beside each other below)
      for (const k of Object.keys(o.geometry.attributes)) if (i !== STARS && t.geometry.attributes[k]) expect(t.geometry.attributes[k].array, `child ${i} ${k}`).toEqual(o.geometry.attributes[k].array);
      for (const k of Object.keys(o.material.uniforms)) if (k !== 'uSky' && k !== 'uGrain' && !(i === STARS && LOOK_ONLY.includes(k))) expect(plain(t.material.uniforms[k].value), `child ${i} ${k}`).toEqual(plain(o.material.uniforms[k].value));
      expect(t.visible).toBe(o.visible);
    });
    // (the same stars in the same places, as big and as bright as their light makes them; none past them)
    const stars = starsBeside(a, n);
    expect(stars.count).toBeGreaterThan(1000);
    expect(stars.count).toBeLessThan(nodes.starCount({ level: 'mid' }));
    expect(stars.off).toBeLessThan(1e-6);
    expect(stars.dark).toBe(true);
    expect(n.group.children[STARS].material.uniforms.uDpr.value).toBe(1.5);
    expect(n.sunDirs.map(plain)).toEqual(a.sunDirs.map(plain));
    expect(n.beacons.map((b) => [b.id, plain(b.dir)])).toEqual(a.beacons.map((b) => [b.id, plain(b.dir)]));
    // (the other systems' stars drawn: as many as there are)
    const beaconsIn = (s) => s.group.children.find((o) => o.renderOrder === -17);
    expect(beaconsIn(n).geometry.instanceCount).toBe(beaconsIn(a).geometry.drawRange.count);
    // (and in another system, a sky of fewer: the last sky's stars past them are put out)
    for (const s of [a, n]) s.setSystem(systemById('hoth'));
    const next = starsBeside(a, n);
    expect(next.count).toBeGreaterThan(1000);
    expect(next.count).toBeLessThan(stars.count);
    expect([next.off < 1e-6, next.dark]).toEqual([true, true]);
    a.dispose();
    n.dispose();
  });

  it('draws the atlas’s stars but the ones it draws as beacons, as the sky does, and none without an atlas', () => {
    const wilds = (sys) => wildsSeen(sys, wildsNear);
    for (const opts of [{ level: 'low', wilds }, { level: 'high', wilds }, { level: 'high', beacons: false }, { small: true }]) {
      const a = glsl.createSky({ ...opts, atlas });
      const n = nodes.createSky({ ...opts, atlas });
      for (const s of [a, n]) s.setSystem(systemById('coruscant'));
      const stars = starsBeside(a, n);
      expect(stars.count, JSON.stringify(opts)).toBeGreaterThan(1000);
      expect(stars.count).toBeLessThanOrEqual(nodes.starCount(opts));
      expect([stars.off < 1e-6, stars.dark], JSON.stringify(opts)).toEqual([true, true]);
      a.dispose();
      n.dispose();
    }
    const a = glsl.createSky({ level: 'low' });
    const n = nodes.createSky({ level: 'low' });
    for (const s of [a, n]) s.setSystem(systemById('coruscant'));
    expect(starsBeside(a, n)).toEqual({ count: 0, off: 0, dark: true });
    a.dispose();
    n.dispose();
  });

  it('places the same three suns and the same uncharted stars for an uncharted system of three suns', () => {
    const triple = allWilds().find((w) => w.suns.length === 3);
    const wilds = (sys) => wildsSeen(sys, wildsNear);
    const a = glsl.createSky({ level: 'mid', wilds });
    const n = nodes.createSky({ level: 'mid', wilds });
    for (const s of [a, n]) s.setSystem(triple);
    a.group.children.forEach((o, i) => {
      const t = n.group.children[i];
      for (const k of Object.keys(o.geometry.attributes)) if (i !== STARS && t.geometry.attributes[k]) expect(t.geometry.attributes[k].array, `child ${i} ${k}`).toEqual(o.geometry.attributes[k].array);
      expect([t.visible, t.scale.x]).toEqual([o.visible, o.scale.x]);
    });
    expect(n.sunDirs).toHaveLength(3);
    expect(n.sunDirs.map(plain)).toEqual(a.sunDirs.map(plain));
    expect(n.beacons.map((b) => b.id)).toEqual(a.beacons.map((b) => b.id));
    expect(n.beacons.some((b) => b.id.startsWith('w-'))).toBe(true);
    const beaconsIn = (s) => s.group.children.find((o) => o.renderOrder === -17);
    expect(beaconsIn(n).geometry.instanceCount).toBe(a.beacons.length);
    a.dispose();
    n.dispose();
  });

  it('draws black until it is baked, then the cube; six faces, and the renderer left as it was', () => {
    const sky = nodes.createSky({ small: true });
    const look = sky.group.children[0].material.uniforms.uSky;
    expect(look.value).toBe(null);
    sky.setSystem(systemById('hoth'));
    const r = fakeRenderer();
    sky.bake(r);
    expect(r.render).toHaveBeenCalledTimes(6);
    expect(r.drew).toEqual({ autoClear: true, toneMapping: THREE.NoToneMapping });
    expect(look.value?.isCubeTexture).toBe(true);
    expect(look.value.image[0].width).toBe(512);
    expect(look.value.generateMipmaps).toBe(false);
    expect(r.target).toBe(r.before);
    expect(r.autoClear).toBe(false);
    expect(r.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    sky.dispose();
    sky.bake(r);
    expect(r.render).toHaveBeenCalledTimes(6);
  });

  it('has its shader compiled on the node renderer before the first bake, against the cube it bakes into', async () => {
    const r = fakeRenderer();
    let into = null;
    r.compileAsync = vi.fn(async function (scene) {
      into = this.target;
      return scene;
    });
    const sky = nodes.createSky({ small: true, renderer: r });
    await sky.prepare();
    expect(r.compileAsync).toHaveBeenCalledTimes(1);
    expect(into?.isCubeRenderTarget).toBe(true);
    const mats = [];
    r.compileAsync.mock.calls[0][0].traverse((o) => o.material && mats.push(o.material));
    expect(mats.map((m) => m.isNodeMaterial)).toEqual([true]);
    expect(r.target).toBe(r.before);
    expect(r.render).not.toHaveBeenCalled();
    sky.dispose();
    await sky.prepare();
    expect(r.compileAsync).toHaveBeenCalledTimes(1);
  });

  it('without its band, as the sky without its: no sphere drawn, nothing compiled or baked, the same seed', async () => {
    const r = fakeRenderer();
    r.compileAsync = vi.fn(async (scene) => scene);
    const a = glsl.createSky({ small: true, band: false });
    const n = nodes.createSky({ small: true, renderer: r, band: false });
    for (const s of [a, n]) s.setSystem(systemById('hoth'));
    expect(n.group.children[0].visible).toBe(false);
    expect(n.group.children[1].visible).toBe(true);
    await n.prepare();
    n.bake();
    expect(r.compileAsync).not.toHaveBeenCalled();
    expect(r.render).not.toHaveBeenCalled();
    expect(n.seed).toBe(a.seed);
    expect(n.seed).toBeGreaterThan(0);
    // (the noise it lends is GLSL: the twin has none to lend)
    expect(n.noise).toBe('');
    a.dispose();
    n.dispose();
  });

  it('has no panorama on a system without one', () => {
    const sky = nodes.createSky({ level: 'ultra' });
    sky.setSystem(systemById('kashyyyk'));
    const m = bakeOf(sky);
    expect(m.uniforms.uPanoOn.value).toBe(0);
    expect(m.uniforms.uPano.value).toBe(null);
    sky.dispose();
  });
});
