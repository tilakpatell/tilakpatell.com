import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { bakeSize, createSky, nebulaeOf, starCount } from './sky';
import FIXTURE from './__fixtures__/sky.json';
import { SYSTEMS, systemById } from './systems';
import { beaconsOf, wildsSeen } from './skyBeacons';
import { allWilds, wildsNear } from './wilds';

// a renderer as far as the bake uses it: where it draws to, what it draws
const fakeRenderer = () => {
  const before = new THREE.WebGLRenderTarget(4, 4);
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
// the bake's material (nodes/sky.test.js's helper): the scene is the last drawn
const bakeOf = (sky) => {
  const r = fakeRenderer();
  sky.bake(r);
  return r.scene.children[0].material;
};

describe('the nebulae', () => {
  it('gives each system three nebulae of its own, the same every time', () => {
    const a = nebulaeOf(systemById('hoth')), b = nebulaeOf(systemById('hoth')), c = nebulaeOf(systemById('naboo'));
    expect(a).toHaveLength(3); expect(a).toEqual(b); expect(a).not.toEqual(c);
    for (const n of a) { expect(Math.hypot(...n.dir)).toBeCloseTo(1, 5); expect(n.size).toBeGreaterThanOrEqual(0.18); expect(n.size).toBeLessThanOrEqual(0.45); }
  });

  it('gives every system colours and warps in range', () => {
    for (const s of SYSTEMS) {
      for (const n of nebulaeOf(s)) {
        expect(n.color).toMatch(/^#[0-9a-f]{6}$/);
        expect(n.warp).toBeGreaterThanOrEqual(0.6);
        expect(n.warp).toBeLessThanOrEqual(1.6);
        expect(n.size).toBeGreaterThanOrEqual(0.18);
        expect(n.size).toBeLessThanOrEqual(0.45);
      }
    }
  });
});

describe('the bake', () => {
  it('sizes its bake by the tier', () => { expect(bakeSize({ small: false })).toBe(1024); expect(bakeSize({ small: true })).toBe(512); });

  it('draws black until it is baked, then the cube; six faces, and the renderer left as it was', () => {
    const sky = createSky({ small: true });
    const look = sky.group.children[0].material.uniforms.uSky;
    expect(look.value).toBe(null);
    sky.setSystem(systemById('hoth'));
    const r = fakeRenderer();
    sky.bake(r);
    expect(r.render).toHaveBeenCalledTimes(6);
    expect(r.drew).toEqual({ autoClear: true, toneMapping: THREE.NoToneMapping });
    expect(look.value?.isCubeTexture).toBe(true);
    expect(look.value.image[0].width).toBe(512);
    expect(r.target).toBe(r.before);
    expect(r.autoClear).toBe(false);
    expect(r.toneMapping).toBe(THREE.ACESFilmicToneMapping);
    sky.dispose();
  });

  it('bakes into the renderer it was made with, and not at all once disposed', () => {
    const r = fakeRenderer();
    const sky = createSky({ renderer: r });
    sky.setSystem(systemById('tatooine'));
    sky.bake();
    expect(r.render).toHaveBeenCalledTimes(6);
    sky.dispose();
    sky.bake();
    sky.bake(fakeRenderer());
    expect(r.render).toHaveBeenCalledTimes(6);
  });

  it('without its band (the universe map’s, which draws its own) draws no sphere and bakes nothing, its stars and seed as ever', async () => {
    const r = fakeRenderer();
    r.compile = vi.fn();
    const sky = createSky({ small: true, renderer: r, band: false });
    const whole = createSky({ small: true });
    for (const s of [sky, whole]) s.setSystem(systemById('hoth'));
    expect(sky.group.children[0].visible).toBe(false);
    expect(whole.group.children[0].visible).toBe(true);
    await sky.prepare();
    sky.bake();
    expect(r.compile).not.toHaveBeenCalled();
    expect(r.render).not.toHaveBeenCalled();
    expect(sky.seed).toBe(whole.seed);
    expect(sky.seed).toBeGreaterThan(0);
    expect(sky.group.children[1].isPoints).toBe(true);
    expect(sky.group.children[1].visible).toBe(true);
    expect(sky.noise).toContain('float fbm7(vec3 p)');
    sky.dispose();
    whole.dispose();
  });

  it('without its stars (the universe map’s again, whose stars are the place’s own) makes none and draws none', () => {
    const sky = createSky({ small: true, band: false, stars: false });
    sky.setSystem(systemById('kashyyyk'));
    const points = sky.group.children[1];
    expect(points.isPoints).toBe(true);
    expect(points.visible).toBe(false);
    expect(points.geometry.attributes.position.count).toBe(0);
    // (its seed the system's all the same: the map's band is drawn with it)
    const whole = createSky({ small: true });
    whole.setSystem(systemById('kashyyyk'));
    expect(sky.seed).toBe(whole.seed);
    whole.dispose();
    sky.dispose();
  });

  it('has its shader made and linking before the first bake, against the cube it bakes into', async () => {
    const r = fakeRenderer();
    let into = null;
    r.compile = vi.fn((scene) => {
      into = r.target;
      const mats = new Set();
      scene.traverse((o) => o.material && mats.add(o.material));
      return mats;
    });
    r.properties = { get: () => ({ currentProgram: { isReady: () => true } }) };
    r.getContext = () => ({ isContextLost: () => false });
    const sky = createSky({ small: true, renderer: r });
    await sky.prepare();
    expect(r.compile).toHaveBeenCalledTimes(1);
    expect(into?.isWebGLCubeRenderTarget).toBe(true); // (the shader it bakes with: drawn to a target, no tone mapping)
    expect([...r.compile.mock.results[0].value].map((m) => m.isShaderMaterial)).toEqual([true]);
    expect(r.target).toBe(r.before); // (the renderer left as it was)
    expect(r.render).not.toHaveBeenCalled(); // (nothing drawn)
    sky.dispose();
    await sky.prepare();
    expect(r.compile).toHaveBeenCalledTimes(1);
  });
});

// the sky as it was before its fidelity went up (__fixtures__/sky.json: the
// bake's uniforms, and a hash of the first 4,200 stars, rounded); Hoth's and Tatooine's third nebula
// has since become the atlas's own nearest one (landmarks.js: the Ivax
// Nebula and the Kaliida Nebula), and the fixture's with it; Hoth's moved
// again when the systems' heights were picked anew for Scarif's, Lothal's
// and Kamino's canon squares (systems.js's LIFT), and Hoth's and Tatooine's
// both when they were picked again for the twelve worlds that went to the
// official map's squares (Hoth's -0.84 to -1.05, Tatooine's 0.98 to 1.4)
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const r2 = (v) => Math.round(v * 100) / 100;
const fnv = (s) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h.toString(16);
};
const starsOf = (sky) => sky.group.children.find((c) => c.isPoints && c.geometry.attributes.position.count > 1000).geometry.attributes;
const hashStars = (g, n) => {
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = [g.position.getX(i), g.position.getY(i), g.position.getZ(i), g.aSize.getX(i), g.aColor.getX(i), g.aColor.getY(i), g.aColor.getZ(i)].map(r4);
    out.push([r2(s[0]), r2(s[1]), r2(s[2]), r2(s[3] * 100) / 100, r2(s[4] * 100) / 100, r2(s[5] * 100) / 100, r2(s[6] * 100) / 100]);
  }
  return fnv(JSON.stringify(out));
};
const SYSTEM_OF = { hoth: () => systemById('hoth'), tatooine: () => systemById('tatooine'), 'kashyyyk-borrowed': () => ({ ...systemById('kashyyyk'), suns: [] }) };
const ser = (v) => (Array.isArray(v) ? v.map(ser) : typeof v === 'number' ? r4(v) : v.toArray().map(r4));

describe('its fidelity', () => {
  it('sizes the bake by level', () => {
    expect(bakeSize({ small: true, level: 'ultra' })).toBe(512);
    expect(bakeSize({ level: 'ultra' })).toBe(2048);
    expect(bakeSize({ level: 'high' })).toBe(1536);
    expect(bakeSize({ level: 'mid' })).toBe(1024);
    expect(bakeSize({ level: 'low' })).toBe(512);
    expect(bakeSize({ small: false })).toBe(1024);
    expect(bakeSize({ small: true })).toBe(512);
  });

  it('counts the stars by level', () => {
    expect(starCount({ level: 'ultra' })).toBe(12000);
    expect(starCount({ level: 'high' })).toBe(12000);
    expect(starCount({ level: 'mid' })).toBe(7000);
    expect(starCount({ level: 'low' })).toBe(3000);
    expect(starCount({ small: true, level: 'high' })).toBe(3000);
  });

  it('looks as it did: the same bake, and the same first 4,200 stars', () => {
    for (const [id, want] of Object.entries(FIXTURE)) {
      // (a borrowed sky is made as its borrowers make it, the universe map and the Rick and Morty page: beacons off)
      const sky = createSky({ level: 'high', beacons: id !== 'kashyyyk-borrowed' });
      sky.setSystem(SYSTEM_OF[id]());
      const r = fakeRenderer();
      let scene = null;
      r.render = vi.fn((s) => (scene = s));
      sky.bake(r);
      const un = scene.children[0].material.uniforms;
      for (const [k, v] of Object.entries(want.uniforms)) expect(ser(un[k].value), `${id} ${k}`).toEqual(v);
      const g = starsOf(sky);
      expect(g.position.count).toBe(12000);
      expect(hashStars(g, 4200), id).toBe(want.stars.hash);
      sky.dispose();
    }
  });

  it('bakes without mipmaps (the sky is only ever magnified)', () => {
    const sky = createSky({ level: 'ultra' });
    sky.setSystem(systemById('hoth'));
    sky.bake(fakeRenderer());
    const tex = sky.group.children[0].material.uniforms.uSky.value;
    expect(tex.generateMipmaps).toBe(false);
    expect(tex.minFilter).toBe(THREE.LinearFilter);
    expect(tex.image[0].width).toBe(2048);
    sky.dispose();
  });

  it('draws the stars past today\'s fainter, for depth rather than a new pattern', () => {
    const sky = createSky({ level: 'high' });
    sky.setSystem(systemById('hoth'));
    const g = starsOf(sky);
    const mean = (a, b) => {
      let s = 0;
      for (let i = a; i < b; i++) s += g.aColor.getX(i) + g.aColor.getY(i) + g.aColor.getZ(i);
      return s / (b - a);
    };
    expect(mean(4200, 12000)).toBeLessThan(mean(0, 4200) * 0.8);
    sky.dispose();
  });
});

describe('its clouds', () => {
  const kashyyyk = systemById('kashyyyk');
  it('bakes without them when asked, every star where it was', () => {
    const a = createSky({ clouds: false }), b = createSky();
    a.setSystem(kashyyyk);
    b.setSystem(kashyyyk);
    const ma = bakeOf(a), mb = bakeOf(b);
    for (const c of ma.uniforms.uNebCol.value) expect(c.toArray()).toEqual([0, 0, 0]);
    expect(mb.uniforms.uNebCol.value.map((c) => c.getHex())).toEqual(nebulaeOf(kashyyyk).map((n) => new THREE.Color(n.color).getHex()));
    expect(ma.uniforms.uSeed.value).toBe(mb.uniforms.uSeed.value);
    expect(ma.fragmentShader).toBe(mb.fragmentShader);
    const stars = (sky) => sky.group.children.filter((o) => o.geometry?.attributes?.position).map((o) => Array.from(o.geometry.attributes.position.array));
    expect(stars(a)).toEqual(stars(b));
    a.dispose();
    b.dispose();
  });
  it('leaves the galaxy’s sky as it was, for every system', () => {
    for (const s of SYSTEMS) {
      const sky = createSky();
      sky.setSystem(s);
      expect(bakeOf(sky).uniforms.uNebCol.value.map((c) => c.getHex())).toEqual(nebulaeOf(s).map((n) => new THREE.Color(n.color).getHex()));
      sky.dispose();
    }
  });
});

describe('its suns and the other stars', () => {
  const sunsIn = (sky) => sky.group.children.filter((o) => o.renderOrder === -18);
  const beaconsIn = (sky) => sky.group.children.find((o) => o.renderOrder === -17);
  it('shows as many suns as the system has, up to three, each where its light comes from', () => {
    const triple = allWilds().find((w) => w.suns.length === 3);
    const sky = createSky();
    for (const sys of [systemById('hoth'), systemById('tatooine'), triple]) {
      sky.setSystem(sys);
      expect(sunsIn(sky).filter((m) => m.visible), sys.id).toHaveLength(sys.suns.length);
      expect(sky.sunDirs.map((d) => d.toArray().map(r4))).toEqual(sys.suns.map((s) => new THREE.Vector3(...s.dir).normalize().toArray().map(r4)));
      sys.suns.forEach((s, i) => expect(sunsIn(sky)[i].scale.x).toBeCloseTo(sunsIn(sky)[0].scale.x * (s.size / sys.suns[0].size), 6));
    }
    // (and back to one, the third and second put away)
    sky.setSystem(systemById('hoth'));
    expect(sunsIn(sky).map((m) => m.visible)).toEqual([true, false, false]);
    sky.dispose();
  });

  it('draws the nearest uncharted systems’ stars with the rest when it’s given them, and from an uncharted system too', () => {
    const wilds = vi.fn((s) => wildsSeen(s, wildsNear));
    const sky = createSky({ wilds });
    for (const sys of [systemById('tatooine'), allWilds().find((w) => w.region === 'Wild Space')]) {
      sky.setSystem(sys);
      const want = beaconsOf(sys, wildsSeen(sys, wildsNear));
      expect(sky.beacons.map((b) => b.id)).toEqual(want.map((b) => b.id));
      expect(want.some((b) => b.wild)).toBe(true);
      const g = beaconsIn(sky).geometry;
      expect(g.drawRange.count).toBe(want.length);
      want.forEach((b, i) => expect(g.attributes.aSize.getX(i)).toBeCloseTo(b.size, 4));
    }
    sky.dispose();
    // (a borrowed sky, no jumping, never asks)
    const borrowed = createSky({ beacons: false, wilds });
    wilds.mockClear();
    borrowed.setSystem(systemById('tatooine'));
    expect(wilds).not.toHaveBeenCalled();
    expect(borrowed.beacons.some((b) => b.id.startsWith('w-'))).toBe(false);
    borrowed.dispose();
  });
});
