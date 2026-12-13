import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SKINS, WORLD_SKIN } from '../components/universe/hudSkin';

// The Curve's page puts Rick and Morty's skin on <html> by name; a name no
// skin has (it once said 'rickmorty', a world's id) draws the house look.
describe('the Curve’s skin', () => {
  it('is Rick and Morty’s world’s, a skin skins.css draws', () => {
    const src = readFileSync(new URL('./Curve.jsx', import.meta.url), 'utf8');
    const named = src.match(/dataset\.hudSkin = '([^']+)'/)?.[1];
    expect(named).toBe(WORLD_SKIN.rickmorty);
    expect(SKINS).toContain(named);
    const css = readFileSync(new URL('../components/universe/skins.css', import.meta.url), 'utf8');
    expect(css).toContain(`[data-hud-skin='${named}']`);
  });
});
