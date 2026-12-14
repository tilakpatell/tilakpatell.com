import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import MortyShop from './MortyShops';
import { GOODS, RESTOCK } from './restock';
import { CARDS } from './cards';

const html = (room, touch = false) => renderToStaticMarkup(<MortyShop room={room} touch={touch} onLeave={() => {}} onWin={() => {}} />);

describe('Mortytown’s two doors, drawn', () => {
  it('opens Morty Mart’s stockroom on its clock, its crates and a shelf for every good', () => {
    const h = html('mart');
    expect(h).toContain('Morty Mart’s stockroom');
    expect(h).toContain(`Time <b>${RESTOCK.time.toFixed(1)}</b>`);
    expect(h).toContain(`Crates left <b>${RESTOCK.crates}</b>`);
    for (const g of GOODS) expect(h).toContain(g.name);
    expect(h.match(/citadel-shelf/g)).toHaveLength(GOODS.length);
    expect(h).toContain('<kbd class="hud-cap shire-key">1</kbd>');
    expect(h).toContain('Back to the street');
  });

  it('sits at the back table with the house’s chips, a card showing and the stakes', () => {
    const h = html('club');
    expect(h).toContain('The back table');
    expect(h).toContain(`Chips <b>${CARDS.start}</b> of ${CARDS.target}`);
    expect(h).toContain(`Hands left <b>${CARDS.hands}</b>`);
    expect(h).toMatch(/class="citadel-card" data-colour="(red|blue|gold)"/);
    expect(h.match(/role="radio"/g)).toHaveLength(CARDS.stakes.length);
    expect(h).toContain('Higher');
    expect(h).toContain('Lower');
  });

  it('shows no keys on a touch screen, and nothing for a room it doesn’t know', () => {
    expect(html('mart', true)).not.toContain('<kbd');
    expect(html('club', true)).not.toContain('<kbd');
    expect(html('council')).toBe('');
  });
});
