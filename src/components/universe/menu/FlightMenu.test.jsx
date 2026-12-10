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
    const inside = await menu({ leave: { label: 'Leave the station', run() {} } });
    expect(inside).toMatch(/<button type="button" class="fm-btn fm-primary fm-foot-leave">Leave the station<\/button><button type="button" class="fm-btn fm-foot-classic">/);
    expect(await menu({})).not.toContain('fm-foot-leave');
  });
});
