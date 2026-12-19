import { describe, expect, it } from 'vitest';
import { prerender } from 'react-dom/static';
import { MemoryRouter } from 'react-router-dom';
import FlightMenu from './FlightMenu';

async function menu(props) {
  const { prelude } = await prerender(
    <MemoryRouter>
      <FlightMenu open tab="settings" onTab={() => {}} onOpen={() => {}} onClose={() => {}} ship="cruiser" route="/universe" {...props} />
    </MemoryRouter>,
  );
  return new Response(prelude).text();
}

describe('the flight menu’s foot', () => {
  it('has a way out of a station beside the Classic site, only when given one', async () => {
    const inside = await menu({ leave: { label: 'Leave the station', back: 'Back to the station', run() {} } });
    expect(inside).toMatch(/<button type="button" class="fm-btn fm-primary fm-foot-leave">Leave the station<\/button><button type="button" class="fm-btn fm-foot-classic">/);
    expect(inside).toContain('<span>Back to the station</span>');
    expect(inside).not.toContain('Back to flying');
    const flying = await menu({});
    expect(flying).not.toContain('fm-foot-leave');
    expect(flying).toContain('<span>Back to flying</span>');
  });

  it('uses the frameless Cover Menu with Live indicator only when unpaused and single-level Back on Ship sub-pages', async () => {
    const pausedHtml = await menu({ tab: 'ship', ship: 'destroyer', paused: true });
    expect(pausedHtml).toContain('hm-root hm-cover hud-pause');
    expect(pausedHtml).toContain('data-edge="doubled"');
    expect(pausedHtml).not.toContain('fm-pages-strip');
    expect(pausedHtml).not.toContain('fm-state');
    expect(pausedHtml).not.toContain('hm-live');

    const liveHtml = await menu({ tab: 'ship', ship: 'xwing', paused: false });
    expect(liveHtml).toContain('data-edge="ticked"');
    expect(liveHtml).toContain('<span class="hm-live">Live</span>');

    const subPageHtml = await menu({ tab: 'ship', ship: 'falcon', page: 'arms' });
    expect(subPageHtml).toContain('data-pad-back=""');
    expect(subPageHtml).toContain('fm-subpage-back');
    expect(subPageHtml).toContain('>Arms<');
  });

  it('keeps the active ship dress at Home/Earth and preserves the ship character edge across plain world skins', async () => {
    const atEarth = await menu({ tab: 'ship', ship: 'destroyer', skin: 'earth' });
    expect(atEarth).toContain('data-dress="destroyer"');
    expect(atEarth).toContain('data-edge="doubled"');
    expect(atEarth).toContain('--hm-accent:#ff3b3b');

    const atStark = await menu({ tab: 'ship', ship: 'destroyer', skin: 'stark' });
    expect(atStark).toContain('data-dress="stark"');
    expect(atStark).toContain('data-edge="doubled"');

    const atHogwarts = await menu({ tab: 'ship', ship: 'destroyer', skin: 'hogwarts' });
    expect(atHogwarts).toContain('data-dress="hogwarts"');
    expect(atHogwarts).toContain('data-edge="notched"');
  });
});
