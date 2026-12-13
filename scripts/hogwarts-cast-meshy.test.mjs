// hogwarts-cast-meshy.mjs: which account a figure goes on, and its credit.
import { describe, expect, it } from 'vitest';
import { ACCOUNTS, BEASTS, COST, POLY, account, beastBody, credit, deepen, wordsBody } from './hogwarts-cast-meshy.mjs';
import { FIGURES, NAMES_NEVER, WORDS_MAX, words } from './hogwarts-cast-figures.mjs';

describe('a figure made with Meshy', () => {
  const need = COST.model + COST.rig + COST.idle;

  it('starts on the first account that can pay for all of it, and keeps to it', () => {
    expect(account(undefined, { [ACCOUNTS[0]]: 1, [ACCOUNTS[1]]: need, [ACCOUNTS[2]]: 600 })).toBe(ACCOUNTS[1]);
    expect(account(undefined, { [ACCOUNTS[0]]: need - 1 })).toBe(null);
    // (a task is read only by the account that made it)
    expect(account({ acc: ACCOUNTS[2] }, { [ACCOUNTS[0]]: 900 })).toBe(ACCOUNTS[2]);
  });

  it('is credited to Meshy and the site owner, from a picture drawn here', () => {
    const c = credit('snape');
    expect(c.source).toBe('https://www.meshy.ai');
    expect(c.name).toMatch(/^Snape, a big-headed toy figure/);
    expect(c.name).toMatch(/scripts\/hogwarts-cast-meshy\.mjs/);
    expect(c.authors).toEqual(['Tilak Patel, with Meshy AI']);
  });
});

describe('a figure made from words', () => {
  const made = Object.keys(FIGURES).filter((n) => FIGURES[n].words);

  it.each(made)('%s is asked for in the A-pose, in words short enough and naming no one', (name) => {
    const b = wordsBody(name);
    expect(b).toMatchObject({ pose_mode: 'a-pose', should_remesh: true, topology: 'triangle', target_polycount: POLY });
    // (Meshy's `mode` goes on 15 March 2027: shape and paint are one call)
    expect(b).not.toHaveProperty('mode');
    expect(b.prompt.length).toBeLessThanOrEqual(WORDS_MAX);
    expect(b.prompt).not.toMatch(NAMES_NEVER);
    expect(b.prompt).toContain('A-pose');
    expect(b.prompt).toContain('oversized round head');
  });

  it('makes the six students, each in the crimson-and-gold trim the house dye reads, between 1.40 and 1.55 m', () => {
    for (const n of ['student-a', 'student-b', 'student-c', 'student-d', 'student-e', 'student-f']) {
      expect(FIGURES[n]?.words, n).toBe(true);
      expect(words(n)).toMatch(/crimson-and-gold striped tie/);
      expect(words(n)).toMatch(/crimson-and-gold striped knitted scarf/);
      expect(FIGURES[n].height).toBeGreaterThanOrEqual(1.4);
      expect(FIGURES[n].height).toBeLessThanOrEqual(1.55);
    }
  });

  it('paints the preview matte, as the cast is, and turns down words that name someone', () => {
    expect(wordsBody('student-a')).toMatchObject({ should_texture: true, texture_model: 'meshy-7', enable_pbr: false });
    for (const n of Object.keys(BEASTS)) expect(beastBody(n)).toMatchObject({ should_texture: true, texture_model: 'meshy-7' });
    for (const n of Object.keys(BEASTS)) expect(beastBody(n)).not.toHaveProperty('mode');
    FIGURES.x = { height: 1, kind: 'student', words: true, look: 'A boy who looks like Harry Potter.' };
    try {
      expect(() => words('x')).toThrow(/name someone/);
    } finally {
      delete FIGURES.x;
    }
  });

  it('is credited to the words written for it, with no picture model', () => {
    const c = credit('student-a', { words: true });
    expect(c.name).toMatch(/text-to-3D from a description written for the site/);
    expect(c.license).not.toMatch(/FLUX/);
  });
});

describe('a figure’s paint deepened where the light washed it out', () => {
  const tone = FIGURES.hagrid.tone;
  const px = (...rgb) => new Uint8ClampedArray(rgb.flatMap((c) => [...c, 255]));
  const hsv = (r, g, b) => {
    const mx = Math.max(r, g, b);
    return [(mx - Math.min(r, g, b)) / mx, mx / 255];
  };

  it('makes the gamekeeper’s mid-brown coat a deeper, richer brown, and leaves his skin and the black as painted', () => {
    const out = deepen(px([110, 78, 56], [236, 190, 160], [10, 9, 8]), tone);
    const [s0, v0] = hsv(110, 78, 56);
    const [s1, v1] = hsv(out[0], out[1], out[2]);
    expect(s1).toBeGreaterThan(s0 * 1.3);
    expect(v1).toBeLessThan(v0);
    expect(out[0]).toBeGreaterThan(out[1]); // (still a brown: red over green over blue)
    expect(out[1]).toBeGreaterThan(out[2]);
    expect([...out.slice(4, 12)]).toEqual([236, 190, 160, 255, 10, 9, 8, 255]);
  });
});
