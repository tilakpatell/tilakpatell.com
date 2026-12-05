import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CAPITAL_LIGHT, createCapitalLight } from './capitalLight';
import { LENGTH } from './capitalRules';
import { createFleet } from './glbFleet';
import { SHIP_PROFILE } from '../../lib/three/gltf';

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
    for (const kind of ['xwing', 'corvette', 'tie']) {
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
    expect(shader.uniforms.uRimColour.value.toArray()).toEqual([0.2, 0.3, 0.9]);
    expect(shader.uniforms.uRimDir.value.toArray()).toEqual([0, 1, 0]);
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
