import { describe, expect, it } from 'vitest';
import { Group } from 'three';
import { imperialHull, imperialEngines, lightImperial } from './imperial';

describe('The Imperial fleet outside Battlefront', () => {
  it('uses one master for every visible hull and its own cut for distant glints', () => {
    for (const kind of ['destroyer', 'tie', 'interceptor', 'tiebomber', 'tieadvanced', 'tiestriker', 'tiedefender']) {
      const master = imperialHull(kind);
      expect(master.url).toMatch(/^\/models\/imperial\//);
      expect(imperialHull(kind, 'high')).toEqual(master);
      expect(imperialHull(kind, 'ultra')).toEqual(master);
      expect(imperialHull(kind, 'far').url).not.toEqual(master.url);
      expect(master.nose).toBe(kind === 'destroyer' ? Math.PI : 0);
    }
    expect(imperialHull('destroyer').url).toContain('8k');
    expect(imperialHull('venator')).toBeNull();
    expect(imperialHull('constructor')).toBeNull();
  });

  it('lights the seven bell mouths and retains the animation on a clone', () => {
    const root = new Group();
    expect(lightImperial('destroyer', root)).toBeNull();
    root.name = 'Imperial_II';
    const light = lightImperial('destroyer', root);
    expect(lightImperial('destroyer', root)).toBe(light);
    expect(imperialEngines('destroyer')).toHaveLength(7);
    expect(root.children).toHaveLength(1);
    expect(light.material.depthWrite).toBe(false);
    expect(light.geometry.boundingBox.min.z).toBeGreaterThan(700);
    expect(light.geometry.boundingBox.max.z).toBeGreaterThan(800);
    const copy = root.clone().children[0];
    expect(copy.onBeforeRender).toBe(light.onBeforeRender);
    expect(copy.userData.imperialExhaust).toBe(true);
    expect(copy.material).toBe(light.material);
    copy.flicker(0);
    const before = copy.material.map.offset.y;
    copy.flicker(0.25);
    expect(copy.material.map.offset.y).not.toBe(before);
  });
});
