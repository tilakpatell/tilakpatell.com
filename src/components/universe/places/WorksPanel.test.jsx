import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createEconomy } from '../economy';
import { createMarket } from '../market/store';
import { HOME } from '../market/trade';
import WorksPanel from './WorksPanel';

const setup = (credits, goods) => {
  const economy = createEconomy();
  if (credits) economy.credit(credits, 'test');
  const market = createMarket();
  for (const [g, n] of Object.entries(goods)) market.hold('rv', 40).add(g, n);
  return { market, economy, station: HOME, crew: 'rv', room: 40 };
};
const row = (html, id) => html.match(new RegExp(`<li data-recipe="${id}"[\\s\\S]*?</li>`))[0];

describe('a station’s works panel', () => {
  it('gives a recipe the hold feeds a count, a make and an all, its sale price here and the room it frees', () => {
    const html = renderToStaticMarkup(<WorksPanel args={setup(1000, { scrap: 6 })} onSaid={() => {}} />);
    const scrap = row(html, 'scrap-components');
    expect(scrap).toContain('data-ready');
    expect(scrap).toMatch(/Sells for \d+ ¢ here · frees 1 unit of room a batch/);
    expect(scrap).toContain('aria-label="How many components to make"');
    expect(scrap).toContain('Make one · 10 ¢');
    expect(scrap).toContain('All 3 · 30 ¢');
  });

  it('says what a recipe it can’t feed still wants aboard', () => {
    const html = renderToStaticMarkup(<WorksPanel args={setup(1000, { alloys: 1 })} onSaid={() => {}} />);
    const plating = row(html, 'plating');
    expect(plating).not.toContain('data-ready');
    expect(plating).toContain('Needs 1 more alloy and 1 more component');
    expect(plating).toContain('2 alloys + 1 component → 1 hull plating');
    expect(row(html, 'patches')).toContain('1 alloy + 1 component → 1 hull patch');
    expect(plating).toMatch(/<button[^>]*disabled=""[^>]*>Make one/);
  });

  it('counts no more batches than the credits pay the fee for', () => {
    const html = renderToStaticMarkup(<WorksPanel args={setup(20, { scrap: 8 })} onSaid={() => {}} />);
    expect(row(html, 'scrap-components')).toContain('All 2 · 20 ¢');
  });
});
