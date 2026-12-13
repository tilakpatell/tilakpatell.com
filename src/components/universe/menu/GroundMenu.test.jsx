import { describe, expect, it } from 'vitest';
import { prerender } from 'react-dom/static';
import { MemoryRouter } from 'react-router-dom';
import GroundMenu from './GroundMenu';

async function menu(props) {
  const { prelude } = await prerender(
    <MemoryRouter>
      <GroundMenu open tab="world" onTab={() => {}} onOpen={() => {}} onClose={() => {}} ship="xwing" route="/galaxy/tatooine/surface" title="Tatooine" sub="The Jundland Wastes" stats={[['Luke', 'on foot']]} world={<p>the world’s own</p>} {...props} />
    </MemoryRouter>,
  );
  return new Response(prelude).text();
}

describe('the ground menu', () => {
  it('is the flight menu’s chip while shut: the same key, the same word, the crew’s dress', async () => {
    const html = await menu({ open: false });
    expect(html).toContain('hud-pause-chip');
    expect(html).toContain('data-dress="xwing"');
    expect(html).toContain('>Esc</kbd>');
    expect(html).toContain('Menu');
    expect(html).not.toContain('role="dialog"');
  });

  it('draws no chip while the page has something of its own up (a mode menu, a deploy screen)', async () => {
    expect(await menu({ open: false, enabled: false })).toBe('');
  });

  it('shut, draws the view switch beside its chip, the site’s bar being put away', async () => {
    const html = await menu({ open: false });
    expect(html).toMatch(/class="universe-toprow"><button[^>]*class="hud-pause-chip/);
    expect(html).toContain('data-size="hud"');
  });

  it('opens on the World, with your crew and the cargo, then the four tabs every menu has after it', async () => {
    const html = await menu();
    expect(html).toContain('role="dialog"');
    expect([...html.matchAll(/data-tab="(\w+)"[^>]*role="tab"|role="tab"[^>]*data-tab="(\w+)"/g)].map((m) => m[1] ?? m[2])).toEqual(['world', 'crew', 'cargo', 'online', 'settings', 'help', 'site']);
    expect(html).toContain('the world’s own');
    expect(html).toContain('Tatooine');
    expect(html).toContain('The Jundland Wastes');
    expect(html.replaceAll('<!-- -->', '')).toContain('<b>Luke</b> on foot');
    expect(html).toContain('Back to the world');
  });

  it('has the house dress with no crew, and never a ship’s settings on the ground', async () => {
    expect(await menu({ ship: null })).toContain('data-dress="house"');
    const html = await menu({ tab: 'settings' });
    expect(html).toContain('On foot');
    expect(html).not.toContain('With a ship, how it flies.');
    expect(html).toContain('Sound');
    expect(html).toContain('About this device');
    expect(html.match(/role="dialog"/g)).toHaveLength(1);
  });

  it('keeps multiplayer to its own tab: Settings has none of it', async () => {
    const html = await menu({ tab: 'settings', online: { on: false } });
    expect(html).not.toContain('Multiplayer');
    expect(html).not.toContain('Go online');
    expect(html).toMatch(/data-tab="online"[^>]*>.*Online/s);
  });

  it('says where you are on the World tab when the page gives it no body of its own', async () => {
    const html = await menu({ world: null, title: 'Hogwarts', sub: 'The Great Hall' });
    expect(html).toContain('Where you are');
    expect(html).toContain('The Great Hall');
  });
});
