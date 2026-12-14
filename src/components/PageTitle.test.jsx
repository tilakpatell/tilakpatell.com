import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PageContext } from '../lib/page';
import PageTitle from './PageTitle';
import { settled } from './pageTitleClass';

const inFeed = (active, className = 'display') =>
  renderToStaticMarkup(
    <PageContext.Provider value={{ active, remember: null }}>
      <PageTitle id="t" className={className}>
        Let’s talk.
      </PageTitle>
    </PageContext.Provider>,
  );

describe('a page’s title', () => {
  it('is the document’s h1 on the page that’s on the address', () => {
    expect(inFeed(true)).toBe('<h1 data-page-title="" id="t" class="display">Let’s talk.</h1>');
  });
  it('is an h2 on the feed’s other pages, so there’s one h1', () => {
    expect(inFeed(false)).toBe('<h2 data-page-title="" id="t" class="display">Let’s talk.</h2>');
  });
  it('is an h1 outside the feed', () => {
    expect(renderToStaticMarkup(<PageTitle>Terminal</PageTitle>)).toBe('<h1 data-page-title="">Terminal</h1>');
  });
  it('comes in with its entrance the first time it’s drawn, whichever it is', () => {
    expect(inFeed(true, 'display hero-in mt-8')).toContain('class="display hero-in mt-8"');
    expect(inFeed(false, 'display hero-in mt-8')).toContain('class="display hero-in mt-8"');
  });
});

describe('a title swapped in as the feed passes its page', () => {
  it('keeps its class but for the entrance, so it doesn’t come in again', () => {
    expect(settled('display hero-in mt-8 text-[clamp(2.4rem,1.3rem+4.4vw,5.2rem)]')).toBe('display mt-8 text-[clamp(2.4rem,1.3rem+4.4vw,5.2rem)]');
    expect(settled('display mt-6')).toBe('display mt-6');
    expect(settled('hero-in')).toBeUndefined();
    expect(settled(undefined)).toBeUndefined();
  });
});
