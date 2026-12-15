import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import CapitalPrompt from './CapitalPrompt';

it('names the destination and offers two keyboard and touch actions', () => {
  const html = renderToStaticMarkup(<CapitalPrompt name="Arden" choose={vi.fn()} />);
  expect(html).toContain('Arden');
  expect(html).toContain('aria-keyshortcuts="E"');
  expect(html).toContain('aria-keyshortcuts="Enter"');
  expect(html).toContain('Launch fighter');
  expect(html).toContain('Land destroyer');
  expect(html.match(/<button /g)).toHaveLength(2);
  const pad = renderToStaticMarkup(<CapitalPrompt name="Arden" choose={vi.fn()} pad />);
  expect(pad).toContain('>X<');
  expect(pad).toContain('>LT + X<');
});
