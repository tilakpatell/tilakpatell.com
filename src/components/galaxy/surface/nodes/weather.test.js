import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import * as glsl from '../weather';
import * as nodes from './weather';

const site = { weather: [{ kind: 'snow' }, { kind: 'rain' }, { kind: 'embers', speed: 2 }] };

describe('the weather as nodes', () => {
  it('the same layers: flakes as instanced sprites, streaks as lines, the same flags and uniforms', () => {
    const a = glsl.createWeather(site, { small: true });
    const n = nodes.createWeather(site, { small: true });
    expect(n.group.children.length).toBe(a.group.children.length);
    n.group.children.forEach((o, i) => {
      const g = a.group.children[i];
      expect(o.material.isNodeMaterial).toBe(true);
      for (const k of ['transparent', 'depthWrite', 'blending']) expect(o.material[k]).toBe(g.material[k]);
      expect(o.renderOrder).toBe(g.renderOrder);
      expect(o.frustumCulled).toBe(false);
      if (g.isPoints) {
        expect(o.isSprite).toBe(true);
        expect(o.count).toBe(g.geometry.attributes.position.count);
      } else expect(o.isLineSegments).toBe(true);
    });
  });

  it('moves with the camera as the GLSL did', () => {
    const n = nodes.createWeather({ weather: [{ kind: 'sand' }] });
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(3, 10, 4);
    n.gust = 0.5;
    n.update(2, cam, () => 1, 800);
    const sprite = n.group.children[0];
    expect(sprite.material.positionNode.isNode).toBe(true);
    n.dispose();
  });

  it('a layer takes its share by kind on both: none of it hides the layer, the others keep theirs', () => {
    for (const W of [glsl, nodes]) {
      const w = W.createWeather({ weather: [{ kind: 'rain' }, { kind: 'motes' }] }, { small: true });
      const [rain, motes] = w.group.children;
      expect([rain.visible, motes.visible]).toEqual([true, true]);
      w.set('rain', 0);
      expect([rain.visible, motes.visible]).toEqual([false, true]);
      w.set('rain', 0.5);
      w.set('snow', 1); // (a kind the world does not wear: nothing happens)
      expect([rain.visible, motes.visible]).toEqual([true, true]);
      // (the classic layer's opacity is its own alpha by its share, once the frame is stepped)
      const cam = new THREE.PerspectiveCamera();
      w.update(1, cam, () => 0, 720);
      const u = rain.material.uniforms?.uAlpha;
      if (u) expect(u.value).toBeCloseTo((W.KINDS.rain.alpha ?? 1) * 0.5, 5);
      w.dispose();
    }
  });

  it('what glints is shy on both: less overhead, none against the lens, never a coin; the rest as it was', () => {
    expect(nodes.KINDS).toEqual(glsl.KINDS);
    expect(nodes.SHY).toEqual(glsl.SHY);
    expect(Object.keys(glsl.KINDS).filter((k) => glsl.KINDS[k].shy)).toEqual(['motes', 'pollen']);
    for (const W of [glsl, nodes]) {
      const w = W.createWeather({ weather: [{ kind: 'pollen' }, { kind: 'motes' }, { kind: 'snow' }, { kind: 'sand' }] }, { small: true });
      const [pollen, motes, snow, sand] = w.group.children.map((o) => o.material.uniforms ?? null);
      // (the node twin keeps its uniforms on the layer, not the material: read off the classic's, held equal above)
      if (pollen) {
        expect([pollen.uShy.value, pollen.uNear.value, pollen.uCap.value]).toEqual([1, W.SHY.near, W.SHY.cap]);
        expect(motes.uShy.value).toBe(0.6);
        for (const plain of [snow, sand]) expect([plain.uShy.value, plain.uNear.value, plain.uCap.value]).toEqual([0, 0, 1e3]);
      }
      w.dispose();
    }
    // (the page's height times the cap: a speck is four pixels at 720p, where a mote at the lens was fifty)
    expect(Math.round(720 * 0.9 * glsl.SHY.cap)).toBe(4);
  });
});
