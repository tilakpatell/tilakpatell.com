import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DRESS, PARTS, PLAIN_FIT, createDress, dressOf } from './dress';
import { HEIGHTS, STAND_IN } from './figures';
import { ROSTER } from '../rules/people';

describe('the staff’s dress', () => {
  it('dresses every one of the staff who has no figure of their own, over a body that stands in', () => {
    for (const r of ROSTER.filter((x) => x.kind === 'staff' && ['lupin', 'sinistra', 'trelawney', 'binns', 'babbling', 'vector', 'burbage', 'pomfrey'].includes(x.id))) {
      expect(dressOf(r.cast), r.id).toBeTruthy();
      expect(STAND_IN[r.cast], r.id).toBeTruthy();
      expect(HEIGHTS[r.cast], r.id).toBeGreaterThan(1.4);
    }
    expect(dressOf('harry')).toBeNull();
  });

  it('names only parts it can build, and gives each a different shape at a distance', () => {
    const shapes = new Set();
    for (const [name, d] of Object.entries(DRESS)) {
      for (const h of d.head) expect(PARTS.head, `${name} ${h}`).toContain(h);
      if (d.hand) expect(PARTS.hand, name).toContain(d.hand);
      // (what reads at ten metres: the headwear, the thing carried, the mantle’s width, the height)
      shapes.add(JSON.stringify([d.head.filter((h) => h.startsWith('hat') || h.startsWith('hair') || h === 'veil'), d.hand, Math.round(d.mantle.wide * 10), Math.round(d.mantle.drop * 4), Math.round(HEIGHTS[name] * 10), Boolean(d.stoop)]));
      expect(d.cloth).toMatch(/^#[0-9a-f]{6}$/);
      expect(d.robe.flare).toBeGreaterThan(0.9);
    }
    expect(shapes.size).toBe(Object.keys(DRESS).length);
  });

  it('stands the robe off the body all the way down, and flares it at the hem', () => {
    const fit = PLAIN_FIT(1.7);
    const d = createDress('babbling', { fit });
    const skirt = d.group.children[0].children[0].geometry;
    skirt.computeBoundingBox();
    const bb = skirt.boundingBox;
    expect(bb.max.x).toBeGreaterThan(fit.body[4] * 1.2);
    expect(bb.max.y).toBeLessThan(fit.shoulder);
    expect(bb.min.y).toBeLessThan(0.1);
    d.dispose();
  });

  it('builds without a page (plain cloth), stands its parts on the bones, and puts the skirt away sitting down', () => {
    const d = createDress('sinistra', { fit: PLAIN_FIT(1.8), tier: 'high' });
    const group = new THREE.Group();
    const head = new THREE.Object3D();
    head.position.set(0.02, 1.62, 0.01);
    const hand = new THREE.Object3D();
    hand.position.set(0.25, 0.85, 0.05);
    group.add(head, hand, d.group);
    const fig = { group, bone: (n) => ({ Head: head, RightHand: hand })[n] ?? null };
    d.place(fig, null, 1.2, 0.5);
    const [body, h, k] = d.group.children;
    expect(h.position.y).toBeCloseTo(1.62, 2);
    expect(k.position.x).toBeCloseTo(0.25, 2);
    expect(body.children[0].visible).toBe(true);
    d.place(fig, 'sit.idle', 0, 1);
    expect(body.children[0].visible).toBe(false);
    d.dispose();
    expect(createDress('harry')).toBeNull();
  });
});
