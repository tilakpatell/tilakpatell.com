import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CargoTab from './CargoTab';

const NOW = 1_800_000_000_000;
const job = (o = {}) => ({ id: 'j1', to: 'core', toLabel: 'The Core’s exchange', good: 'food', n: 6, pay: 180, until: NOW + 12 * 60000, ...o });

describe('the Cargo tab’s deliveries', () => {
  it('lists each under the hold as the Market tab says it, what it pays, and a way there', () => {
    const html = renderToStaticMarkup(<CargoTab jobs={[job()]} onFly={() => {}} now={NOW} />);
    expect(html).toContain('Deliveries');
    expect(html).toContain('6 food to The Core’s exchange · 12 min left');
    expect(html).toContain('pays 180 cr');
    expect(html).toContain('Fly there');
  });

  it('says one past its time is late, and offers no way there on a page that can’t fly to it', () => {
    const html = renderToStaticMarkup(<CargoTab jobs={[job({ until: NOW - 1 })]} now={NOW} />);
    expect(html).toContain('· late');
    expect(html).toContain('data-late');
    expect(html).not.toContain('Fly there');
  });

  it('shows no deliveries section when none are taken on', () => {
    expect(renderToStaticMarkup(<CargoTab now={NOW} />)).not.toContain('Deliveries');
  });
});
