import { describe, expect, it } from 'vitest';
import { groundOf } from './contact';

const field = { heightAt: (x, z) => 100 + 0.25 * Math.sin(x) + 0.1 * z };
// (a leaf's triangle: the true ground at its corners, flat between)
const leaf = { heightUnder: (x, z) => 100 + 0.1 * z };

describe('the ground a thing touches', () => {
  it('is Astra’s own height on a hosted planet, never the coarser leaf', () => {
    const at = groundOf({ hosted: { k: 2 } }, leaf, field);
    for (const [x, z] of [[0, 0], [1.5, 3], [-4, 8]]) expect(at(x, z)).toBe(field.heightAt(x, z));
    expect(at(1.5, 0)).not.toBe(leaf.heightUnder(1.5, 0));
  });

  it('is the leaf drawn where the site draws the ground itself, and the field where no leaf is in', () => {
    const at = groundOf({}, leaf, field);
    expect(at(1.5, 3)).toBe(leaf.heightUnder(1.5, 3));
    const none = groundOf({}, { heightUnder: () => NaN }, field);
    expect(none(1.5, 3)).toBe(field.heightAt(1.5, 3));
  });
});
