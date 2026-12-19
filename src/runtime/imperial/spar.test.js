import { describe, expect, it, vi } from 'vitest';
import { duelLoader, sparOffered } from './spar';
import { training } from './training';
import * as T from 'three';

describe('the duel offered unless ?nospar', () => {
  it('offers it on every visit, and reads the word that says not to, with or without a value', () => {
    expect(sparOffered('?ship=destroyer&view=training')).toBe(true);
    expect(sparOffered('')).toBe(true);
    expect(sparOffered()).toBe(true);
    // (the old word asks for nothing more now)
    expect(sparOffered('?ship=destroyer&view=training&spar')).toBe(true);
    expect(sparOffered('?ship=destroyer&view=training&nospar')).toBe(false);
    expect(sparOffered('?ship=destroyer&nospar=1')).toBe(false);
  });

  it('lends the room the duel without the word, so the console offers it, and loads none of its code until E', () => {
    const load = vi.fn(() => new Promise(() => {}));
    const wear = new T.DataTexture(new Uint8Array(4), 1, 1);
    for (const [search, offered] of [['?ship=destroyer&view=training', true], ['?ship=destroyer&view=training&nospar', false]]) {
      const room = training(() => wear, { loadDuel: duelLoader(search, load) });
      // stand at the console (on the ring's axis, 1.3 m outside the emitter), where the prompt would be
      room.camera.position.set(0, room.camera.position.y, -(room.emitter.radius + 1.3));
      expect(room.nearby() === 'spar', search).toBe(offered);
      room.dispose();
    }
    expect(load).not.toHaveBeenCalled();
  });
});
