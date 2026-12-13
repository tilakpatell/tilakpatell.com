import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EPISODES, FILES, HITS_TO_BREAK, POSES, ROUNDS, crack, fight, fileOf, figureSrc, pick, randomPair, sfxFor, standing, wearOf } from './rules';

describe('the files', () => {
  it('holds ten people, each with an id of their own and three numbers from 1 to 10', () => {
    expect(FILES).toHaveLength(10);
    expect(new Set(FILES.map((f) => f.id)).size).toBe(10);
    for (const f of FILES) {
      expect(f.alias, f.id).toBeTruthy();
      expect(f.line.length, f.id).toBeGreaterThan(20);
      for (const { stat } of ROUNDS) {
        expect(Number.isInteger(f[stat]), `${f.id}.${stat}`).toBe(true);
        expect(f[stat], `${f.id}.${stat}`).toBeGreaterThanOrEqual(1);
        expect(f[stat], `${f.id}.${stat}`).toBeLessThanOrEqual(10);
      }
    }
  });

  it('has a figure of each person in each pose, photographed from the site’s own models', () => {
    for (const f of FILES)
      for (const pose of POSES) {
        const src = figureSrc(f.id, pose, '/');
        expect(src).toBe(`/models/invincible/figures/${f.id}-${pose}.webp`);
        expect(existsSync(new URL(`../../../public${src}`, import.meta.url)), src).toBe(true);
      }
  });

  it('finds a file by its id, and nothing for one it doesn’t know', () => {
    expect(fileOf('mark').alias).toBe('Invincible');
    expect(fileOf('nobody')).toBeNull();
  });
});

describe('picking for you', () => {
  it('puts two different people in the corners, chosen by the roll', () => {
    const rolls = [0, 0.5, 0.99, 0.12, 0.12, 0.7];
    for (let i = 0; i < rolls.length; i++) {
      let k = i;
      const [a, b] = randomPair(() => rolls[k++ % rolls.length]);
      expect(fileOf(a), a).not.toBeNull();
      expect(fileOf(b), b).not.toBeNull();
      expect(a).not.toBe(b);
    }
    expect(randomPair(() => 0)).toEqual([FILES[0].id, FILES[1].id]);
    expect(randomPair(() => 0.999)).toEqual([FILES[9].id, FILES[8].id]);
  });
});

describe('a fight', () => {
  it('is three rounds, one a stat, each won by the higher number', () => {
    const f = fight('mark', 'cecil');
    expect(f.rounds.map((r) => r.stat)).toEqual(ROUNDS.map((r) => r.stat));
    for (const r of f.rounds) expect(r.winner).toBe(r.a > r.b ? 'a' : r.b > r.a ? 'b' : null);
    expect(f.winner).toBe('a');
  });

  it('goes to whoever takes two rounds, whichever corner they are in', () => {
    expect(fight('thragg', 'mark').winner).toBe('a');
    expect(fight('mark', 'thragg').winner).toBe('b');
  });

  it('says how long it took by the margin: a mismatch is short, a near thing a coin toss', () => {
    expect(fight('thragg', 'cecil').how).toBe('short');
    expect(fight('cecil', 'thragg').how).toBe('short');
    // one point apart in one round, level in the others
    const close = fight('nolan', 'thragg');
    expect(close.winner).toBe('b');
    expect(close.how).toBe('close');
  });

  it('calls it a draw when the rounds and the totals are level, and a mirror when it is one person twice', () => {
    expect(fight('mark', 'mark')).toMatchObject({ winner: null, how: 'mirror' });
    const level = fight('eve', 'eve');
    expect(level.winner).toBeNull();
  });

  it('breaks a one-all-and-a-tie on the totals', () => {
    // a file made to split the rounds: one each and a level third
    const a = { id: 'x', alias: 'X', power: 9, speed: 2, guard: 5 };
    const b = { id: 'y', alias: 'Y', power: 3, speed: 4, guard: 5 };
    expect(fight(a, b).winner).toBe('a');
    expect(fight(b, a).winner).toBe('b');
    expect(fight({ ...a, power: 6 }, { ...b, speed: 5 })).toMatchObject({ winner: null, how: 'draw' });
  });

  it('has a verdict that names the winner, or says nobody won', () => {
    expect(fight('thragg', 'cecil').verdict).toContain('Thragg');
    expect(fight('mark', 'mark').verdict).not.toContain('Invincible');
    expect(fight('mark', 'mark').verdict).toContain('Nobody wins');
  });

  it('refuses a corner it can’t fill', () => {
    expect(fight('mark', 'nobody')).toBeNull();
    expect(fight(null, 'mark')).toBeNull();
  });
});

describe('picking the corners', () => {
  it('fills an empty corner first, then the corner it is told is next', () => {
    expect(pick([null, null], 'mark')).toEqual(['mark', null]);
    expect(pick(['mark', null], 'nolan')).toEqual(['mark', 'nolan']);
    expect(pick([null, 'nolan'], 'mark')).toEqual(['mark', 'nolan']);
    expect(pick(['mark', 'nolan'], 'eve', 'a')).toEqual(['eve', 'nolan']);
    expect(pick(['mark', 'nolan'], 'eve', 'b')).toEqual(['mark', 'eve']);
  });

  it('leaves the corners as they are when a file already in one is picked again', () => {
    expect(pick(['mark', 'nolan'], 'nolan', 'a')).toEqual(['mark', 'nolan']);
    expect(pick(['mark', null], 'mark')).toEqual(['mark', null]);
  });
});

describe('hitting the page', () => {
  it('breaks on the twelfth hit, and says how it is holding before then', () => {
    expect(HITS_TO_BREAK).toBe(12);
    expect(standing(0)).toBe('holding');
    expect(standing(6)).toBe('cracking');
    expect(standing(10)).toBe('going');
    expect(standing(12)).toBe('broken');
    expect(standing(40)).toBe('broken');
  });

  it('gives each hit a sound of its own, the same one for the same hit', () => {
    expect(sfxFor(0)).toBe(sfxFor(0));
    expect(sfxFor(0)).not.toBe(sfxFor(1));
    expect(sfxFor(HITS_TO_BREAK - 1)).toMatch(/^[A-Z!]+$/);
  });

  it('cracks from where it was hit, the same crack for the same seed, longer the harder the page has been hit', () => {
    const one = crack(3, { x: 100, y: 80 }, 0);
    expect(crack(3, { x: 100, y: 80 }, 0)).toEqual(one);
    expect(one.length).toBeGreaterThanOrEqual(4);
    for (const line of one) {
      expect(line[0]).toEqual({ x: 100, y: 80 });
      expect(line.length).toBeGreaterThanOrEqual(3);
    }
    const reach = (lines) => Math.max(...lines.flat().map((p) => Math.hypot(p.x - 100, p.y - 80)));
    expect(reach(crack(3, { x: 100, y: 80 }, 10))).toBeGreaterThan(reach(one));
  });
});

describe('the season’s cards', () => {
  it('holds the eight episodes in order, each rougher than the last', () => {
    expect(EPISODES.map((e) => e.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(wearOf(1)).toBe(0);
    expect(wearOf(8)).toBe(1);
    for (let n = 2; n <= 8; n++) expect(wearOf(n)).toBeGreaterThan(wearOf(n - 1));
  });
});
