import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// (the bolt's look and its sound are the browser's: stand-ins here, the bolts made and heard counted)
const heard = [];
vi.mock('./glow', () => ({ createBolt: () => ({ group: new THREE.Group(), set: vi.fn(), dispose: vi.fn() }) }));
vi.mock('./artsLook', () => ({ createArtsLook: () => ({ trail: () => true, ward: () => {} }) }));
vi.mock('./spellSounds', () => ({ createSpellSounds: () => ({ cast: (s) => heard.push(s?.id ?? null), hit: () => {}, dispose: () => {} }) }));

const { createDuelists } = await import('./duelists');

describe('a duel of two others, seen standing by', () => {
  it('flies each bolt seen from its caster toward whom it is cast at, heard once, and lets it go once it has landed', () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const spots = { c: [0, 0, 0], d: [0, 0, 6] };
    const others = { where: (id) => spots[id] ?? null };
    const duel = createDuelists({ scene, camera, others: () => others, cards: () => ({ spawn: () => {} }) });
    const seen = [{ key: 'c:1:1', from: 'c', to: 'd', spell: 'stupefy', at: performance.now() }];
    duel.link(() => ({ view: { duel: null, seen } }));
    duel.step(1 / 60);
    expect(duel.state().watched).toBe(1);
    expect(heard).toEqual(['stupefy']);
    duel.step(1 / 60);
    expect(heard).toHaveLength(1);
    // (between the two of them, on its way to the one it's cast at)
    const bolt = scene.getObjectByName('hogwarts-duelists').children[0];
    expect(bolt.position.z).toBeGreaterThanOrEqual(0);
    expect(bolt.position.z).toBeLessThanOrEqual(6);
    // (long landed: gone; one whose people aren't drawn here is never shown)
    seen[0].at = performance.now() - 60000;
    duel.step(1 / 60);
    expect(duel.state().watched).toBe(0);
    seen.push({ key: 'x:1:1', from: 'x', to: 'd', spell: 'stupefy', at: performance.now() });
    duel.step(1 / 60);
    expect(duel.state().watched).toBe(0);
    duel.dispose();
  });
});
