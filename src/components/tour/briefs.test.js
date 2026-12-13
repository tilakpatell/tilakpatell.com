import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRIEFS, rowsFor } from './briefs';
import { textOf } from './steps';
import { keyTokens } from '../guide/keys';

// every data-tour="…" name marked in the components
const marked = () => {
  const names = new Set();
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.jsx$/.test(e.name)) for (const m of readFileSync(p, 'utf8').matchAll(/data-tour="([^"]+)"/g)) m[1].split(' ').forEach((n) => names.add(n));
    }
  };
  walk(join(import.meta.dirname, '..'));
  return names;
};

describe('the map’s flying cards', () => {
  const steps = BRIEFS['/universe/fly'];

  it('are the only cards here, the player’s tour’s first chapter', () => {
    expect(Object.keys(BRIEFS)).toEqual(['/universe/fly']);
  });

  it('open on what the map is, and end at the guide’s button', () => {
    expect(steps[0].at).toBeUndefined();
    expect(steps[0].keys ?? steps[0].touch).toBeUndefined();
    expect(steps.at(-1).at).toBe('guide');
    expect(steps.at(-1).text).toMatch(/\?/);
  });

  it('keep to a few stops, each with a title, something to say and a name of its own', () => {
    expect(steps.length).toBeGreaterThanOrEqual(3);
    expect(steps.length).toBeLessThanOrEqual(6);
    expect(new Set(steps.map((s) => s.id)).size).toBe(steps.length);
    for (const s of steps) {
      expect(s.title, s.id).toBeTruthy();
      // (a text may read the ship you're in)
      for (const ship of [null, 'The X-wing']) expect(textOf(s, { key: '⌘K', touch: false, ship }).length, s.id).toBeGreaterThan(20);
    }
  });

  it('show how to fly, on a keyboard and on a touch screen', () => {
    expect(steps.some((s) => s.keys)).toBe(true);
    expect(steps.some((s) => s.touch)).toBe(true);
  });

  it('write every control as the guide does: a few keys and what they do', () => {
    for (const s of steps)
      for (const rows of [s.keys, s.touch].filter(Boolean)) {
        expect(rows.length, s.id).toBeLessThanOrEqual(5);
        for (const row of rows) {
          expect(row, s.id).toHaveLength(2);
          expect(keyTokens(row[0]).some((t) => t.key), `${s.id}: ${row[0]}`).toBe(true);
          expect(row[1].length, `${s.id}: ${row[0]}`).toBeGreaterThan(1);
        }
      }
  });

  it('point only at things marked in the page for them', () => {
    const names = marked();
    for (const s of steps) if (s.at) expect(names.has(s.at), `data-tour="${s.at}"`).toBe(true);
  });

  it('show a touch screen its own controls, and no keyboard’s', () => {
    const fly = steps.find((s) => s.id === 'fly');
    expect(rowsFor(fly, false)).toBe(fly.keys);
    expect(rowsFor(fly, true)).toBe(fly.touch);
    expect(rowsFor({ keys: fly.keys }, true)).toBeNull();
  });
});
