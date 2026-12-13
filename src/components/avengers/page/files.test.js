import { describe, expect, it } from 'vitest';
import { BOARD, FILM, LEDGER, ON_DISPLAY, RULES, SCENES, SOUL_DOORS, STONE_DOORS, STONE_FILES, STONES_END, STRANDS } from './files';
import { LINKS } from '../world/links';
import { PLACES } from '../world/rules/plan';
import { SOUL_HALVES, STONE_IDS } from '../hq/stones';
import { STONES } from '../../interests/stones';

const words = (o) => Object.values(o).filter((v) => typeof v === 'string');

describe('what the Doomsday page says', () => {
  it('names three universes, each once, each in the ledger', () => {
    expect(STRANDS.map((s) => s.id)).toEqual(['616', '828', '10005']);
    for (const s of STRANDS) {
      expect(LEDGER.some((l) => l.id === s.id), s.id).toBe(true);
      expect(s.colour).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(new Set(LEDGER.map((l) => l.id)).size).toBe(LEDGER.length);
  });
  it('calls the main reality 616, and says whose number the other one is', () => {
    expect(LEDGER[0].id).toBe('616');
    expect(LEDGER[0].note).toContain('199999');
    expect(LEDGER[0].note).toContain('no film says it');
  });
  it('keeps the studio’s premise apart from what others have said', () => {
    expect(FILM.premise).toMatch(/three (distinct )?universes/);
    expect(FILM.premise).not.toMatch(/616|828|10005/);
    expect(FILM.caveat).toContain('has not said');
  });
  it('has a file for each stone, in the gauntlet’s order', () => {
    expect(STONE_FILES.map((s) => s.id)).toEqual(STONE_IDS);
    expect(STONE_FILES.map((s) => s.id)).toEqual(STONES.map((s) => s.id));
    expect(STONES_END).toContain('2018');
  });
  it('sends each stone to the doors that give it up', () => {
    const doors = Object.fromEntries(STONE_IDS.map((id) => [id, []]));
    for (const p of PLACES) {
      if (!p.stone) continue;
      doors[p.stone.split('-')[0]].push(LINKS.find((l) => l.id === p.id).slug);
    }
    expect(STONE_DOORS).toEqual(doors);
    // (and the Soul Stone's two halves to their own)
    expect(SOUL_DOORS).toEqual(Object.fromEntries(PLACES.filter((p) => p.stone?.startsWith('soul-')).map((p) => [LINKS.find((l) => l.id === p.id).slug, p.stone])));
    expect(Object.values(SOUL_DOORS).sort()).toEqual([...SOUL_HALVES].sort());
  });
  it('says every rule with where the films state it', () => {
    for (const r of RULES) expect(r.from.length, r.term).toBeGreaterThan(0);
    expect(RULES.find((r) => r.term === 'An anchor being').from).toBe('Deadpool & Wolverine');
  });
  it('is written in the page’s hand: curly quotes, no dashes for commas', () => {
    const all = [...words(FILM), ...STRANDS.flatMap(words), ...LEDGER.flatMap(words), ...RULES.flatMap(words), ...STONE_FILES.flatMap(words), STONES_END];
    for (const line of all) {
      expect(line, line).not.toMatch(/['"]/);
      expect(line, line).not.toMatch(/[—–]/);
    }
  });
  it('keeps the archive the compound’s page had', () => {
    expect(BOARD).toHaveLength(16);
    expect(ON_DISPLAY).toHaveLength(4);
    expect(SCENES).toEqual(['marvelAssemble', 'marvelGroot', 'snap']);
  });
});
