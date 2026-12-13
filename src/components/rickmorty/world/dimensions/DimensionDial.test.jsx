import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import DimensionDial from './DimensionDial';

const items = [
  { id: 'customs', name: 'Interdimensional Customs', note: 'Seeds and scanners.', locked: null },
  { id: 'vat', name: 'The vat of acid', note: 'A fake death, for sale.', locked: 'Opens after episode 5, “Heat”. Free roam, in Things to do, opens it now.' },
];
const dial = (more) => renderToStaticMarkup(<DimensionDial open items={items} value="customs" onPick={() => {}} onClose={() => {}} {...more} />);

describe('the portal gun’s dial', () => {
  it('dims a locked place and says which episode opens it', () => {
    const html = dial();
    expect((html.match(/data-locked="true"/g) ?? []).length).toBe(1);
    expect(html).toContain('Opens after episode 5, “Heat”. Free roam, in Things to do, opens it now.');
    expect(html).not.toContain('A fake death, for sale.');
    expect(html).toContain('Seeds and scanners.');
  });

  it('shows its lead line', () => {
    expect(dial({ lead: 'Coordinates on the gun: 1 of 32' })).toContain('<p class="rm-dial-lead">Coordinates on the gun: 1 of 32</p>');
  });

  it('shows a place’s medal and best run, and none for a place not won', () => {
    const html = dial({ bests: { customs: { t: 14.25, stars: 3 }, nowhere: { t: 1, stars: 1 } } });
    expect(html).toContain('<small class="rm-dial-medal" data-medal="gold">★★★ Gold, best 14.3 s</small>');
    expect((html.match(/rm-dial-medal/g) ?? []).length).toBe(1);
    expect(dial({ bests: { vat: { t: 20, stars: 1 } } })).toContain('data-medal="bronze">★☆☆ Bronze, best 20.0 s');
  });
});
