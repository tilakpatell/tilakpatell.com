import { describe, expect, it } from 'vitest';
import { MOVES } from '../../../lib/combat/sevenForms';
import { CLIPS, IDLE_CLIP, poseOf } from './duelPose';
import { readFileSync } from 'node:fs';
import { parseStrokes } from '../../../lib/three/strokes';

describe('a fighter drawn', () => {
  it('plays a strike’s own clip at the fight’s clip time, so the blade is where the edge is', () => {
    expect(poseOf({ state: 'attack', act: { id: 'TH', t: 0.6 } }, 9)).toEqual({ clip: MOVES.TH.clip, t: 0.6, loop: false });
  });
  it('holds the guard, reacts to a hit or a shove, dodges and falls, each from when it began', () => {
    expect(poseOf({ state: 'block' }, 2)).toEqual({ clip: 'Sword_Parry', t: 0.32, loop: false });
    expect(poseOf({ state: 'hit' }, 0.2)).toEqual({ clip: 'Hit_Reaction_1', t: 0.2, loop: false });
    expect(poseOf({ state: 'stagger' }, 0.1).clip).toBe('Face_Punch_Reaction_1');
    expect(poseOf({ state: 'idle', dodgeT: 0.3 }, 0.1).clip).toBe('Stand_Dodge');
    // (a dodge back is the hop back, played over the rules' dodge so it lands as the dodge ends)
    expect(poseOf({ state: 'idle', dodgeT: 0.3 }, 0.45, {}, { dodge: 'back' })).toMatchObject({ clip: 'Back_Jump', t: expect.closeTo(0.93, 2) });
    expect(poseOf({ state: 'idle', dead: true }, 1).clip).toBe('dying_backwards');
  });
  it('walks the way they move against the way they face, and stands at guard when still', () => {
    expect(poseOf({ state: 'idle' }, 1, { along: 1.2 }).clip).toBe('Walk_Fight_Forward');
    expect(poseOf({ state: 'idle' }, 1, { along: -1.2 }).clip).toBe('Walk_Fight_Back');
    expect(poseOf({ state: 'idle' }, 1, { across: 1 }).clip).toBe('Cautious_Crouch_Walk_Right');
    expect(poseOf({ state: 'idle' }, 1, { across: -1 }).clip).toBe('Cautious_Crouch_Walk_Left');
    expect(poseOf({ state: 'idle' }, 1, { along: 0.05 })).toEqual({ clip: IDLE_CLIP, t: 1, loop: true });
  });
  it('asks only for clips the game’s strokes hold', () => {
    const b = readFileSync('public/models/duel/strokes-duelist.bin');
    const s = parseStrokes(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    for (const c of CLIPS) expect(s.clips[c], c).toBeTruthy();
  });
});
