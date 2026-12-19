import { describe, expect, it } from 'vitest';
import { voiceOf } from '../../lib/voiced';
import { LINES } from './lines';
import { VOICELINES } from './voicelines';

describe('the Curve’s voice lines', () => {
  it('list every Rick and Morty line from ./lines.js in a voice the site knows', () => {
    const total = Object.values(LINES).reduce((n, rows) => n + rows.length, 0);
    expect(VOICELINES).toHaveLength(total);
    for (const l of VOICELINES) {
      expect(voiceOf(l.who), l.text).toBe(l.who);
      expect(l.text.length).toBeGreaterThan(0);
    }
  });
});
