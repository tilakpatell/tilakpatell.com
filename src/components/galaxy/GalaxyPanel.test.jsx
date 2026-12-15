import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import GalaxyPanel from './GalaxyPanel';
import { systemById } from './systems';
import { allWilds, describeStars } from './wilds';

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
  it('lands on Hoth in the engine, with no choice and no district; a closed world says when it opens', () => {
    const hoth = panel('hoth', { ship: 'xwing', onLand: noop, districts: [{ id: 'base', name: 'Echo Base' }] });
    expect(hoth).toContain('Land on Hoth');
    expect(hoth.match(/Land on|Land at|Free roam at/g)).toEqual(['Land on']);
    expect(hoth).toContain('Down there: Battlefront II, in its engine');
    expect(hoth).not.toContain('the open world');
    for (const id of ['endor', 'scarif']) {
      const closed = panel(id, { ship: 'xwing', onLand: null });
      expect(closed, id).toContain('Coming with Battlefront II');
      expect(closed, id).not.toContain('Land on');
      expect(closed, id).not.toMatch(new RegExp(`/galaxy/${id}/surface`));
    }
    const yavin = panel('yavin', { ship: 'xwing', onLand: noop });
    expect(yavin).toContain('Land on Yavin');
    expect(yavin).not.toContain('Coming with Battlefront II');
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
  it('offers one boarding action where a Star Destroyer is in pursuit or on station', () => {
    const label = 'Board a Star Destroyer';
    for (const id of ['tatooine', 'hoth', 'endor', 'scarif']) {
      const html = panel(id, { ship: 'xwing' });
      expect(html.split(label), id).toHaveLength(2);
    }
    expect(panel('coruscant', { ship: 'xwing' })).not.toContain(label);
    expect(panel('tatooine', { onBoard: null })).not.toContain(label);
    expect(panel('tatooine', { tucked: true })).not.toContain(label);
  });
  it('offers the Star Destroyer’s training room as a station to start at, beside the boarding', () => {
    const label = 'Start in its training room';
    for (const id of ['tatooine', 'hoth']) expect(panel(id, { ship: 'xwing' }).split(label), id).toHaveLength(2);
    expect(panel('coruscant', { ship: 'xwing' })).not.toContain(label);
    expect(panel('tatooine', { onBoard: null })).not.toContain(label);
  });
  it('makes an uncharted system’s card in the same words and shapes, without the films: where it is, what it is, its stars', () => {
    const esc = (t) => t.replace(/&/g, '&amp;').replace(/'/g, '&#x27;').replace(/"/g, '&quot;');
    const wilds = allWilds();
    for (const w of [wilds.find((x) => !x.listed), wilds.find((x) => x.listed), wilds.find((x) => x.suns.length === 3)].filter(Boolean)) {
      const html = panel(w.id, { ship: 'xwing', oath: null });
      expect(html, w.id).toContain(`<h2 class="universe-title galaxy-title">${esc(w.name)}</h2>`);
      expect(html).toContain(esc([w.region, w.sector, `Grid ${w.grid}`].filter(Boolean).join(' · ')));
      expect(html).toContain(esc(w.about));
      for (const [k, v] of w.facts) expect(html).toContain(`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`);
      expect(html).toContain(esc(describeStars(w.stars.map((kind) => ({ kind }))).line));
      expect(html).toContain(w.listed ? 'Listed in the galactic atlas' : '>Uncharted<');
      // (no era, no moment, no line from the films, no mission, nowhere to land: the course is the way on)
      for (const gone of ['galaxy-moment', 'galaxy-quote', 'galaxy-mission', 'Read the briefing', 'Land on', 'Era and films']) expect(html, gone).not.toContain(gone);
      expect(html).toMatch(/class="btn btn-primary"[^>]*>.*Plot a course/);
      expect(panel(w.id, { tucked: true })).toContain(esc(w.name));
    }
  });
});
