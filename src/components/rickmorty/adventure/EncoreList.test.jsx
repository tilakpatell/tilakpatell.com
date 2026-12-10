import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import Encore from './EncoreList';
import { contractsFor, riftShown } from './encore';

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
  it('shows the Rift’s streak and best when it has them', () => {
    const html = renderToStaticMarkup(<Encore contracts={contracts} rift={{ name: 'The Microverse', says: 'Short clock: the battery’s half flat.', done: true, streak: 3, best: 5 }} />);
    expect(html).toContain('The Microverse');
    expect(html).toContain('3 days in a row, best 5.');
  });
});

describe('riftShown', () => {
  const rift = { day: '2026-12-10', place: 'microverse', modifier: { id: 'short', name: 'Short clock', line: 'Less time than usual.' }, seed: 1 };
  const nameOf = (id) => ({ microverse: 'The Microverse' })[id] ?? null;
  it('names today’s place and its twist, and whether it’s won today', () => {
    expect(riftShown(rift, { last: '2026-12-10', streak: 2, best: 4 }, nameOf)).toEqual({ name: 'The Microverse', says: 'Short clock', done: true, streak: 2, best: 4 });
    expect(riftShown(rift, { last: '2026-12-09', streak: 2, best: 4 }, nameOf).done).toBe(false);
  });
  it('is nothing for a place it can’t name, or no Rift', () => {
    expect(riftShown({ ...rift, place: 'nowhere' }, { last: null, streak: 0, best: 0 }, nameOf)).toBe(null);
    expect(riftShown(null, null, nameOf)).toBe(null);
  });
});
