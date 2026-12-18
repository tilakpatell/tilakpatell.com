import { describe, expect, it } from 'vitest';
import { ANSWERS, createRead, noteAnswer, noteStrike, noteRange, lean, trust } from './sevenFormsRead.js';

describe('an opponent reads the player’s habits (the design, section 3)', () => {
  it('starts knowing nothing: every answer as likely, no trust', () => {
    const l = lean(createRead());
    for (const a of ANSWERS) expect(l.answer[a]).toBeCloseTo(1 / ANSWERS.length);
    expect(l.trust).toBe(0);
    expect(l.dodgeSide).toBe(null);
  });

  it('learns that you always parry, and trusts it more with each sighting', () => {
    const r = createRead({ learn: 0.25 });
    const seen = [];
    for (let n = 0; n < 6; n++) {
      noteAnswer(r, 'parry', 0.3);
      seen.push(lean(r).trust);
    }
    const l = lean(r);
    expect(l.likely).toBe('parry');
    expect(l.answer.parry).toBeGreaterThan(0.7);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThan(seen[i - 1]);
    expect(trust(3)).toBeCloseTo(0.5);
  });

  it('learns how early your guard goes up', () => {
    const r = createRead({ learn: 0.4 });
    for (let n = 0; n < 8; n++) noteAnswer(r, 'parry', 0.35);
    expect(lean(r).lead).toBeCloseTo(0.35, 2);
    noteAnswer(r, 'block'); // a block with no lead given leaves the lead as it was
    expect(lean(r).lead).toBeCloseTo(0.35, 2);
  });

  it('learns the side you dodge to', () => {
    const r = createRead();
    for (let n = 0; n < 5; n++) noteAnswer(r, 'dodgeL');
    expect(lean(r).dodgeSide).toBe('left');
    expect(lean(r).dodges).toBeGreaterThan(0.6);
  });

  it('changes its mind when you change your habit', () => {
    const r = createRead({ learn: 0.25 });
    for (let n = 0; n < 8; n++) noteAnswer(r, 'parry', 0.3);
    for (let n = 0; n < 8; n++) noteAnswer(r, 'dodgeR');
    expect(lean(r).likely).toBe('dodgeR');
  });

  it('learns what you strike with and how often', () => {
    const r = createRead({ learn: 0.3 });
    for (let n = 0; n < 10; n++) noteStrike(r, 'heavy', n * 0.5);
    const l = lean(r, 5);
    expect(l.heavy).toBeGreaterThan(0.8);
    expect(l.aggression).toBeCloseTo(2, 0); // ten strikes in the last five seconds
    expect(lean(r, 100).aggression).toBe(0);
  });

  it('learns the distance you keep, slowly', () => {
    const r = createRead();
    for (let n = 0; n < 600; n++) noteRange(r, 4, 1 / 60);
    expect(lean(r).range).toBeGreaterThan(3.5);
  });

  it('ignores what it does not know', () => {
    const r = createRead();
    noteAnswer(r, 'nonsense');
    noteStrike(r, 'nonsense', 0);
    expect(lean(r).trust).toBe(0);
  });
});
