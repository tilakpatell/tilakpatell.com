// hogwarts-cast-meshy.mjs: which account a figure goes on, and its credit.
import { describe, expect, it } from 'vitest';
import { ACCOUNTS, COST, POLY, account, credit, previewBody, refineBody } from './hogwarts-cast-meshy.mjs';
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
    const b = previewBody(name);
    expect(b).toMatchObject({ mode: 'preview', pose_mode: 'a-pose', should_remesh: true, topology: 'triangle', target_polycount: POLY });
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
    expect(refineBody('p1')).toMatchObject({ mode: 'refine', preview_task_id: 'p1', enable_pbr: false });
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
