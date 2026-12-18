import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PageSkeleton, SheetSkeleton, StageSkeleton } from './LoadingSkeleton';

describe('loading skeletons', () => {
  it('marks PageSkeleton as data-fallback and status so covers and screens recognise it', () => {
    const html = renderToStaticMarkup(<PageSkeleton />);
    expect(html).toContain('data-fallback=""');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
  });

  it('keeps StageSkeleton at its requested minHeight', () => {
    const html = renderToStaticMarkup(<StageSkeleton minHeight={420} label="Loading preview" />);
    expect(html).toContain('min-height:420px');
    expect(html).toContain('aria-label="Loading preview"');
  });

  it('uses role="status" on SheetSkeleton and never impersonates role="dialog"', () => {
    for (const kind of ['palette', 'settings', 'guide', 'list']) {
      const html = renderToStaticMarkup(<SheetSkeleton kind={kind} />);
      expect(html).toContain('role="status"');
      expect(html).not.toContain('role="dialog"');
    }
  });
});
