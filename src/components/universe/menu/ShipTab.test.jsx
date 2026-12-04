import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CREWS } from '../crews';
import ShipTab from './ShipTab';

describe('the Ship tab with no ship', () => {
  it('offers the four to fly, each its portrait, its name and its crew', () => {
    const html = renderToStaticMarkup(<ShipTab ship={null} onShip={() => {}} />);
    expect(html).toContain('Pick a ship');
    expect(html.match(/class="fm-btn fm-pick-ship"/g)).toHaveLength(CREWS.length);
    for (const c of CREWS) {
      expect(html).toContain(`/menu/ships/${c.id}.webp`);
      expect(html).toContain(c.ship);
      expect(html).toContain(`with ${c.label}`);
    }
    // (none is fitted, so there are no slots to show)
    expect(html).not.toContain('fm-slot');
  });

  it('greys the four out on a page that doesn’t let the ship change', () => {
    const html = renderToStaticMarkup(<ShipTab ship={null} />);
    expect(html.match(/disabled=""/g)).toHaveLength(CREWS.length);
  });
});
