import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CAPITAL_LIGHT, createCapitalLight } from './capitalLight';
import { LENGTH } from './capitalRules';
import { GLB, createFleet } from './glbFleet';
import { buildTraffic } from './trafficModels';
import { SHIP_PROFILE } from '../../lib/three/gltf';

// a canvas that takes any drawing and keeps none of it (a built ship paints
// its plating on one; nothing here looks at the paint: trafficKit.test.js's)
const anything = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : anything()), apply: () => anything(), set: () => true });
const had = globalThis.document;
beforeAll(() => {
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => anything() }) };
});
afterAll(() => {
  globalThis.document = had;
});

// what three hands a MeshStandardMaterial's onBeforeCompile
const compiled = (m) => {
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  m.onBeforeCompile(shader);
  return shader;
};
const hull = () => {
  const holder = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ name: 'plating' });
  holder.add(new THREE.Mesh(new THREE.BoxGeometry(), m));
  return { holder, m, mesh: holder.children[0] };
};

describe('a capital ship’s hull, lit to read in the dark', () => {
  it('takes more of the fill than your ship does, and a stronger rim', () => {
    expect(CAPITAL_LIGHT.fill / CAPITAL_LIGHT.key).toBeGreaterThan(1);
    expect(CAPITAL_LIGHT.fill).toBeGreaterThan(SHIP_PROFILE.light.fill);
    expect(CAPITAL_LIGHT.rim).toBeGreaterThan(SHIP_PROFILE.light.rim);
  });

  it('teaches a capital ship’s model, on copies of its materials, and nothing else', () => {
    const light = createCapitalLight();
    for (const kind of Object.keys(LENGTH)) {
      const { holder, m, mesh } = hull();
      light.dress(kind, holder);
      expect(mesh.material, kind).not.toBe(m); // (a copy: the page's parse shares the model's own)
      const shader = compiled(mesh.material);
      expect(shader.uniforms.uRimStrength.value).toBe(CAPITAL_LIGHT.rim);
      expect(shader.uniforms.uFillScale.value).toBeCloseTo(CAPITAL_LIGHT.fill / CAPITAL_LIGHT.key, 12);
      expect(shader.uniforms.paintOn.value).toBe(0); // (no paint: its texture as it is)
      expect(shader.fragmentShader).toContain('uRimColour * uRimStrength * edge');
    }
    // (not the fighters, nor a freighter: a corvette is a capital ship now, the blockade runner that jumps in on a Star Destroyer)
    expect(Object.keys(LENGTH)).toContain('corvette');
    for (const kind of ['xwing', 'freighter', 'tie']) {
      const { holder, m, mesh } = hull();
      light.dress(kind, holder);
      expect(mesh.material, kind).toBe(m);
    }
    light.dispose();
  });

  it('its rim is the scene’s light, each frame, as your ship’s is', () => {
    const light = createCapitalLight();
    const { holder, mesh } = hull();
    light.dress('destroyer', holder);
    const shader = compiled(mesh.material);
    light.rim({ colour: [0.2, 0.3, 0.9], dir: [0, 1, 0] });
    // (greyed by CAPITAL_LIGHT.grey toward its own brightness: the map's blue fill no longer lays its blue on the hull)
    const l = 0.2126 * 0.2 + 0.7152 * 0.3 + 0.0722 * 0.9;
    const g = CAPITAL_LIGHT.grey;
    const want = [0.2, 0.3, 0.9].map((c) => c + (l - c) * g);
    shader.uniforms.uRimColour.value.toArray().forEach((c, i) => expect(c).toBeCloseTo(want[i], 9));
    expect(shader.uniforms.uRimDir.value.toArray()).toEqual([0, 1, 0]);
    light.dispose();
  });

  it('takes the fill’s strength but little of its colour, where a hero ship takes it all', () => {
    expect(CAPITAL_LIGHT.grey).toBeGreaterThan(0.5);
    expect(CAPITAL_LIGHT.grey).toBeLessThanOrEqual(1);
    expect(SHIP_PROFILE.light.grey ?? 0).toBe(0);
    const light = createCapitalLight();
    const { holder, mesh } = hull();
    light.dress('destroyer', holder);
    const shader = compiled(mesh.material);
    expect(shader.uniforms.uFillGrey.value).toBe(CAPITAL_LIGHT.grey);
    // (a blue fill comes out near grey: its blue over its red, from 4.5 to under 1.5)
    light.rim({ colour: [0.2, 0.3, 0.9], dir: [0, 1, 0] });
    const [r, , b] = shader.uniforms.uRimColour.value.toArray();
    expect(b / r).toBeLessThan(1.5);
    light.dispose();
  });

  it('teaches a capital ship’s built stand-in as it’s built, in place, and no other built ship', async () => {
    const light = createCapitalLight();
    const materials = (model) => {
      const out = new Set();
      model.group.traverse((o) => o.isMesh && out.add(o.material));
      return [...out];
    };
    const sd = buildTraffic('destroyer');
    const own = materials(sd);
    expect(light.standIn('destroyer', sd)).toBe(sd);
    expect(materials(sd)).toEqual(own); // (its own, from its kit: taught in place, nothing copied)
    const lit = own.filter((m) => m.isMeshStandardMaterial);
    expect(lit.length).toBeGreaterThan(0);
    for (const m of lit) {
      expect(m.userData.painted).toBe(true);
      const shader = compiled(m);
      expect(shader.uniforms.uFillScale.value).toBeCloseTo(CAPITAL_LIGHT.fill / CAPITAL_LIGHT.key, 12);
      expect(shader.fragmentShader).toContain('uRimColour * uRimStrength * edge');
    }
    for (const m of own.filter((x) => !x.isMeshStandardMaterial)) expect(m.userData.painted, m.type).toBeUndefined(); // (its glows as they were)
    // a capital ship that's only ever built, and a fighter: as they're built
    for (const kind of ['fedcruiser', 'madrigal', 'xwing', 'tie']) {
      expect(GLB[kind]?.built && kind in LENGTH, kind).toBeFalsy();
      const m = buildTraffic(kind);
      light.standIn(kind, m);
      for (const x of materials(m)) expect(x.userData.painted, kind).toBeUndefined();
    }
    // while the Star Destroyer's file is coming the fleet draws nothing for it (glbFleet.js)
    const coming = createFleet({ build: (kind) => light.standIn(kind, buildTraffic(kind)), load: () => new Promise(() => {}) });
    coming.want(['destroyer']);
    expect(materials(coming.make('destroyer'))).toEqual([]);
    coming.dispose();
    // and flies the built one, taught so, only when the file never comes
    const fleet = createFleet({ build: (kind) => light.standIn(kind, buildTraffic(kind)), load: async () => null });
    fleet.want(['destroyer']);
    await new Promise((r) => setTimeout(r, 0));
    expect(materials(fleet.make('destroyer')).some((m) => m.userData.painted)).toBe(true);
    fleet.dispose();
    light.dispose();
  });

  it('is taught to the model as it comes, before its shaders are made, so every copy shares it', async () => {
    const light = createCapitalLight();
    const order = [];
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.3, 4), new THREE.MeshStandardMaterial()));
    const fleet = createFleet({
      glb: { destroyer: { url: '/sd.glb', nose: 0, built: true } },
      load: async () => ({ scene, animations: [] }),
      dress: (kind, holder) => {
        order.push('dress');
        light.dress(kind, holder);
      },
      prepare: async (holder) => {
        let taught = false;
        holder.traverse((o) => (taught ||= Boolean(o.material?.userData?.painted)));
        order.push(taught ? 'prepare taught' : 'prepare bare');
      },
    });
    fleet.want(['destroyer']);
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    expect(order).toEqual(['dress', 'prepare taught']);
    const mats = (made) => {
      const out = [];
      made.group.traverse((o) => o.isMesh && out.push(o.material));
      return out;
    };
    const [a, b] = [fleet.make('destroyer'), fleet.make('destroyer')];
    expect(mats(a)[0]).toBe(mats(b)[0]);
    expect(mats(a)[0].userData.painted).toBe(true);
    fleet.dispose();
    light.dispose();
  });
});
