import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ASKS, batchIssues, inputsOf, parseAsks } from './mv-asks.mjs';
import { MODELS } from '../src/components/avengers/manifest.js';
import { parseIssue } from './gen3d/runner.mjs';

const md = readFileSync(ASKS, 'utf8');
const { looks, asks } = parseAsks(md);
const waiting = MODELS.map((m) => ({ ...m, ask: null }));

// No ask may name a film, a show, a studio or a character, or ask for a person
// (the owner’s rule: no new depictions of Marvel characters, suits or marks).
const NAMES = /\b(marvel|loki|kang|avengers?|tva|he who remains|sylvie|mobius|doom|stark|spider|citadel|timeline|multiverse|disney|studio)\b/i;
const PEOPLE = /\b(man|woman|men|women|person|people standing|actor|portrait|likeness|face of|his|her|king|queen)\b/i;

describe('the Citadel’s asks', () => {
  it('writes one ask for every model in the manifest, and none for anything else', () => {
    expect(Object.keys(asks).sort()).toEqual(MODELS.map((m) => m.name).sort());
    for (const [name, a] of Object.entries(asks)) {
      expect(a.what, name).toBeTruthy();
      expect(a.prompt, name).toBeTruthy();
      expect(Object.keys(looks), name).toContain(a.look);
    }
  });

  it('gives every prompt one of three looks, each naming the materials and a plain ground', () => {
    expect(Object.keys(looks).sort()).toEqual(['rock', 'stone', 'study']);
    for (const look of Object.values(looks)) {
      for (const words of ['three-quarter view', 'plain white background', 'the whole object in frame', 'no people', 'no text', 'no logos', 'black']) expect(look).toContain(words);
      expect(look).toMatch(/gold/);
    }
    expect(looks.study).toMatch(/brass/);
    expect(looks.stone).toMatch(/dust/);
    expect(looks.study).toMatch(/no dust/);
  });

  it('names nobody and nothing of anyone’s, and asks for no person', () => {
    for (const [name, a] of Object.entries(asks)) {
      expect(`${a.what} ${a.prompt}`, name).not.toMatch(NAMES);
      expect(`${a.what} ${a.prompt}`, name).not.toMatch(PEOPLE);
    }
    for (const look of Object.values(looks)) expect(look).not.toMatch(NAMES);
    for (const n of ['mv-sentinel-left', 'mv-sentinel-right', 'mv-sentinel-fallen']) expect(asks[n].prompt, n).toMatch(/faceless/);
    expect(asks['mv-throne'].prompt).toMatch(/empty/);
  });

  it('makes requests the desktop reads back as asked', () => {
    for (const m of MODELS) {
      const input = inputsOf(m, asks[m.name], looks);
      expect(input.prompt, m.name).not.toMatch(/ {2}|\n/); // two spaces would split a field (lib.mjs’s fields)
      expect(input.prompt.endsWith(looks[asks[m.name].look])).toBe(true);
    }
    for (const b of [1, 2, 3, 4, 5, 6, 7]) {
      const before = waiting.map((m) => (m.batch < b ? { ...m, ask: { issue: 1 } } : m));
      for (const issue of batchIssues(b, { md, models: before })) {
        const job = parseIssue({ number: 1, ...issue });
        const m = MODELS.find((x) => x.name === issue.title);
        expect(job.error, issue.title).toBeUndefined();
        expect(job.name).toBe(m.name);
        expect(job.faces).toBe(m.faces);
        expect(job.image).toBeUndefined();
        expect(job.prompt).toBe(inputsOf(m, asks[m.name], looks).prompt);
        expect(job.what).toBe(asks[m.name].what);
        expect(issue.body).toContain(`faces: ${m.faces}`);
        if (m.hero) expect(issue.body).not.toContain('tex:');
        else expect(issue.body).toContain('tex: 2048');
      }
    }
  });

  it('sends a batch once, and only after the ones before it', () => {
    expect(() => batchIssues(2, { md, models: waiting })).toThrow(/earlier batches/);
    const first = waiting.map((m) => (m.batch === 1 ? { ...m, ask: { issue: 5 } } : m));
    expect(() => batchIssues(1, { md, models: first })).toThrow(/already asked/);
    expect(() => batchIssues(9, { md, models: waiting })).toThrow(/no batch/);
    expect(batchIssues(1, { md, models: waiting })).toHaveLength(8);
  });
});
