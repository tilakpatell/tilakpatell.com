import { describe, expect, it } from 'vitest';
import { RAGAS } from '../ragas';
import { KIRTANS, POETS, POET_IDS, find, fold, hearPoetUrl, kirtanUrl, kirtansOf, ragasSung } from './kirtans';

describe('the codex’s kirtans', () => {
  it('each has its number, both scripts, a poet and a section', () => {
    expect(KIRTANS.length).toBeGreaterThan(60);
    for (const k of KIRTANS) {
      expect(k.id, k.latin).toMatch(/^[123]-\d+$/);
      expect(POETS[k.poet], k.id).toBeTruthy();
      expect(k.gu, k.id).toMatch(/[઀-૿]/); // Gujarati
      expect(k.latin.length, k.id).toBeGreaterThan(5);
      expect(k.section.length, k.id).toBeGreaterThan(2);
    }
  });

  it('none is there twice', () => {
    expect(new Set(KIRTANS.map((k) => k.id)).size).toBe(KIRTANS.length);
    expect(new Set(KIRTANS.map((k) => k.latin)).size).toBe(KIRTANS.length);
  });

  it('every raga named is one the room can tune to', () => {
    for (const k of KIRTANS) for (const r of k.ragas) expect(RAGAS[r], `${k.id} ${r}`).toBeTruthy();
    expect(KIRTANS.filter((k) => k.ragas.length).length).toBe(40);
  });

  it('keeps Anirdesh’s attributions where they differ from the common telling', () => {
    const by = (id) => KIRTANS.find((k) => k.id === id);
    expect(by('1-119').poet).toBe('muktanand'); // Dhir dhurandhara
    expect(by('1-262').poet).toBe('brahmanand'); // Tari murti re
    expect(by('2-9027').poet).toBe('krushnanand'); // Shobhe shobhe rasikvar
    expect(by('1-1').ragas).toEqual(['bhairavi']);
    expect(by('1-9').ragas).toEqual(['yaman', 'kedar', 'puriyadhanashri']);
  });

  it('has every poet represented, the most by Premanand', () => {
    for (const id of POET_IDS) expect(kirtansOf(id), id).toBeGreaterThan(0);
    expect(kirtansOf('premanand')).toBe(20);
    expect(POET_IDS.reduce((n, id) => n + kirtansOf(id), 0)).toBe(KIRTANS.length);
  });
});

describe('the poets', () => {
  it('each has a name and a note, and its sources where it gives years', () => {
    for (const [id, p] of Object.entries(POETS)) {
      expect(p.name, id).toMatch(/ Swami$/);
      expect(p.note.length, id).toBeGreaterThan(10);
      expect(p.listed, id).toBeGreaterThanOrEqual(kirtansOf(id));
      if (p.years) expect(p.sources.length, id).toBeGreaterThan(0);
      for (const s of p.sources) expect(s, id).toMatch(/^https:\/\//);
    }
  });
});

describe('where a kirtan is read and heard', () => {
  it('is its page on Anirdesh, by part and number', () => {
    expect(kirtanUrl('1-170')).toBe('https://www.anirdesh.com/kirtan/index.php?part=1&no=170');
    expect(kirtanUrl('2-9015')).toBe('https://www.anirdesh.com/kirtan/index.php?part=2&no=9015');
    for (const k of KIRTANS) expect(kirtanUrl(k.id)).toMatch(/^https:\/\/www\.anirdesh\.com\/kirtan\/index\.php\?part=[123]&no=\d+$/);
  });

  it('never makes a link of anything but numbers', () => {
    expect(kirtanUrl('1-12&x=<script>')).toBe('https://www.anirdesh.com/kirtan/index.php?part=1&no=NaN');
  });

  it('offers a poet’s recordings on the Kundaldham site', () => {
    expect(hearPoetUrl('premanand')).toBe('https://www.swaminarayanbhagwan.org/en/kirtan/rachiyta/premanand-swami');
  });
});

describe('finding a kirtan', () => {
  it('with nothing asked, finds them all', () => {
    expect(find()).toHaveLength(KIRTANS.length);
  });

  it('by poet, by raga, and by whether there is something to hear', () => {
    expect(find({ poet: 'devanand' }).every((k) => k.poet === 'devanand')).toBe(true);
    expect(find({ raga: 'bhairavi' }).length).toBe(4);
    expect(find({ raga: 'any' }).length).toBe(40);
    const heard = find({ heard: true });
    expect(heard.length).toBe(26);
    expect(heard.every((k) => k.audio || k.video)).toBe(true);
    expect(find({ poet: 'nishkulanand', heard: true, raga: 'yaman' }).map((k) => k.id)).toEqual(['1-500']);
  });

  it('by its words, with or without their marks, in either script', () => {
    expect(find({ query: 'sharan tihari' }).map((k) => k.id)).toEqual(['1-5']);
    expect(find({ query: 'Sharaṇ' }).length).toBeGreaterThan(0);
    expect(find({ query: 'માધોજી' }).map((k) => k.id)).toEqual(['1-1']);
    expect(find({ query: 'thal' }).length).toBeGreaterThanOrEqual(2); // the section, and the line
    expect(find({ query: 'zzzz' })).toEqual([]);
  });

  it('folds marks off letters', () => {
    expect(fold('Mādhojī mere tum hī ek')).toBe('madhoji mere tum hi ek');
    expect(fold(null)).toBe('');
  });
});

describe('the ragas the kirtans are in', () => {
  it('are counted, the most sung first', () => {
    const list = ragasSung();
    expect(list[0].count).toBeGreaterThanOrEqual(list.at(-1).count);
    expect(list.find((r) => r.id === 'yaman').count).toBe(4); // three of its own and one shared with Kedar
    for (const r of list) expect(RAGAS[r.id]).toBeTruthy();
  });
});
