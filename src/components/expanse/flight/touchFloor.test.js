import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// (the flight's prompts by touch: docs/health/RULES.md's 44 px floor, on the flight's own HUD,
// which the house prompt, src/runtime/hud/hud.css, draws at about 35)
const css = readFileSync(new URL('./flight.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({ sel: sel.trim(), body }));

describe('the flight’s prompts by touch', () => {
  it('are 44 px tall at least', () => {
    const r = rules.find((x) => x.sel === '.fly-hud[data-touch] .hud-prompt');
    expect(r).toBeTruthy();
    expect(Number(/min-height:\s*(\d+)px/.exec(r.body)?.[1])).toBeGreaterThanOrEqual(44);
  });
});
