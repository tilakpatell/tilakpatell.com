import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import GalaxyPanel from './GalaxyPanel';
import { systemById } from './systems';

const noop = () => {};
const panel = (id, props = {}) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <GalaxyPanel system={systemById(id)} at={id} ship={null} onShip={noop} onMap={noop} onGo={noop} onLeave={noop} onBoard={noop} tucked={false} onTuck={noop} jumping={null} {...props} />
    </MemoryRouter>,
  );

// (the drop's nine Planets_* drawings are all the Galactic Republic's crest, a placeholder: no title or button wears one)
describe('the system’s card', () => {
  it('titles a world by its name alone, with no placeholder planet sprite', () => {
    for (const id of ['kashyyyk', 'hoth', 'coruscant']) {
      const html = panel(id);
      expect(html, id).toMatch(new RegExp(`<h2 class="universe-title galaxy-title">${systemById(id).name}</h2>`));
      expect(html, id).not.toContain('planets.svg');
    }
  });
  it('lands on Hoth as on any world, and says the two ways down Land asks between; a district is its open world', () => {
    const hoth = panel('hoth', { ship: 'xwing', onLand: noop, districts: [{ id: 'base', name: 'Echo Base' }] });
    expect(hoth).toContain('Land on Hoth');
    expect(hoth).toContain('Down there: Battlefront II or the open world');
    expect(hoth).toContain('Free roam at Echo Base');
    expect(hoth).not.toContain('Play Battlefront on Hoth');
    const endor = panel('endor', { ship: 'xwing', onLand: noop });
    expect(endor).toContain('Land on Endor');
    expect(endor).not.toContain('Battlefront II or the open world');
  });
  it('keeps the system’s port market while you’re at one of its places, and only then', () => {
    // (the universe's Market tab, its wallet not loaded in a test: it says the market's opening)
    const opening = 'The market’s opening…';
    expect(panel('tatooine', { ship: 'falcon', at: 'planet' })).toContain(opening);
    expect(panel('tatooine', { ship: 'falcon', at: null })).not.toContain(opening);
    expect(panel('tatooine', { ship: null, at: 'planet' })).not.toContain(opening);
  });

  it('keeps the way to the Death Star in words, with a crew aboard', () => {
    const html = panel('yavin', { ship: 'falcon', at: 'yavin' });
    expect(html).toContain('Fly to the Death Star');
    expect(html).not.toContain('planets.svg');
  });
});
