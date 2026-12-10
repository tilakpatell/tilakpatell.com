import { describe, expect, it } from 'vitest';
import { ARTOO, ARTOO_LENGTH, CANNON, FLYBY, artooPhrase, capitalFire, hunterFire } from './recordings';
import { FACTIONS as GALAXY } from '../galaxy/shared/hunters';
import { CLIPS } from '../../lib/clips';

describe('Artoo’s phrases', () => {
  it('each sit inside the sprite, in order, with silence between', () => {
    const slots = Object.values(ARTOO).flat().sort((a, b) => a[0] - b[0]);
    expect(slots.length).toBeGreaterThan(10);
    let end = 0;
    for (const [at, length] of slots) {
      expect(length).toBeGreaterThan(0.2);
      expect(at - end).toBeGreaterThanOrEqual(0.35); // (the fade after a phrase falls on silence)
      end = at + length;
    }
    expect(end + 0.35).toBeLessThanOrEqual(ARTOO_LENGTH);
  });

  it('take the sound the line names first', () => {
    expect(artooPhrase('[a smug whistle: they absolutely were]').mood).toBe('whistle');
    expect(artooPhrase('[a nervous beep: he once played a Wookiee at holochess]').mood).toBe('beep');
    expect(artooPhrase('[a worried warble: last time, something in the swamp swallowed him]').mood).toBe('warble');
    expect(artooPhrase('[a nervous beep, then a whistle]').mood).toBe('beep');
    expect(artooPhrase('[a happy trill]').mood).toBe('warble');
    expect(artooPhrase('[a sad, low tone]').mood).toBe('low');
    expect(artooPhrase('[a grim electronic mutter: storm readings on the surface]').mood).toBe('low');
    expect(artooPhrase('[a delighted whoop]').mood).toBe('whistle');
  });

  it('scream his own recorded scream', () => {
    for (const line of ['[a long, falling scream]', '[a horrified screech]', '[an alarmed shriek]', '[a squeal]']) expect(artooPhrase(line)).toEqual({ mood: 'scream', clip: 'r2Scream' });
    expect(CLIPS.r2Scream).toBeTruthy();
  });

  it('babble through a readout that names no sound', () => {
    expect(artooPhrase('[The Executor’s lost its bridge. It’s falling.]').mood).toBe('chatter');
    expect(artooPhrase('').mood).toBe('chatter');
  });

  it('say the same line the same way every time, and not every line alike', () => {
    const a = artooPhrase('[a smug whistle]');
    expect(artooPhrase('[a smug whistle]')).toEqual(a);
    expect(ARTOO.whistle).toContainEqual([a.offset, a.length]);
    const heard = new Set(['[a smug whistle]', '[a soft whistle]', '[a long whistle]', '[an amused whistle]', '[a guilty whistle]', '[a low whistle of awe]'].map((l) => artooPhrase(l).offset));
    expect(heard.size).toBeGreaterThan(1);
  });

  it('come out of a clip the site has', () => {
    expect(CLIPS.r2Phrases?.src).toBe('/audio/clips/r2-phrases.mp3');
  });
});

describe('the guns’ recordings', () => {
  it('give each crew ship with a film cannon its own', () => {
    expect(CANNON.xwing).toBe('xwingCannon');
    expect(CANNON.falcon).toBe('falconCannon');
    expect(CANNON.cruiser).toBeUndefined(); // (the portal gun's own, as ever)
    for (const id of Object.values(CANNON)) expect(CLIPS[id], id).toBeTruthy();
  });

  it('give a hunter the cannon of the ships its faction flies', () => {
    for (const f of ['empire', 'navy', 'remnant']) expect(hunterFire(f)).toBe('tieCannon');
    for (const f of ['rebellion', 'rebelnavy', 'newrepublic']) expect(hunterFire(f)).toBe('xwingCannon');
    for (const f of ['separatists']) expect(hunterFire(f)).toBe('vultureCannon');
    for (const f of ['republic', 'republicnavy']) expect(hunterFire(f)).toBe('arcCannon');
    // the rest keep their made zap: another show's ships, a bounty hunter, a trooper on foot
    for (const f of ['federation', 'dea', 'cartel', 'fett', undefined, null]) expect(hunterFire(f)).toBeNull();
  });

  it('give a hunter its own ship’s cannon where the films give it one', () => {
    expect(hunterFire('rebellion', 'ywing')).toBe('ywingCannon');
    expect(hunterFire('separatists', 'trifighter')).toBe('vultureCannon'); // (droid starfighters, one gun)
    expect(hunterFire('republic', 'arc170')).toBe('arcCannon');
    // every TIE fires the one cannon in the films (the archive's TIE Interceptor,
    // TIE Advanced and TIE Bomber files hold the TIE Fighter's very take)
    for (const k of ['tie', 'interceptor', 'tieadvanced', 'tiebomber']) expect(hunterFire('empire', k)).toBe('tieCannon');
    // a kind with no gun of its own fires its faction's
    expect(hunterFire('rebellion', 'awing')).toBe('xwingCannon');
    expect(hunterFire('republic', 'delta7')).toBe('arcCannon');
    // and a kind is never heard with another side's gun
    expect(hunterFire('federation', 'ywing')).toBeNull();
  });

  it('give every Star Wars faction in the galaxy a film cannon, and every one a clip the site has', () => {
    const outlaws = ['fett', 'ig88', 'bossk', 'dengar', 'weequay']; // (the zap: their guns aren't in the archive)
    for (const [faction, f] of Object.entries(GALAXY)) {
      if (outlaws.includes(faction)) continue;
      for (const [kind] of f.kinds) {
        const id = hunterFire(faction, kind);
        expect(id, `${faction} ${kind}`).toBeTruthy();
        expect(CLIPS[id], id).toBeTruthy();
      }
    }
  });

  it('give a Star Wars capital ship’s volley the turbolasers, and no other side’s', () => {
    for (const f of ['navy', 'rebelnavy', 'republicnavy']) expect(capitalFire(f)).toBe('turbolaser');
    for (const f of ['fedfleet', 'pollos', undefined]) expect(capitalFire(f)).toBeNull();
    expect(CLIPS.turbolaser).toBeTruthy();
  });

  it('give the TIE Interceptor its own scream going past', () => {
    expect(FLYBY.interceptor).toBe('interceptorScream');
    expect(FLYBY.tie).toBe('tieScream');
    for (const id of Object.values(FLYBY)) expect(CLIPS[id], id).toBeTruthy();
  });
});
