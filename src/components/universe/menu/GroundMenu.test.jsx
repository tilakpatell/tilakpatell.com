import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import GroundMenu from './GroundMenu';

const menu = (props) => renderToStaticMarkup(<GroundMenu open tab="world" onTab={() => {}} onOpen={() => {}} onClose={() => {}} ship="xwing" route="/galaxy/tatooine/surface" title="Tatooine" sub="The Jundland Wastes" stats={[['Luke', 'on foot']]} world={<p>the world’s own</p>} {...props} />);

describe('the ground menu', () => {
  it('is the flight menu’s chip while shut: the same key, the same word, the crew’s dress', () => {
    const html = menu({ open: false });
    expect(html).toContain('hud-pause-chip');
    expect(html).toContain('data-dress="xwing"');
    expect(html).toContain('>Esc</kbd>');
    expect(html).toContain('Menu');
    expect(html).not.toContain('role="dialog"');
  });

  it('draws no chip while the page has something of its own up (a mode menu, a deploy screen)', () => {
    expect(menu({ open: false, enabled: false })).toBe('');
  });

  it('opens on the World, with the four tabs every menu has after it', () => {
    const html = menu();
    expect(html).toContain('role="dialog"');
    expect([...html.matchAll(/data-tab="(\w+)"[^>]*role="tab"|role="tab"[^>]*data-tab="(\w+)"/g)].map((m) => m[1] ?? m[2])).toEqual(['world', 'online', 'settings', 'help', 'site']);
    expect(html).toContain('the world’s own');
    expect(html).toContain('Tatooine');
    expect(html).toContain('The Jundland Wastes');
    expect(html).toContain('<b>Luke</b> on foot');
    expect(html).toContain('Back to the world');
  });

  it('has the house dress with no crew, and never a ship’s settings on the ground', () => {
    expect(menu({ ship: null })).toContain('data-dress="house"');
    const html = menu({ tab: 'settings' });
    expect(html).toContain('On foot');
    expect(html).not.toContain('With a ship, how it flies.');
    expect(html).toContain('Sound');
  });

  it('keeps multiplayer to its own tab: Settings has none of it', () => {
    const html = menu({ tab: 'settings', online: { on: false } });
    expect(html).not.toContain('Multiplayer');
    expect(html).not.toContain('Go online');
    expect(html).toMatch(/data-tab="online"[^>]*>.*Online/s);
  });
});
