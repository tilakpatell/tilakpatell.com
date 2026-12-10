import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import Bench from './Bench';

describe('Rick’s bench', () => {
  it('opens on the perks, counting the Schmeckles while the wallet loads', () => {
    const html = renderToStaticMarkup(<Bench />);
    expect(html).toContain('Counting the Schmeckles');
    expect(html).toContain('Spare Ticker');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('After Spare Ticker');
    expect(html).not.toContain('Buy ·');
  });
});
