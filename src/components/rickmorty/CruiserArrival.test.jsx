import { existsSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MOONS } from '../universe/shared/places';
import { useReducedMotion } from '../../lib/hooks';
import CruiserArrival from './CruiserArrival';

vi.mock('../../lib/hooks', () => ({ useReducedMotion: vi.fn(), usePageVisible: () => true }));
const shot = (props) => renderToStaticMarkup(<CruiserArrival place="c137" onDone={() => {}} {...props} />);
beforeEach(() => useReducedMotion.mockReturnValue(false));

describe('the arrival on a Rick and Morty world', () => {
  it.each(['c137', 'citadel', ...MOONS.map((moon) => moon.id)])('ships the landscape for %s', (place) => {
    const html = shot({ place });
    expect(html).toContain(`data-place="${place}"`);
    for (const [, file] of html.matchAll(/(?:src|srcSet)="(\/art\/curve\/[^"]+\.webp)"/g)) {
      expect(existsSync(new URL(`../../../public${file}`, import.meta.url)), file).toBe(true);
    }
  });

  it.each(['cruiser', 'xwing', 'falcon', 'rv'])('matches the landing exhaust to the pilot’s %s', (ship) => {
    expect(shot({ ship })).toContain(`data-ship="${ship}"`);
  });

  it.each(['cruiser', 'xwing', 'falcon', 'rv'])('shows the pilot’s %s on a disabled approach', (ship) => {
    const html = shot({ ship, crash: true });
    expect(html).toContain('data-arrival="crash"');
    expect(html).toContain(`/art/curve/ship-${ship}.webp`);
  });

  it('uses the portal for a crossing from the garage and leaves the ship out', () => {
    const html = shot({ crash: true, portal: true });
    expect(html).toContain('data-arrival="portal"');
    expect(html).not.toContain('/art/curve/ship-');
  });

  it('allows a ready approach to be skipped and holds an unready approach', () => {
    expect(shot({ ready: false })).not.toContain('Skip arrival');
    expect(shot({ ready: true })).toContain('Skip arrival');
  });

  it('holds the grounded shot with reduced motion until the world is ready', () => {
    useReducedMotion.mockReturnValue(true);
    expect(shot({ ready: false })).toContain('data-state="ground"');
    expect(shot({ ready: true })).toContain('data-state="reveal"');
  });
});
