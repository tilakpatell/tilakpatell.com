import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CargoBody from './CargoBody';

// (no wallet above it, as before the wallet's first ask: the purse at nothing, the hold empty, nothing thrown)
describe('the ground menu’s Cargo tab', () => {
  it('draws the purse and an empty hold before the wallet has loaded, with a crew or none', () => {
    for (const ship of ['falcon', null, 'tie']) {
      const html = renderToStaticMarkup(<CargoBody ship={ship} />);
      expect(html).toContain('Earned');
      expect(html).toContain('Jobs done');
      expect(html).not.toContain('Deliveries');
    }
  });
});
