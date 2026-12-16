import { describe, expect, it } from 'vitest';
import { BODIES } from '../../cast/bodies';
import { OWN_LOCOMOTION, STANCE_KEYS, STANCE_SET, UNARMED, WOMEN, borrowsOf, holdOf, holdsFor, locomotionFor, stanceClips, stanceFor, weaponClassOf } from './stance';

describe('the stances by weapon', () => {
  it('names each class’s set under stance.<key>.<name>', () => {
    for (const k of STANCE_KEYS) {
      const set = STANCE_SET(k);
      for (const n of ['idle', 'walk', 'run', 'sprint', 'walk.back', 'walk.left', 'walk.right', 'turn.left', 'turn.right', 'crouch.run']) expect(set[`stance.${k}.${n}`], `${k} ${n}`).toBeTruthy();
    }
    expect(STANCE_SET('p')['stance.p.walk']).toContain('C_HM_Pistol_Walk_Fwd');
    expect(STANCE_SET('t')['stance.t.walk']).toContain('C_HM_Rifle_Walk_Fwd_01');
    expect(STANCE_SET('l')['stance.l.walk']).toContain('C_HM_Lmg_Walk_Fwd_01');
  });
  it('tells the stance from the weapon’s class, the humanoid set for anything else', () => {
    expect(stanceFor('pistol')).toBe('p');
    expect(stanceFor('rifle')).toBe('t');
    expect(stanceFor('bowcaster')).toBe('t');
    expect(stanceFor('long')).toBe('t');
    expect(stanceFor('heavy')).toBe('l');
    // (Review Focus 1: a weapon with no stance set, or none at all)
    expect(stanceFor('saber')).toBe('humanoid');
    expect(stanceFor(undefined)).toBe('humanoid');
    expect(stanceFor('meshyblaster')).toBe('humanoid');
  });
  it('gives the site’s guns their classes', () => {
    expect(weaponClassOf('blaster')).toBe('pistol');
    expect(weaponClassOf('e11')).toBe('rifle');
    expect(weaponClassOf('dlt19')).toBe('heavy');
    expect(weaponClassOf('saber')).toBe(null);
  });
  it('lays a stance’s clips over the base names, leaving the rest', () => {
    const clips = new Map([
      ['idle', 'humanoid idle'],
      ['walk', 'humanoid walk'],
      ['die', 'humanoid die'],
      ['stance.p.idle', 'pistol idle'],
      ['stance.p.walk', 'pistol walk'],
      ['stance.t.walk', 'rifle walk'],
    ]);
    expect(stanceClips(clips, 'p')).toEqual({ idle: 'pistol idle', walk: 'pistol walk' });
    expect(stanceClips(clips, 'humanoid')).toEqual({});
  });
});

// (2026-12-15, the owner: "why are the models holding the standard rebel
// soldier animation and rig like darth vader is holding a gun"; the
// humanoid pack's walk and run are the game's rifle cycles)
describe('a figure walks as what it carries', () => {
  const RIFLE = /Rifle|Lmg/;
  const walkers = Object.entries(BODIES).filter(([, r]) => r.rig === 'walrus');

  it('never gives a figure with empty hands or a pistol the rifle walk', () => {
    expect(walkers.length).toBeGreaterThan(20);
    for (const [kind] of walkers) {
      for (const gun of [null, 'pistol']) {
        const key = locomotionFor(kind, gun);
        expect(['t', 'l', 'humanoid'], `${kind} with ${gun ?? 'empty hands'}`).not.toContain(key);
        if (key === 'own') continue;
        for (const [name, spell] of Object.entries(STANCE_SET(key))) expect([].concat(spell).join(' '), `${kind}: ${name}`).not.toMatch(RIFLE);
      }
    }
  });

  it('keeps a hero’s own walk where the game made one, and gives Han, Iden and Luke unarmed theirs', () => {
    for (const kind of OWN_LOCOMOTION) {
      expect(locomotionFor(kind, null), kind).toBe('own');
      // (a gun changes how they hold it, as the game does)
      expect(locomotionFor(kind, 'pistol'), kind).toBe('p');
      if (BODIES[kind]) expect(BODIES[kind].pack, `${kind}'s own pack`).toBe(kind);
    }
    expect(locomotionFor('vader', null)).toBe('own');
    expect(locomotionFor('han', null)).toBe('u-han');
    expect(locomotionFor('han', 'pistol')).toBe('p');
    expect(locomotionFor('iden', null)).toBe('u-iden');
    expect(locomotionFor('leia', null)).toBe('u-f');
    expect(locomotionFor('lando', null)).toBe('u');
    expect(locomotionFor('chewie', 'bowcaster')).toBe('t');
    expect(locomotionFor('stormtrooper', 'rifle')).toBe('t');
    for (const kind of WOMEN) expect(locomotionFor(kind, null), kind).not.toBe('u');
  });

  it('packs every empty-handed stance with its walk and run, as stances the figure can take', () => {
    for (const key of Object.keys(UNARMED)) {
      expect(STANCE_KEYS, key).not.toContain(key); // (not a gun's: no strafes, turns or crouch of their own)
      const set = STANCE_SET(key);
      expect(set[`stance.${key}.walk`], key).toBeTruthy();
      expect(set[`stance.${key}.run`], key).toBeTruthy();
    }
  });
});

describe('the hand check: what a clip’s hands hold', () => {
  it('reads the hold from the game’s name for the clip', () => {
    expect(holdOf('C_HM_Rifle_Walk_Fwd_01')).toBe('rifle');
    expect(holdOf('C_HM_Lmg_Run_Fwd_01')).toBe('rifle');
    expect(holdOf('A_HM_Pistol_Stand_Jump')).toBe('pistol');
    expect(holdOf('Loco_Unarmed_Pac_ReadyRun_Fwd')).toBe('empty');
    expect(holdOf('Iden_Unarmed_Jump')).toBe('empty');
    expect(holdOf('C_Vader_Stand_Walk_Fwd_01')).toBe('saber');
    expect(holdOf('A_Vader_Jump_Fwd_01')).toBe('saber');
    expect(holdOf('L_Palpatine_StandIdle_01')).toBe('saber');
    expect(holdOf(null)).toBe(null);
  });

  it('gives every empty-handed stance’s clips empty hands, and borrows a jump where its own pack has none', () => {
    for (const key of Object.keys(UNARMED)) {
      expect(holdsFor(key)).toEqual(['empty']);
      for (const spell of Object.values(STANCE_SET(key))) for (const name of [].concat(spell)) expect(holdOf(name), `${key}: ${name}`).toBe('empty');
      const jump = UNARMED[key].jump ?? STANCE_SET(borrowsOf(key).jump)[`stance.${borrowsOf(key).jump}.jump`];
      expect(holdOf(jump), `${key}'s jump`).toBe('empty');
    }
  });

  it('walks a hero’s other cuts as the hero, by their pack', () => {
    for (const [kind, row] of Object.entries(BODIES)) {
      if (row.rig !== 'walrus' || !OWN_LOCOMOTION.has(row.pack)) continue;
      expect(locomotionFor(kind, null, row.pack), kind).toBe('own');
    }
    expect(locomotionFor('hanendor', null, 'han')).toBe('u-han');
    expect(locomotionFor('leiaendor', null, 'leia')).toBe('u-f');
  });
});
