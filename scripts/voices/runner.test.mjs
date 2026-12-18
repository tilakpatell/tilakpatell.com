import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseIssue, request, summarise, voicesStore } from './runner.mjs';

describe('the voices runner, jobs from GitHub issues', () => {
  it('reads who to make and the lines asked for ahead', () => {
    const job = parseIssue({ number: 9, title: 'voices: Citadel cops', body: 'only: rick, morty\nrick: Wubba lubba dub dub.\nmorty: Aw geez, Rick.\nnote: for the chase' });
    expect(job).toEqual({ number: 9, name: 'citadel-cops', only: ['rick', 'morty'], lines: [{ who: 'rick', text: 'Wubba lubba dub dub.' }, { who: 'morty', text: 'Aw geez, Rick.' }] });
    expect(parseIssue({ number: 10, title: 'Everything unmade', body: '' })).toEqual({ number: 10, name: 'everything-unmade', only: null, lines: [] });
  });
  it('reads grab, refresh, force and takes directives without turning them into lines', () => {
    const job = parseIssue({ number: 11, title: 'voices: Refresh noisy', body: 'only: han, luke\ngrab: all\nrefresh: han, luke\nforce: true\ntakes: 10' });
    expect(job).toEqual({ number: 11, name: 'refresh-noisy', only: ['han', 'luke'], lines: [], grab: 'all', refresh: ['han', 'luke'], force: true, takes: 10 });
    expect(request({ name: 'refresh', only: 'han, luke', grab: 'all', refresh: 'han, luke', force: 'true', takes: '10' }).body).toBe('only: han, luke\ngrab: all\nrefresh: han, luke\nforce: true\ntakes: 10');
  });
  it("reads generate.py's count and who had no voice", () => {
    const log = 'erin: no reference yet: python scripts/voices/grab.py --only erin\nrick: qwen, reference rick.wav\nDone: 12 lines, 1 doubtful (cache/takes/report.md).';
    expect(summarise(log, [{ who: 'erin', text: 'x' }])).toEqual({ made: 12, doubtful: 1, noVoice: ['erin'] });
    expect(summarise('Done: 3 lines, 0 doubtful (x)')).toEqual({ made: 3, doubtful: 0, noVoice: [] });
  });
  it("falls back to the main checkout's scripts/voices/ when AppData has no refs yet", () => {
    const tmp = mkdtempSync(join(tmpdir(), 'voices-store-'));
    try {
      const base = join(tmp, 'local');
      const repo = join(tmp, 'repo');
      mkdirSync(join(base, 'voices'), { recursive: true });
      mkdirSync(join(repo, 'scripts', 'voices', 'refs'), { recursive: true });
      writeFileSync(join(repo, 'scripts', 'voices', 'refs', 'rick.wav'), 'wav');
      expect(voicesStore({ base, repo })).toBe(join(repo, 'scripts', 'voices'));
      mkdirSync(join(base, 'voices', 'refs'), { recursive: true });
      writeFileSync(join(base, 'voices', 'refs', 'rick.wav'), 'wav');
      expect(voicesStore({ base, repo })).toBe(join(base, 'voices'));
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
