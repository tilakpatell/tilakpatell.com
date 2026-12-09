import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { bakeSize, createSky, nebulaeOf, starCount } from './sky';
import FIXTURE from './__fixtures__/sky.json';
import { STAR_FRAG, STAR_OUT, starDefines } from '../../lib/three/starLook';
import { BEACON_GLSL } from '../../lib/three/beaconLook';
import { starSeen } from '../../lib/space/starSky';
import { SYSTEMS, courseTo, systemById } from './systems';
import { beaconsOf, wildsSeen } from './skyBeacons';
import { SKY_STARS, aimStars, skyStarsOf } from './skyStars';
import { allWilds, wildsNear } from './wilds';

// every system there is, as the galaxy's scene hands them to its sky: the named, and the uncharted
const ATLAS = [...SYSTEMS, ...allWilds()];
const atlas = () => ATLAS;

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

// the sky's bake as it was before its fidelity went up (__fixtures__/sky.json: the
// bake's uniforms, rounded; the stars over it are held to the atlas below, not to a
// fixture: they were points thrown from the system's seed, the first 4,200 of them
// hashed here, and each is now a system where it lies); Hoth's and Tatooine's third nebula
// has since become the atlas's own nearest one (landmarks.js: the Ivax
// Nebula and the Kaliida Nebula), and the fixture's with it; Hoth's moved
// again when the systems' heights were picked anew for Scarif's, Lothal's
// and Kamino's canon squares (systems.js's LIFT), and Hoth's and Tatooine's
// both when they were picked again for the twelve worlds that went to the
// official map's squares (Hoth's -0.84 to -1.05, Tatooine's 0.98 to 1.4)
const r4 = (v) => Math.round(v * 1e4) / 1e4;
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

  it('looks as it did: the same bake, with the atlas’s stars over it or with none', () => {
    // (each sky twice: with no atlas given, and with the galaxy's)
    const skies = Object.entries(FIXTURE).flatMap(([id, want]) => [null, atlas].map((given) => [id, want, given]));
    for (const [id, want, given] of skies) {
      // (a borrowed sky is made as its borrowers make it, the universe map and the Rick and Morty page: beacons off)
      const sky = createSky({ level: 'high', beacons: id !== 'kashyyyk-borrowed', atlas: given });
      sky.setSystem(SYSTEM_OF[id]());
      const r = fakeRenderer();
      let scene = null;
      r.render = vi.fn((s) => (scene = s));
      sky.bake(r);
      const un = scene.children[0].material.uniforms;
      for (const [k, v] of Object.entries(want.uniforms)) expect(ser(un[k].value), `${id} ${k}`).toEqual(v);
      // (room for the level's 12,000 stars, and none drawn but the atlas's)
      const g = sky.group.children[1].geometry;
      expect(g.attributes.position.count).toBe(12000);
      expect(g.drawRange.count > 0, id).toBe(Boolean(given));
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
});

// its stars: every one a system of the atlas, where it lies from the system
// (skyStars.js), drawn with every sky's star look (lib/three/starLook.js). Which
// system a drawn star is, is read back from where it is drawn
describe('its stars, each a system of the atlas', () => {
  const HIGH = { level: 'high' };
  const tatooine = systemById('tatooine');
  const hoth = systemById('hoth');
  const wilds = (s) => wildsSeen(s, wildsNear);
  const starsIn = (sky) => sky.group.children[1];
  const beaconsIn = (sky) => sky.group.children.find((o) => o.renderOrder === -17);
  const key = (x, y, z) => [x, y, z].map(Math.fround).join();
  const systemsDrawn = (sky, sys) => {
    const where = new Map(ATLAS.filter((o) => o.id !== sys.id).map((o) => [key(...courseTo(sys, o)), o]));
    const g = starsIn(sky).geometry;
    const p = g.attributes.position;
    return Array.from({ length: g.drawRange.count }, (_, i) => where.get(key(p.getX(i), p.getY(i), p.getZ(i))) ?? null);
  };
  // where a buffer's first numbers first differ from a list's, or -1: the list is what it holds (one look for a whole sky)
  const differs = (attribute, want) => want.findIndex((v, i) => attribute.array[i] !== v);
  // the galaxy's own sky of a system: the atlas given, and the nearest uncharted among its beacons
  const skyOf = (sys, opts = {}) => {
    const sky = createSky({ ...HIGH, wilds, atlas, ...opts });
    sky.setSystem(sys);
    return sky;
  };

  it('has none without an atlas, none with its stars off, and none before a system is set', () => {
    const bare = createSky(HIGH);
    bare.setSystem(tatooine);
    const off = skyOf(tatooine, { stars: false });
    const unset = createSky({ ...HIGH, atlas });
    for (const sky of [bare, off, unset]) {
      expect(starsIn(sky).geometry.drawRange.count).toBe(0);
      expect(sky.stars).toEqual([]);
      sky.focus('w-L1-1');
      expect(starsIn(sky).material.uniforms.uFocus.value).toBe(-1);
      sky.dispose();
    }
  });

  it('draws the atlas’s systems, each where it lies from here and the brightest first: never its own, never one it draws as a beacon', () => {
    for (const sys of [tatooine, systemById('coruscant'), allWilds().find((w) => w.region === 'Wild Space')]) {
      const sky = skyOf(sys);
      const drawn = systemsDrawn(sky, sys);
      expect(drawn.length, sys.id).toBeGreaterThan(1000);
      expect(drawn.length).toBeLessThanOrEqual(starCount(HIGH));
      // (every star a system of the atlas, none twice; its own is no star of its sky)
      expect(drawn.every(Boolean), sys.id).toBe(true);
      const ids = drawn.map((o) => o.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).not.toContain(sys.id);
      // (the named and the nearest uncharted are its beacons, drawn once)
      const shown = new Set(sky.beacons.map((b) => b.id));
      expect([...shown].some((id) => id.startsWith('w-'))).toBe(true);
      expect(ids.some((id) => shown.has(id))).toBe(false);
      expect(drawn.every((o) => o.wild)).toBe(true);
      // (as skyStars.js lists them for the room this level has: where, how bright, what colour, its own number)
      const want = skyStarsOf(sys, ATLAS, { most: starCount(HIGH), skip: shown });
      const at = starsIn(sky).geometry.attributes;
      expect(ids).toEqual(want.ids);
      expect(want.count).toBe(drawn.length);
      expect([differs(at.position, want.dir), differs(at.aStops, want.stops), differs(at.aColor, want.tint), differs(at.aSeed, want.seed)]).toEqual([-1, -1, -1, -1]);
      for (let i = 1; i < want.count; i++) if (at.aStops.getX(i) > at.aStops.getX(i - 1)) expect.fail(`${sys.id}: star ${i} is brighter than the one before it`);
      sky.dispose();
    }
  });

  it('draws the named systems as stars too where it has no beacons (a borrowed sky)', () => {
    const sky = skyOf(tatooine, { beacons: false, wilds: null });
    const ids = new Set(systemsDrawn(sky, tatooine).map((o) => o?.id));
    expect(ids.has(undefined)).toBe(false);
    expect(ids.has('tatooine')).toBe(false);
    expect(SYSTEMS.filter((o) => ids.has(o.id)).length).toBeGreaterThan(SYSTEMS.length / 2);
    sky.dispose();
  });

  it('holds no more than the level has room for, the brightest of them', () => {
    const high = skyOf(tatooine);
    const whole = high.stars;
    high.dispose();
    for (const tier of [{ level: 'low' }, { level: 'mid' }, { small: true, level: 'high' }, {}]) {
      const sky = skyOf(tatooine, { level: null, ...tier });
      const count = starsIn(sky).geometry.drawRange.count;
      expect(count, JSON.stringify(tier)).toBeLessThanOrEqual(starCount(tier));
      expect(count).toBeGreaterThan(1000);
      // (the nose is put on the same stars at any level: the brightest are the first in)
      const n = Math.min(sky.stars.length, whole.length);
      expect(sky.stars.slice(0, n).map((s) => s.id)).toEqual(whole.slice(0, n).map((s) => s.id));
      sky.dispose();
    }
    // (the atlas has more to show than the lowest level holds: its sky is full)
    const low = skyOf(tatooine, { level: 'low' });
    expect(starsIn(low).geometry.drawRange.count).toBe(starCount({ level: 'low' }));
    low.dispose();
  });

  it('gives the ones bright enough to put the nose on, brightest first, each with its way, made once a system', () => {
    const sky = skyOf(tatooine);
    const drawn = systemsDrawn(sky, tatooine);
    const { stars } = sky;
    expect(stars.length).toBeGreaterThan(0);
    expect(stars.length).toBeLessThan(drawn.length);
    // (the first of the buffer, in its order; the next one in is too faint)
    expect(stars.map((s) => s.id)).toEqual(drawn.slice(0, stars.length).map((o) => o.id));
    for (const s of stars) {
      if (s.seen < SKY_STARS.aim) expect.fail(`${s.id} is only ${s.seen} bright`);
      const way = courseTo(tatooine, systemById(s.id));
      if (s.dir.some((v, j) => Math.abs(v - way[j]) > 1e-6)) expect.fail(`${s.id} is not where it lies`);
    }
    expect(starSeen(starsIn(sky).geometry.attributes.aStops.getX(stars.length)).bright).toBeLessThan(SKY_STARS.aim);
    expect(stars).toEqual(aimStars(skyStarsOf(tatooine, ATLAS, { most: starCount(HIGH), skip: new Set(sky.beacons.map((b) => b.id)) })));
    expect(sky.stars).toBe(stars); // (the scene reads them every frame)
    // (another system: another sky's)
    sky.setSystem(hoth);
    expect(sky.stars).not.toBe(stars);
    expect(sky.stars.map((s) => s.id)).toEqual(systemsDrawn(sky, hoth).slice(0, sky.stars.length).map((o) => o.id));
    expect(sky.stars.map((s) => s.id)).not.toEqual(stars.map((s) => s.id));
    sky.dispose();
  });

  it('marks the star the nose is on by its place among them, and none for a beacon, for no star or in a new system', () => {
    const sky = skyOf(tatooine);
    const drawn = systemsDrawn(sky, tatooine);
    const focus = starsIn(sky).material.uniforms.uFocus;
    const lit = () => Array.from(beaconsIn(sky).geometry.attributes.aFocus.array).filter(Boolean).length;
    expect(focus.value).toBe(-1);
    sky.focus(sky.stars[7].id);
    expect(focus.value).toBe(7);
    expect(lit()).toBe(0);
    // (one too faint to steer at is still a star of this sky: a jump's own, as it comes round onto it)
    sky.focus(drawn.at(-1).id);
    expect(focus.value).toBe(drawn.length - 1);
    // (a beacon is marked as a beacon is, and no star with it)
    sky.focus(sky.beacons[3].id);
    expect(focus.value).toBe(-1);
    expect(beaconsIn(sky).geometry.attributes.aFocus.getX(3)).toBe(1);
    expect(lit()).toBe(1);
    sky.focus(sky.stars[0].id);
    expect(focus.value).toBe(0);
    expect(lit()).toBe(0);
    sky.focus(null);
    expect(focus.value).toBe(-1);
    sky.focus('nowhere');
    expect(focus.value).toBe(-1);
    // (set again, the mark is let go: the buffer is another sky's)
    const held = sky.stars[2].id;
    sky.focus(held);
    expect(focus.value).toBe(2);
    sky.setSystem(hoth);
    expect(focus.value).toBe(-1);
    sky.focus(held);
    expect(focus.value).toBe(systemsDrawn(sky, hoth).findIndex((o) => o.id === held));
    sky.dispose();
  });

  it('throbs the picked beacon by the light every sky shares (lib/three/beaconLook.js), always live', () => {
    const sky = skyOf(tatooine);
    const { vertexShader, fragmentShader } = beaconsIn(sky).material;
    expect(vertexShader).toContain(BEACON_GLSL);
    expect(vertexShader).toContain('float pulse = beaconPulse(aFocus, uTime, 1.0);');
    expect(vertexShader).toContain('gl_PointSize = aSize * uDpr * pulse;');
    expect(fragmentShader).toContain('beaconLight(gl_PointCoord * 2.0 - 1.0, vColor, vFocus)');
    sky.dispose();
  });

  it('rides with the camera, tells its stars the time, and holds their waver still when asked', () => {
    const sky = skyOf(tatooine);
    const u = starsIn(sky).material.uniforms;
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(3, -4, 5);
    expect([u.uTime.value, u.uLive.value, u.uDpr.value]).toEqual([0, 1, 1]);
    sky.update(camera, 2.5);
    expect(sky.group.position.toArray()).toEqual([3, -4, 5]);
    expect([u.uTime.value, u.uLive.value]).toEqual([2.5, 1]);
    expect(beaconsIn(sky).material.uniforms.uTime.value).toBe(2.5);
    sky.update(camera, 3, { live: false });
    expect([u.uTime.value, u.uLive.value]).toEqual([3, 0]);
    sky.update(camera, 4, { live: true });
    expect([u.uTime.value, u.uLive.value]).toEqual([4, 1]);
    sky.setRatio(1.5);
    expect(u.uDpr.value).toBe(1.5);
    sky.dispose();
  });

  it('draws them with every sky’s star look, as ways out from the middle, just inside the sphere', () => {
    const sky = skyOf(tatooine);
    const { material, geometry } = starsIn(sky);
    // (and the Starlight shift's, at rest here: the galaxy's sky isn't bent)
    expect(Object.keys(material.uniforms).sort()).toEqual(['uDpr', 'uFocus', 'uLive', 'uStarBeta', 'uStarFwd', 'uTime']);
    expect(material.uniforms.uStarBeta.value).toBe(0);
    expect(material.fragmentShader).toBe(STAR_FRAG);
    expect(material.vertexShader).toContain(STAR_OUT);
    expect(material.vertexShader).toContain('starOut(position, aStops, aColor, aSeed, 1.0)');
    const radius = sky.group.children[0].geometry.parameters.radius;
    expect(Object.keys(material.defines)).toEqual(Object.keys(starDefines(radius)));
    expect(Number(material.defines.STAR_R)).toBeLessThan(radius);
    expect(Number(material.defines.STAR_R)).toBeGreaterThan(radius * 0.9);
    // (the buffer holds the ways, a unit long: the look puts them out at its radius)
    const p = geometry.attributes.position;
    for (let i = 0; i < geometry.drawRange.count; i++) if (Math.abs(Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) - 1) > 1e-6) expect.fail(`star ${i} is not a unit way`);
    expect([material.blending, material.transparent, material.depthWrite]).toEqual([THREE.AdditiveBlending, true, false]);
    sky.dispose();
  });
});

describe('its clouds', () => {
  const kashyyyk = systemById('kashyyyk');
  it('bakes without them when asked, every star where it was', () => {
    const a = createSky({ clouds: false, atlas }), b = createSky({ atlas });
    a.setSystem(kashyyyk);
    b.setSystem(kashyyyk);
    const ma = bakeOf(a), mb = bakeOf(b);
    for (const c of ma.uniforms.uNebCol.value) expect(c.toArray()).toEqual([0, 0, 0]);
    expect(mb.uniforms.uNebCol.value.map((c) => c.getHex())).toEqual(nebulaeOf(kashyyyk).map((n) => new THREE.Color(n.color).getHex()));
    expect(ma.uniforms.uSeed.value).toBe(mb.uniforms.uSeed.value);
    expect(ma.fragmentShader).toBe(mb.fragmentShader);
    const stars = (sky) => sky.group.children.filter((o) => o.geometry?.attributes?.position).map((o) => Array.from(o.geometry.attributes.position.array));
    expect(stars(a)).toEqual(stars(b));
    expect(a.group.children[1].geometry.drawRange.count).toBeGreaterThan(1000);
    expect(a.group.children[1].geometry.drawRange.count).toBe(b.group.children[1].geometry.drawRange.count);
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
