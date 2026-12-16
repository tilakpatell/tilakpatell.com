import { describe, expect, it } from 'vitest';
import { GUARD, carryStance, fences } from './stance';
import { SWUNG, WEAPONS } from './hand';
import { CARRY } from './carry';
import { STANCE_SET } from '../three/walrusSets/stance';
import { HUMANOID_SET } from '../three/walrusClips';

const RIFLE = /Rifle|Lmg|Pistol/;
// the clips a figure would walk and stand in, for a stance on a set
const clipsOf = (key, own) => (key === 'blade' ? Object.values(GUARD) : key === 'humanoid' ? [].concat(...['idle', 'walk', 'run'].map((n) => own[n])) : [].concat(...['idle', 'walk', 'run'].map((n) => STANCE_SET(key)[`stance.${key}.${n}`])));

describe('the stance a figure takes for what it carries', () => {
  it('stands a saber on a set with no blade of its own in the duel’s guard, never the rifle’s walk', () => {
    expect(carryStance('saber', { fences: false })).toBe('blade');
    for (const n of clipsOf('blade')) expect(n).not.toMatch(RIFLE);
    // (the generic set the trooper stand-in walks on is the rifle's: that is what the guard is for)
    expect([].concat(HUMANOID_SET.walk)[0]).toMatch(/Rifle/);
  });
  it('leaves a fencer’s saber in its own set: its idle is its guard', () => {
    expect(carryStance('saber', { fences: true })).toBe('humanoid');
  });
  it('stands every gun in a gun’s stance, a fencer’s set never kept under one', () => {
    for (const gun of Object.keys(WEAPONS)) {
      const key = carryStance(gun, { fences: true });
      expect(['p', 't', 'l'], gun).toContain(key);
      for (const n of clipsOf(key)) expect(n, gun).not.toMatch(/Sword|Saber|Fight/);
    }
  });
  it('leaves a figure with nothing in its hands, or an arc from its body, as it came', () => {
    for (const k of [null, undefined, 'arc', 'no such weapon']) {
      expect(carryStance(k, { fences: false })).toBe('humanoid');
      expect(carryStance(k, { fences: true })).toBe('humanoid');
    }
  });
  it('gives every crew member a stance that matches what they carry', () => {
    for (const [id, row] of Object.entries(CARRY)) {
      const blade = row.weapon === 'saber';
      for (const f of [false, true]) {
        const key = carryStance(row.weapon, { fences: f });
        if (blade) expect(key, id).toBe(f ? 'humanoid' : 'blade');
        else expect(key, id).not.toBe('blade');
      }
    }
    expect(Object.keys(SWUNG)).toContain('saber');
  });
  it('knows a fencer by a blade’s block in its own set', () => {
    expect(fences((n) => n === 'sword.block')).toBe(true);
    expect(fences((n) => n === 'sword.block.left')).toBe(true);
    expect(fences(() => false)).toBe(false);
    expect(fences(null)).toBe(false);
  });
});
