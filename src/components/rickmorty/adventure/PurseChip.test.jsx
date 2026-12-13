import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import PurseChip from './PurseChip';

describe('the purse chip', () => {
  it('says nothing while the wallet loads', () => {
    expect(renderToStaticMarkup(<PurseChip balance={null} />)).toBe('');
  });
  it('shows the balance in Schmeckles, read whole', () => {
    const html = renderToStaticMarkup(<PurseChip balance={1250} />);
    expect(html).toContain('1,250');
    expect(html).toContain('aria-label="1,250 Schmeckles"');
    expect(html).not.toContain('rm-purse-paid');
  });
  it('shows a fresh pay for a moment', () => {
    const html = renderToStaticMarkup(<PurseChip balance={300} last={{ n: 300, why: 'episode', k: 1 }} fresh />);
    expect(html).toContain('+300');
  });
});
