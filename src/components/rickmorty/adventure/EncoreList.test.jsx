import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import Encore from './EncoreList';
import { contractsFor } from './encore';

const contracts = contractsFor('2026-12-10');

describe('Encore', () => {
  it('lists today’s three contracts, ticking the ones done', () => {
    const html = renderToStaticMarkup(<Encore contracts={contracts} isDone={(id) => id === contracts[0].id} />);
    expect(html).toContain('Today’s contracts');
    for (const c of contracts) expect(html).toContain(c.says.replace(/“/g, '“'));
    expect((html.match(/data-done/g) ?? []).length).toBe(1);
    expect(html).toContain('60 Schmeckles more');
  });
  it('says so when all three are done', () => {
    const html = renderToStaticMarkup(<Encore contracts={contracts} isDone={() => true} />);
    expect(html).toContain('All three done. New ones tomorrow.');
  });
  it('shows each place’s medal, best first, and none for a place it doesn’t know', () => {
    const html = renderToStaticMarkup(<Encore contracts={contracts} bests={{ vat: { t: 41.2, stars: 3 }, customs: { t: 50, stars: 1 }, nowhere: { t: 1, stars: 3 } }} />);
    expect(html).toContain('1 gold, 0 silver, 1 bronze.');
    expect(html.indexOf('The vat of acid')).toBeLessThan(html.indexOf('Interdimensional Customs'));
    expect(html).toContain('★★★ Gold, best 41.2 s');
    expect(html).not.toContain('nowhere');
  });
  it('shows nothing for the Rift until there is one, and the Rift once there is', () => {
    expect(renderToStaticMarkup(<Encore contracts={contracts} />)).not.toContain('Rift');
    const html = renderToStaticMarkup(<Encore contracts={contracts} rift={{ name: 'A rift', says: 'Somewhere odd.', done: false }} />);
    expect(html).toContain('The Rift of the day');
    expect(html).toContain('A rift');
  });
  it('says how to earn a medal when there are none', () => {
    expect(renderToStaticMarkup(<Encore contracts={contracts} />)).toContain('No medals yet');
  });
});
