import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { HUD } from './hudSprites';

it('brings the pack’s own HUD with the page, even for a saved game with half a heart', () => {
  for (const name of ['crosshair', 'experience_bar_background', 'hotbar_selection', 'heart_full', 'heart_half', 'heart_container', 'food_full', 'food_half', 'food_empty', 'air', 'hotbar']) {
    const bytes = readFileSync(`public/mc/sprites/${name}.webp`);
    expect(HUD[name], name).toBe(`data:image/webp;base64,${bytes.toString('base64')}`);
  }
});
