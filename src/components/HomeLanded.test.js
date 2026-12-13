import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { byId } from './universe/universes';
import { worldAt } from './worlds/worlds';

const src = readFileSync(new URL('./HomeLanded.jsx', import.meta.url), 'utf8');

describe('the landed card', () => {
  it('offers the station’s decks only where there is a station', () => {
    expect(src).toContain("const station = byId(landed.id)?.kind === 'core';");
    expect(src).toMatch(/\{station && \(\s*<button[^>]*onClick=\{\(\) => back\('walk'\)\}>\s*Walk the station/);
    expect(byId('experience').kind).toBe('core');
    expect(byId('marvel').kind).not.toBe('core');
    expect(byId('invincible').kind).not.toBe('core');
  });
  it('stays in the place landed on: a crash onto the Avengers’ page does not follow into the compound', () => {
    expect(src).toContain('const got = on && worldAt(pathname)?.to === worldAt(on.to)?.to ? on : null;');
    const crashed = byId('marvel').crashTo;
    expect(worldAt(crashed)?.to).toBe('/avengers');
    expect(worldAt('/avengers/compound/gate')?.to).not.toBe(worldAt(crashed)?.to);
    // (a station's pages are no world: the card follows down into them, as before)
    expect(worldAt('/experience/aws')).toBeNull();
    expect(worldAt('/experience')).toBeNull();
  });
});
