import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GLASS, GLOW, LAMP, createPortalSpill, glowAt } from './portalSpill';
import { NEAR, SHIPS, SPILL, THINGS, shipAt } from './portalSpillPlan';
import { METRES } from './portalSpillProps';
import { STUFF } from './portalSpillMaterials';
import { METRE } from './foot';

const AT = [-3000, 40, 900];
const R = 55;
const setup = (o = {}) => {
  const parent = new THREE.Group();
  const made = [];
  const gone = [];
  const make = (kind) => {
    const model = { kind, group: new THREE.Group(), fit: 2, ticks: 0, update: () => model.ticks++, dispose: () => gone.push(kind) };
    made.push(model);
    return model;
  };
  const asked = [];
  const load = (url) => (asked.push(url), Promise.resolve(new THREE.Texture()));
  const spill = createPortalSpill(parent, { at: AT, r: R, make, load, ...o });
  const camera = new THREE.PerspectiveCamera();
  const from = (far) => {
    camera.position.set(AT[0] + far * 0.6, AT[1], AT[2] + far * 0.8);
    camera.lookAt(...AT);
    camera.updateMatrixWorld(true);
    return camera;
  };
  const things = () => spill.group.children.filter((o) => o.isMesh);
  const berth = () => spill.group.children.find((o) => !o.isMesh);
  return { parent, spill, made, gone, from, things, berth, asked };
};

describe('what comes out of the portal, drawn', () => {
  it('draws nothing and builds nothing from across the map', () => {
    const { spill, made, from, things } = setup();
    spill.update(30, from(SPILL.see * 1.2));
    expect(spill.group.visible).toBe(false);
    expect(made).toHaveLength(0);
    expect(things().every((m) => !m.geometry.getAttribute('position'))).toBe(true);
  });

  it('launches toward the pilot and keeps released ships and things on course as the pilot turns or moves', () => {
    const { spill, from, things, berth } = setup();
    const camera = from(600);
    spill.update(30, camera);
    expect(spill.group.visible).toBe(true);
    expect(spill.group.position.toArray()).toEqual(AT);
    spill.throwOut('couch');
    spill.throwOut('meeseeks');
    spill.update(31, camera);
    const objects = [things()[SPILL.thing.most], berth()];
    const before = objects.map((o) => [o.getWorldPosition(new THREE.Vector3()), o.getWorldQuaternion(new THREE.Quaternion())]);
    camera.rotation.y += 0.7;
    camera.position.z -= 500;
    spill.update(31, camera);
    objects.forEach((o, i) => {
      expect(o.getWorldPosition(new THREE.Vector3()).distanceTo(before[i][0])).toBeLessThan(1e-6);
      expect(o.getWorldQuaternion(new THREE.Quaternion()).angleTo(before[i][1])).toBeLessThan(1e-6);
    });
  });

  it('throws the trickle’s things out in front of the face, a draw each, never more than its pool', () => {
    for (const [small, most] of [
      [false, SPILL.thing.most],
      [true, SPILL.thing.mostSmall],
    ]) {
      const { spill, from, things } = setup({ small });
      expect(things()).toHaveLength(most + 3); // (and three for what is asked for)
      let seen = 0;
      const kinds = new Set();
      for (let t = 0; t < 90; t += 0.5) {
        spill.update(t, from(600));
        const out = things().filter((m) => m.visible);
        expect(out.length).toBeLessThanOrEqual(most);
        for (const m of out) {
          expect(m.position.dot(new THREE.Vector3(0.6, 0, 0.8))).toBeGreaterThan(0);
          // within reach of the face, or (NEAR's share) flung along the line to the eye, passing it a few ship lengths off
          const along = m.position.dot(new THREE.Vector3(0.6, 0, 0.8));
          const off = Math.sqrt(Math.max(0, m.position.lengthSq() - along * along));
          if (m.position.length() >= R * 9) {
            expect(off).toBeLessThan(0.2 * R + NEAR.miss[1] + 1e-6);
            expect(along).toBeLessThan(600 * 1.1);
          }
          // (its true size, a metre the map's, and the pop as it comes out: never the portal's size)
          expect(m.scale.x).toBeLessThan(Math.max(...Object.values(METRES)) * METRE * 1.35);
          kinds.add(m.geometry.uuid);
        }
        seen = Math.max(seen, out.length);
      }
      expect(seen).toBeGreaterThanOrEqual(most - 1);
      expect(kinds.size).toBeGreaterThan(2);
      expect(kinds.size).toBeLessThanOrEqual(THINGS.length); // (a geometry a kind, shared)
    }
  });

  it('brings a thing out green with the portal’s goo, and clean soon after', () => {
    const { spill, from, things } = setup();
    spill.update(0, from(600));
    spill.throwOut('couch');
    spill.update(0.4, from(600));
    const couch = things()[SPILL.thing.most];
    expect(couch.visible).toBe(true);
    for (const m of couch.material) expect(m.color.g).toBeGreaterThan(1.2);
    spill.update(5, from(600));
    // a thing that is there: a physical surface a kind of stuff, lit by the scene and the portal, at a couch's length
    expect(couch.material).toHaveLength(STUFF.length);
    for (const m of couch.material) {
      expect(m.color.g).toBeCloseTo(1);
      expect(m.vertexColors).toBe(true);
      expect(m).toBeInstanceOf(THREE.MeshStandardMaterial);
      expect(m.toneMapped).toBe(true);
      expect(m.emissive.getHex()).toBe(0);
    }
    // its parts in groups by their stuff: the couch's cover is fabric, its feet wood
    const used = new Set(couch.geometry.groups.map((g) => STUFF[g.materialIndex]));
    expect(used.has('fabric')).toBe(true);
    expect(used.has('wood')).toBe(true);
    expect(couch.scale.x / (METRES.couch * METRE)).toBeCloseTo(1, 3);
    spill.update(SPILL.thing.life + 0.5, from(600));
    expect(couch.visible).toBe(false);
  });

  it('throws a rush of asked-for things one over another, the oldest making way for a fourth', () => {
    const { spill, from, things } = setup();
    const extras = () => things().slice(SPILL.thing.most);
    spill.update(0, from(600));
    ['box', 'mailbox', 'flask'].forEach((kind, i) => {
      spill.throwOut(kind);
      spill.update(0.5 + i * 0.5, from(600));
    });
    expect(extras().filter((m) => m.visible)).toHaveLength(3);
    const first = extras()[0].geometry;
    spill.throwOut('pickle');
    spill.update(2.5, from(600));
    expect(extras().filter((m) => m.visible)).toHaveLength(3);
    expect(extras()[0].geometry).not.toBe(first);
  });

  it('sends the ship it is asked for at once, over the trickle’s own, and lets the trickle back after', () => {
    const { spill, made, from, berth } = setup();
    // a moment when the trickle has a ship out
    let t = 0;
    while (!shipAt(t) || shipAt(t).age < 0.2) t += 0.25;
    spill.update(t, from(600));
    expect(berth().visible).toBe(true);
    expect(made.map((m) => m.kind)).toEqual([shipAt(t).kind]);
    const other = SHIPS.find((k) => k !== shipAt(t).kind);
    expect(spill.throwOut(other)).toBe(true);
    spill.update(t + 1, from(600));
    expect(made.at(-1).kind).toBe(other);
    expect(berth().children).toEqual([made.at(-1).group]);
    expect(made.at(-1).ticks).toBe(1);
    // at its own size (the fleet's fit for it), nose the way it goes
    spill.update(t + SPILL.ship.life * 0.5, from(600));
    expect(berth().scale.x).toBeGreaterThan(R * SPILL.ship.size[0] * 2 - 1e-6);
    const nose = new THREE.Vector3(0, 0, 1).applyQuaternion(berth().quaternion);
    expect(nose.dot(berth().position.clone().normalize())).toBeCloseTo(1, 4);
    // gone at its end, and the trickle's next is one that set out after
    spill.update(t + SPILL.ship.life + 0.1, from(600));
    expect(berth().visible).toBe(false);
    let later = t + SPILL.ship.life + 0.1;
    while (!berth().visible) spill.update((later += 0.25), from(600));
    expect(shipAt(later).slot * SPILL.ship.every).toBeGreaterThanOrEqual(t + SPILL.ship.life);
  });

  it('says how many came out each frame: once for each, as it comes', () => {
    const { spill, from } = setup();
    let total = 0;
    for (let t = 0; t < 60; t += 0.1) total += spill.update(t, from(600));
    // the trickle's things and ships over a minute, each counted once
    const things = Math.ceil(60 / SPILL.thing.every);
    const ships = Math.ceil(60 / SPILL.ship.every);
    expect(total).toBe(things + ships);
    spill.throwOut('pickle');
    expect(spill.update(60.1, from(600))).toBe(1);
    expect(spill.update(60.2, from(600))).toBe(0);
    // and nothing from across the map
    expect(spill.update(70, from(SPILL.see * 2))).toBe(0);
  });

  it('makes each kind of ship once, and says no to a kind there isn’t', () => {
    const { spill, made, from } = setup();
    spill.update(0, from(600));
    expect(spill.throwOut('teapot')).toBe(false);
    for (const t of [1, 40, 80]) {
      spill.throwOut('meeseeks');
      spill.update(t, from(600));
    }
    expect(made.filter((m) => m.kind === 'meeseeks')).toHaveLength(1);
  });

  it('lights each thing from the portal it came out of: its near side, less the further it has gone', () => {
    // (a disc of light the portal's size: all of it at the face, a half one radius out, a fifth at two)
    expect(glowAt(0)).toBe(GLOW.gain);
    expect(glowAt(1)).toBeCloseTo(GLOW.gain / 2, 6);
    expect(glowAt(2)).toBeCloseTo(GLOW.gain / 5, 6);
    expect(GLOW.colour[1]).toBeGreaterThan(5 * Math.max(GLOW.colour[0], GLOW.colour[2])); // (the gas's green)
    const { spill, from, things } = setup();
    spill.throwOut('couch');
    spill.update(30, from(600));
    spill.update(32, from(600));
    const out = things().filter((m) => m.visible);
    expect(out.length).toBeGreaterThan(0);
    for (const m of out) {
      const u = m.userData.portal.value;
      for (const mat of m.material) expect(mat.userData.portal).toBe(m.userData.portal); // (one way to the portal, every stuff of the thing)
      // the way back to the portal (the group's origin), in the thing's own frame
      const back = new THREE.Vector3(u.x, u.y, u.z).applyQuaternion(m.quaternion);
      expect(back.length()).toBeCloseTo(1, 5);
      expect(back.dot(m.position.clone().normalize())).toBeCloseTo(-1, 5);
      expect(u.w).toBeCloseTo(glowAt(m.position.length() / R), 6);
      const mat = m.material[0];
      expect(mat.onBeforeCompile).toBeTypeOf('function');
      expect(mat.customProgramCacheKey?.()).toBe('portal-spill-lit');
      // its shader takes the portal's green as light on the faces turned that way, reflected by the thing's
      // colour, and each part's own surface (roughness, metal, its glow from inside) from the geometry
      const shader = {
        uniforms: {},
        vertexShader: '#include <common>\n#include <begin_vertex>',
        fragmentShader: '#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>\n#include <emissivemap_fragment>',
      };
      mat.onBeforeCompile(shader);
      expect(shader.uniforms.uPortal).toBe(m.userData.portal);
      expect(shader.uniforms.uGrime.value).toBeInstanceOf(THREE.DataTexture); // (the wear, over every stuff)
      expect(shader.vertexShader).toContain('vPortal = max(dot(normal, uPortal.xyz), 0.0) * uPortal.w;');
      expect(shader.vertexShader).toContain('vSurface = surface;');
      expect(shader.fragmentShader).toContain('totalEmissiveRadiance += diffuseColor.rgb * (vSurface.z + vec3(0.13, 1.00, 0.09) * vPortal);');
      expect(shader.fragmentShader).toContain('float roughnessFactor = vSurface.x *');
      expect(shader.fragmentShader).toContain('texture2D( roughnessMap, vRoughnessMapUv ).g');
      expect(shader.fragmentShader).toContain('float metalnessFactor = vSurface.y;');
    }
  });

  it('lets go of what it made, the ships too', () => {
    const { parent, spill, gone, from, things } = setup();
    spill.throwOut('zigerion');
    spill.update(1, from(600));
    spill.update(8, from(600));
    const geo = things().find((m) => m.visible).geometry;
    let freed = 0;
    geo.addEventListener('dispose', () => freed++);
    for (const m of things()) for (const mat of m.material) mat.addEventListener('dispose', () => freed++);
    spill.dispose();
    expect(freed).toBe(1 + things().length * STUFF.length);
    expect(gone).toContain('zigerion');
    expect(parent.children).toHaveLength(0);
  });
});

describe('the stuff’s maps', () => {
  it('asks for each kind’s set at the level’s size once a thing is thrown, and lays it on', async () => {
    const { spill, from, things, asked } = setup({ level: 'low' });
    spill.update(0, from(SPILL.see * 1.2));
    expect(asked).toHaveLength(0); // (nothing asked for from across the map)
    spill.throwOut('couch');
    spill.update(0.4, from(600));
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.every((u) => /^\/textures\/space\/hull\/[a-z]+-(color|normal|arm)-1k\.ktx2$/.test(u))).toBe(true);
    for (const set of ['fabric', 'wood', 'composite', 'dark', 'worn']) expect(asked.some((u) => u.includes(`/${set}-`))).toBe(true);
    await new Promise((go) => setTimeout(go, 0));
    const couch = things()[SPILL.thing.most];
    const fabric = couch.material[STUFF.indexOf('fabric')];
    expect(fabric.map).toBeTruthy();
    expect(fabric.normalMap).toBeTruthy();
    expect(fabric.roughnessMap).toBe(fabric.metalnessMap);
    expect(fabric.aoMap).toBe(fabric.roughnessMap);
  });
});

describe('the things as things there', () => {
  it('casts and takes shadows, transmits through its clear glass, and lights what is round it from its lit parts', () => {
    const { spill, from, things } = setup();
    spill.update(0, from(600));
    spill.throwOut('telly');
    spill.update(2, from(600));
    const telly = things()[SPILL.thing.most];
    expect(telly.visible).toBe(true);
    expect(telly.castShadow).toBe(true);
    expect(telly.receiveShadow).toBe(true);
    const glass = telly.material[STUFF.indexOf('glass')];
    expect(glass).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(glass.transmission).toBe(1);
    expect(glass.ior).toBe(GLASS.ior);
    const lamp = telly.userData.lamp;
    expect(lamp.visible).toBe(true);
    expect(lamp.color.g).toBeCloseTo(1, 5); // (the screen's green, at its brightest)
    const len = METRES.telly * METRE;
    expect(lamp.distance).toBeCloseTo(len * LAMP.reach, 9);
    expect(lamp.intensity).toBeGreaterThan(0);
    expect(telly.material[STUFF.indexOf('lit')].emissive.g).toBeCloseTo(1, 5);
    // a thing with nothing lit in it gives no light, while its lamp stays visible to avoid NUM_POINT_LIGHTS churn
    spill.throwOut('couch');
    spill.update(3, from(600));
    const couch = things().find((m) => m.visible && m.userData.lamp && m !== telly && m.geometry.groups.every((g) => STUFF[g.materialIndex] !== 'lit'));
    expect(couch.userData.lamp.visible).toBe(true);
    expect(couch.userData.lamp.intensity).toBe(0);
    // moving far off zeroes active lamps too without toggling visibility
    spill.update(4, from(SPILL.see * 2));
    expect(lamp.visible).toBe(true);
    expect(lamp.intensity).toBe(0);
  });
});
