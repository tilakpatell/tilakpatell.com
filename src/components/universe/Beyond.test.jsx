import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Beyond from './Beyond';

describe('the far side of the Maw', () => {
  it('says whose universe is through the black hole, with the link for anyone who can’t wait', () => {
    const html = renderToStaticMarkup(<Beyond far={{ url: 'https://example.com/', name: 'A friend', what: 'a site of their own' }} />);
    expect(html).toContain('Through the Maw');
    expect(html).toContain('<a href="https://example.com/">A friend</a>’s portfolio, a site of their own.');
    expect(html).toContain('role="status"');
  });
});
