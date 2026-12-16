import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The HUD's note (the arrival's line, a shortage, a shock) is zoomed with the HUD (flight.css's --hud-zoom,
// 2 at 2160p). Its room was a percentage of its zoomed box, and at 3840 × 2160 it fell to 51 px, a letter a
// line through the ship. scripts/hud-note-check.mjs measures it in a browser at every size; this holds the rule.
const css = readFileSync(new URL('./hud.css', import.meta.url), 'utf8');
const rule = css.split('\n').find((l) => l.includes('.universe-prompt[data-note]') && l.includes('max-width')) ?? '';

describe('the HUD’s note at any screen size', () => {
  it('takes its room from the screen, divided back by the HUD’s zoom, never from its own zoomed box', () => {
    expect(rule).toContain('100vw');
    expect(rule).not.toMatch(/calc\(100%/);
    expect(rule).toContain('/ var(--hud-zoom, 1)');
    expect(rule).toContain('232px * var(--hud-zoom, 1)');
  });
});
