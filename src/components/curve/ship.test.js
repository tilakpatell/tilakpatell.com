import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CREWS } from '../universe/crews';
import { RICKS, shipOf } from './ship';

// The visitor crosses into the Curve in their own ship and leaves in it
// (the owner, 2026-12-15: "ships when going into the curve or another
// universe shouldnt change it should still be your character").
describe('the ship the Curve is flown in', () => {
  it('is the ship the visitor flew in with, for every ship', () => {
    expect(CREWS.length).toBeGreaterThan(3);
    for (const { id } of CREWS) expect(shipOf(id)).toBe(id);
  });

  it('is Rick’s cruiser only when none has been picked', () => {
    expect(shipOf(null)).toBe(RICKS);
    expect(shipOf(undefined)).toBe(RICKS);
    expect(shipOf('no-such-ship')).toBe(RICKS);
  });

  const page = readFileSync(new URL('../../pages/Curve.jsx', import.meta.url), 'utf8');
  const scene = readFileSync(new URL('./scene.js', import.meta.url), 'utf8');

  it('is read from the ship the visitor flies, and handed to the scene', () => {
    expect(page).toMatch(/ship: shipOf\(local\.get\(SHIP_KEY\)\)/);
    expect(scene).toMatch(/const KIND = ctx\.ship \?\? RICKS;/);
  });

  it('is the one its tiers, its brief and a landing from the Curve are of', () => {
    expect(page).toMatch(/tiersOf\(economy\.owns, ship\)/);
    expect(page).toMatch(/<ShipBrief ship=\{ship\}/);
    expect(page).toMatch(/approach: e\.approach, ship \}/);
    // (no ship named in the page but the HUD's skin, which is the Curve's own dress)
    expect(page.replace("root.dataset.hudSkin = 'cruiser'", '')).not.toMatch(/'cruiser'/);
    expect(scene).not.toMatch(/const KIND = 'cruiser'/);
  });
});
