import { describe, expect, it } from 'vitest';
import { CLIPS } from '../../../lib/three/clipLibrary';
import { CHAT_SWAP, MOVES, chatTurn, idleOf, keepTrack, talkOf } from './homeMoves';

describe('which tracks a body may take', () => {
  it('takes every bone’s turn and the hips’ height, and nothing else', () => {
    expect(keepTrack('Spine.quaternion')).toBe(true);
    expect(keepTrack('LeftArm.quaternion')).toBe(true);
    expect(keepTrack('Hips.position')).toBe(true);
    // (another skeleton’s bone lengths, and any scale, would stretch the body)
    expect(keepTrack('Spine.position')).toBe(false);
    expect(keepTrack('LeftUpLeg.position')).toBe(false);
    expect(keepTrack('Hips.scale')).toBe(false);
    expect(keepTrack('Spine02.scale')).toBe(false);
    expect(keepTrack('')).toBe(false);
  });
});

describe('what a visitor plays', () => {
  it('names a clip of the library for every move', () => {
    for (const [move, name] of Object.entries(MOVES)) expect(CLIPS[name], `${move}: ${name}`).toBeTruthy();
  });
  it('never plays a figure’s own idle from Meshy: the library’s calm idle, or its second', () => {
    expect(MOVES.idle).toBe('idle.calm');
    expect(MOVES.idle2).not.toBe(MOVES.idle);
  });
  it('gives about half a room the second idle, the same one each time for one person', () => {
    const ids = Array.from({ length: 200 }, (_, i) => `who${i}#${i}`);
    const second = ids.filter((id) => idleOf(id) === 'idle2').length;
    expect(second).toBeGreaterThan(70);
    expect(second).toBeLessThan(130);
    for (const id of ids) expect(idleOf(id)).toBe(idleOf(id));
    expect(['idle', 'idle2']).toContain(idleOf(''));
  });
  it('gives a broad body the talk with open hands, which keeps them off its belly', () => {
    expect(talkOf(0.2)).toBe(MOVES.talk);
    expect(talkOf(0.5)).toBe(MOVES.talkWide);
    expect(talkOf(null)).toBe(MOVES.talk);
    expect(CLIPS[MOVES.talkWide]).toBeTruthy();
  });
});

describe('two face to face, taking turns', () => {
  it('has one speak while the other listens, and swaps every CHAT_SWAP seconds', () => {
    expect(chatTurn(0)).toBe(0);
    expect(chatTurn(CHAT_SWAP - 0.01)).toBe(0);
    expect(chatTurn(CHAT_SWAP + 0.01)).toBe(1);
    expect(chatTurn(2 * CHAT_SWAP + 0.01)).toBe(0);
  });
  it('starts each pair at a place of its own in the turn', () => {
    expect(chatTurn(0, 0.5)).toBe(chatTurn(CHAT_SWAP * 0.5));
    expect(chatTurn(-1)).toBe(1);
  });
});
