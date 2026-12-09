import { describe, expect, it } from 'vitest';
import { ARTOO, ARTOO_LENGTH, CANNON, artooPhrase, hunterFire } from './recordings';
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
    // the rest keep their made zap: another show's ships, a gunboat, the capital's volley, a trooper on foot
    for (const f of ['federation', 'dea', 'cartel', 'separatists', 'fett', undefined, null]) expect(hunterFire(f)).toBeNull();
    expect(CLIPS.tieCannon).toBeTruthy();
  });
});
