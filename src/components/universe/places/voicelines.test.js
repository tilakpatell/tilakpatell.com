import { describe, expect, it } from 'vitest';
import { voiceOf } from '../../../lib/voiced';
import { castRows } from './homeCast';
import { STATIONS } from './home/index';
import { homeInteriorOf } from './homePlan';
import { VOICELINES, homeVoice } from './voicelines';

describe('the home stations’ voice lines', () => {
  it('resolve every speaking cast member’s display name to the same voice exported for them', () => {
    for (const st of Object.values(STATIONS)) {
      for (const r of castRows(st, homeInteriorOf(st.id))) {
        if (!r.lines.length) continue;
        const v = homeVoice(r.name);
        expect(v, `${st.id}: ${r.name}`).toBe(homeVoice(r.who));
        expect(voiceOf(v), `${st.id}: ${r.name}`).toBe(v);
      }
    }
    expect(homeVoice('Professor Flitwick, for Music room')).toBe('flitwick');
    expect(homeVoice('An Orrin, of crystal, for Cybertron')).toBe('orrin');
    expect(homeVoice('A protocol aide')).toBe('corecitizen');
    expect(homeVoice('Harry')).toBe('harrypotter');
    expect(homeVoice('An astromech')).toBeNull();
  });

  it('export every unique spoken home-station line in a canonical voice', () => {
    expect(VOICELINES.length).toBeGreaterThan(80);
    for (const l of VOICELINES) {
      expect(voiceOf(l.who), l.text).toBe(l.who);
      expect(l.who).not.toBe('harry');
    }
  });
});
