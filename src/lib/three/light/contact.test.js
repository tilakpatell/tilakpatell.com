import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { CONTACT_SIZE, contactFor, createContactShadows } from './contact';

describe('contactFor', () => {
  it('on every level: the target’s size, how many figures and how far, by the level', () => {
    expect(CONTACT_SIZE).toBe(2);
    expect(contactFor('ultra')).toEqual({ on: true, target: 256, count: 16, range: 30 });
    expect(contactFor('high')).toEqual({ on: true, target: 128, count: 8, range: 20 });
    // (every level has it, each amount no more than the level above's and never nothing)
    expect(contactFor('mid')).toEqual({ on: true, target: 64, count: 4, range: 12 });
    expect(contactFor('low')).toEqual({ on: true, target: 64, count: 2, range: 8 });
    const rows = ['low', 'mid', 'high', 'ultra'].map((t) => contactFor(t));
    for (const k of ['target', 'count', 'range']) {
      expect(rows[0][k]).toBeGreaterThan(0);
      expect(rows.map((r) => r[k])).toEqual([...rows.map((r) => r[k])].sort((a, b) => a - b));
    }
    expect(contactFor('nothing').on).toBe(false);
  });
});

describe('createContactShadows', () => {
  const figure = (x, z) => {
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.2), new THREE.MeshStandardNodeMaterial());
    m.position.set(x, 0.9, z);
    return m;
  };
  it('a 2 m plane under each tracked figure near the camera, at its feet; the far ones hidden', async () => {
    const scene = new THREE.Scene();
    const near = figure(1, -2);
    const far = figure(0, -60);
    scene.add(near, far);
    const contact = await createContactShadows(scene, { isWebGPURenderer: true }, { tier: 'high' });
    contact.track(near);
    contact.track(far);
    expect(contact.planes).toHaveLength(2);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 1.6, 0);
    contact.update(camera);
    const [a, b] = contact.planes;
    expect(a.visible).toBe(true);
    expect(a.position.x).toBeCloseTo(1);
    expect(a.position.z).toBeCloseTo(-2);
    expect(a.position.y).toBeCloseTo(0, 1);
    expect(a.geometry.parameters.width).toBe(CONTACT_SIZE);
    expect(b.visible).toBe(false);
    contact.untrack(near);
    expect(contact.planes).toHaveLength(1);
    contact.dispose();
    expect(scene.children.filter((o) => o.name === 'contact-shadow')).toHaveLength(0);
  });
  it('a pass that throws still gives the scene and the renderer back', async () => {
    const scene = new THREE.Scene();
    const env = new THREE.Texture();
    scene.environment = env;
    const f = figure(0, -2);
    scene.add(f);
    const target = { name: 'main' };
    let current = target;
    const renderer = {
      getRenderTarget: () => current,
      setRenderTarget: (t) => (current = t),
      getClearColor: (c) => c.set(0x123456),
      getClearAlpha: () => 1,
      setClearColor() {},
      clear() {},
      render() {
        throw new Error('lost');
      },
    };
    const contact = await createContactShadows(scene, renderer, { tier: 'ultra' });
    contact.track(f);
    const camera = new THREE.PerspectiveCamera();
    expect(() => contact.update(camera)).toThrow('lost');
    expect(scene.overrideMaterial).toBe(null);
    expect(scene.environment).toBe(env);
    expect(current).toBe(target);
    contact.dispose();
  });
  it('mid and low have their squares too; the visitor’s Off and an unknown level have none', async () => {
    for (const tier of ['mid', 'low']) {
      const contact = await createContactShadows(new THREE.Scene(), {}, { tier });
      contact.track(figure(0, 0));
      expect(contact.planes).toHaveLength(1);
      contact.dispose();
    }
    for (const opts of [{ tier: 'low', video: { contactShadows: 'off' } }, { tier: 'nothing' }]) {
      const contact = await createContactShadows(new THREE.Scene(), {}, opts);
      contact.track(figure(0, 0));
      expect(contact.planes).toHaveLength(0);
    }
  });
});

describe('contactFor with the video settings (lane V1)', () => {
  it('off turns them off on any tier; on is the tier’s own set', () => {
    expect(contactFor('ultra', { contactShadows: 'off' }).on).toBe(false);
    // (on is the level's own set, never high's on a lower level)
    expect(contactFor('mid', { contactShadows: 'on' })).toEqual(contactFor('mid'));
    expect(contactFor('low', { contactShadows: 'on' })).toEqual({ on: true, target: 64, count: 2, range: 8 });
    expect(contactFor('low', { contactShadows: 'off' }).on).toBe(false);
    expect(contactFor('ultra', { contactShadows: 'on' })).toEqual(contactFor('ultra'));
    expect(contactFor('ultra', {})).toEqual(contactFor('ultra'));
  });
});
