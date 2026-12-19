import { describe, expect, it } from 'vitest';
import { BRANCHES, EMPEROR_LINES, count, farewell, opening, readBattle, reply } from './palpatineLines';

const PHASES = ['calm', 'engaged', 'pressed', 'won'];
const battles = PHASES.flatMap((battlePhase) => [0, 1, 3].flatMap((capitalsRemaining) => [0, 1, 5].flatMap((priorCalls) => [1, 3, 7].map((foes) => readBattle({
  battlePhase, capitalsRemaining, priorCalls, foesRemaining: battlePhase === 'won' ? 0 : foes, shieldsPct: battlePhase === 'pressed' ? 20 : 90, playerKills: 3,
}))))).concat([readBattle({}), readBattle({ battlePhase: 'won', playerKills: 0 })]);
const everyLine = () => ['vader', 'piett'].flatMap((who) => battles.flatMap((b) => [
  ...opening(who, b), ...farewell(who, b),
  ...BRANCHES[who].filter((c) => c.id !== 'end').flatMap((c) => reply(who, c.id, b).exchange),
]));

describe('the holocomm’s words', () => {
  it('reads a phase off the numbers when none is given', () => {
    expect(readBattle({ foesRemaining: 4, shieldsPct: 80 }).phase).toBe('engaged');
    expect(readBattle({ foesRemaining: 4, shieldsPct: 20 }).phase).toBe('pressed');
    expect(readBattle({ foesRemaining: 0, playerKills: 5 }).phase).toBe('won');
    expect(readBattle({}).phase).toBe('calm');
    expect(readBattle({ foesRemaining: 2, capitalsRemaining: 9 }).capitals).toBe(2);
  });
  it('answers every choice in every battle, for both people', () => {
    for (const who of ['vader', 'piett']) {
      for (const b of battles) {
        for (const c of BRANCHES[who].filter((x) => x.id !== 'end')) {
          const r = reply(who, c.id, b);
          expect(r.exchange.length).toBeGreaterThanOrEqual(2);
          expect(r.exchange.some((l) => l.by === 'emperor')).toBe(true);
          expect(r.exchange.every((l) => l.by === 'emperor' || l.by === who)).toBe(true);
        }
      }
    }
  });
  it('writes with curly apostrophes, no straight quotes, and no blank or unfilled line', () => {
    for (const l of everyLine()) {
      expect(l.text).not.toMatch(/['"`]/);
      expect(l.text).not.toMatch(/undefined|NaN|\$\{/);
      expect(l.text.trim().length).toBeGreaterThan(3);
    }
  });
  it('spells British and names nobody from the later films', () => {
    const all = everyLine().map((l) => l.text).join(' ');
    expect(all).not.toMatch(/\b(authorize|color|honor|armor|defense|center)\b/i);
    expect(all).not.toMatch(/Kylo|Snoke|Hux|Exegol|First Order|Final Order|Starkiller|\bRey\b|\bFinn\b|\bPoe\b|Sith Eternal/);
  });
  it('counts in words to twenty', () => {
    expect(count(0)).toBe('no');
    expect(count(12)).toBe('twelve');
    expect(count(21)).toBe('21');
    expect(count(-3)).toBe('0');
  });
  it('speaks every one of the Emperor’s lines as a fixed string with its id, so each is recorded once', () => {
    const said = everyLine().filter((l) => l.by === 'emperor');
    const ids = new Set();
    for (const l of said) {
      expect(EMPEROR_LINES[l.id], l.id).toBe(l.text);
      ids.add(l.id);
    }
    // every line in the table is one he can say
    expect([...ids].sort()).toEqual(Object.keys(EMPEROR_LINES).sort());
    for (const text of Object.values(EMPEROR_LINES)) {
      expect(text).not.toMatch(/\d|\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|times now)\b/i);
    }
  });
  it('gives every line, the visitor’s too, an id for its beat', () => {
    for (const l of everyLine()) expect(l.id, l.text).toMatch(/^(emp\.)?(vader|piett)\.[a-z.]+$/);
  });
});
