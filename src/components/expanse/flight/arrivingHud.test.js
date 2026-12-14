import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// flight.css's rule for the HUD while a generated planet's way in flies itself (FlightHud's data-arriving)
const css = readFileSync(fileURLToPath(new URL('./flight.css', import.meta.url)), 'utf8');
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  return at < 0 ? null : css.slice(at, css.indexOf('}', at));
};

describe('the HUD while the way in flies itself', () => {
  it('puts the gauge and the map away, and brings them back in 0.3 s, at once with less motion', () => {
    const away = rule('.fly-hud[data-arriving] .fly-gauge, .fly-hud[data-arriving] .fly-minimap, .fly-hud[data-arriving] .fly-waypoint');
    expect(away).toMatch(/opacity: 0/);
    expect(away).toMatch(/visibility: hidden/);
    expect(rule('.fly-hud .fly-gauge, .fly-hud .fly-minimap, .fly-hud .fly-waypoint')).toMatch(/opacity 0\.3s/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.fly-hud \.fly-gauge, \.fly-hud \.fly-minimap, \.fly-hud \.fly-waypoint \{ transition: none; \}/);
    // (the brand and the Menu, the way out, are never put away)
    expect(css).not.toMatch(/data-arriving\] \.fly-(brand|menu)/);
  });
});
