import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ALBEDO_FLOOR, finishRoom, kindOf, plainOf } from './finish';

const std = (color, metalness, roughness, o = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...o });

describe('a walked room’s finish', () => {
  it('sorts each plain finish to one of the decks’ surfaces', () => {
    expect(kindOf(std(0x221f1e, 0.09, 0.76))).toBe('rubber');
    expect(kindOf(std(0x1c1c21, 0.22, 0.41))).toBe('dark');
    expect(kindOf(std(0x8d8984, 0.72, 0.4))).toBe('bare');
    expect(kindOf(std(0xbcbcaa, 0.22, 0.4))).toBe('painted');
  });

  it('dresses plain materials only, each once', () => {
    const plain = std(0x8d8984, 0.72, 0.4);
    const scanned = std(0xffffff, 0.3, 0.9, { map: new THREE.Texture() });
    const lamp = std(0, 0, 1, { emissive: 0xffe5c8, emissiveIntensity: 6 });
    const glass = std(0xffffff, 0, 0.1, { transparent: true, opacity: 0.2 });
    const kept = std(0x808080, 0.5, 0.5);
    expect([plain, scanned, lamp, glass].map((m) => plainOf(m))).toEqual([true, false, false, false]);
    expect(plainOf(kept, new Set([kept]))).toBe(false);

    const root = new THREE.Group();
    const box = new THREE.BoxGeometry();
    for (const m of [plain, plain, scanned, lamp, kept]) root.add(new THREE.Mesh(box, m));
    expect(finishRoom(root, { scan: new THREE.Texture(), skip: new Set([kept]) })).toBe(1);
    expect(plain.userData.deckSurface).toBe('bare');
    expect(finishRoom(root, { scan: new THREE.Texture() })).toBe(1); // (the kept one now; the plain one not twice)
    expect(finishRoom(root, {})).toBe(0);
  });

  it('dresses only the finishes a build names as its plain ones', () => {
    const named = std(0x8d8984, 0.72, 0.4);
    const patched = std(0x4e4841, 0.38, 0.19); // (a finish with a patch of its own, not named)
    const root = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), named), new THREE.Mesh(new THREE.BoxGeometry(), patched));
    expect(finishRoom(root, { scan: new THREE.Texture(), only: new Set([named]) })).toBe(1);
    expect(patched.userData.deckSurface).toBeUndefined();
  });

  it('lifts a black paint to the floor no real paint is under', () => {
    const black = std(0x1c1c21, 0.22, 0.41);
    const root = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), black));
    finishRoom(root, { scan: new THREE.Texture() });
    const c = black.color;
    expect(0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b).toBeCloseTo(ALBEDO_FLOOR, 5);
  });
});
