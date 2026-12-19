import { describe, expect, it, vi } from 'vitest';
import { duelLoader, sparOffered } from './spar';
import { training } from './training';
import * as T from 'three';

describe('the duel only with ?spar', () => {
  it('reads the word from the address, with or without a value', () => {
    expect(sparOffered('?ship=destroyer&view=training&spar')).toBe(true);
    expect(sparOffered('?ship=destroyer&spar=1')).toBe(true);
    expect(sparOffered('?ship=destroyer&view=training')).toBe(false);
    expect(sparOffered('')).toBe(false);
    expect(sparOffered()).toBe(false);
  });

  it('lends the room no duel without it, so nothing offers it and its code never loads', () => {
    const load = vi.fn(() => new Promise(() => {}));
    const wear = new T.DataTexture(new Uint8Array(4), 1, 1);
    for (const [search, offered] of [['?ship=destroyer&view=training', false], ['?ship=destroyer&view=training&spar', true]]) {
      const room = training(() => wear, { loadDuel: duelLoader(search, load) });
      // stand at the console (on the ring's axis, 1.3 m outside the emitter), where the prompt would be
      room.camera.position.set(0, room.camera.position.y, -(room.emitter.radius + 1.3));
      expect(room.nearby() === 'spar', search).toBe(offered);
      room.dispose();
    }
    expect(load).not.toHaveBeenCalled();
  });
});
