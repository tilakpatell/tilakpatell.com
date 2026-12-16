import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { banksLoaded, findBank, makeBank, setBanks } from './bankHook';

describe('the way to a ship’s engines’ bank from either renderer', () => {
  it('loads nothing of the classic shader itself', () => {
    const text = readFileSync(new URL('./bankHook.js', import.meta.url), 'utf8');
    expect(text).not.toMatch(/^import /m);
  });

  it('makes and finds a bank once the bank’s own module is loaded, and the same bank as that module’s', async () => {
    const { bankOf, createEngineBank } = await import('./engineBank');
    expect(banksLoaded()).toBe(true);
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(4, 4, 4), new THREE.MeshStandardMaterial()));
    const bank = makeBank(root, { kind: 'destroyer', nozzles: [{ at: [0, 0, 2], aft: [0, 0, 1], r: 1 }] });
    expect(bank.nozzles).toHaveLength(1);
    expect(findBank(root)).toBe(bank);
    expect(bankOf(root)).toBe(bank);
    expect(makeBank(root, { kind: 'destroyer', nozzles: [] })).toBeNull();
    // with none loaded, a caller is told so and keeps what it drew before
    setBanks(null);
    expect(banksLoaded()).toBe(false);
    expect(makeBank(root, { kind: 'destroyer', nozzles: [{ at: [0, 0, 2], aft: [0, 0, 1], r: 1 }] })).toBeNull();
    expect(findBank(root)).toBeNull();
    setBanks({ make: createEngineBank, find: bankOf });
  });
});
