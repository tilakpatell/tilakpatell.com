import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CREWS } from '../crews';
import ShipTab from './ShipTab';

describe('the Ship tab with no ship', () => {
  it('offers the five to fly, each its portrait, its name and its crew', () => {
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

  it('greys the five out on a page that doesn’t let the ship change', () => {
    const html = renderToStaticMarkup(<ShipTab ship={null} />);
    expect(html.match(/disabled=""/g)).toHaveLength(CREWS.length);
  });
});

describe('the Ship tab with an active ship', () => {
  it('renders a frameless overview on the left and a flat 7-row hairline rail on the right with no square slot grid', () => {
    const html = renderToStaticMarkup(
      <ShipTab
        ship="destroyer"
        dress="destroyer"
        skillPoints={2}
        onHangar={() => {}}
        onShip={() => {}}
      />,
    );
    expect(html).toContain('The Star Destroyer');
    expect(html).toContain('with Vader and Piett');
    expect(html).toContain('fm-ship-rail');
    expect(html).toContain('hm-bar'); // 3 px character-edge focus bar on active row
    expect(html).not.toContain('fm-slot');
    expect(html).not.toContain('fm-pages-strip');
    for (const section of ['Crew', 'Arms', 'Systems', 'Powers', 'Skills', 'Paint', 'Shipyard']) {
      expect(html).toContain(`>${section}<`);
    }
    expect(html).toContain('2 skill points ready');
    expect(html).toContain('Change ship');
  });
});
