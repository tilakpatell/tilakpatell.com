import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Bullets, CloseButton, CopyButton } from './ui.jsx';
import { resetAfter } from './uiHooks.js';

describe('CopyButton timer lifecycle', () => {
  afterEach(() => vi.useRealTimers());

  it('clears the previous timeout on repeat clicks so reset waits for the latest click', () => {
    vi.useFakeTimers();
    const ref = { current: 0 };
    const reset = vi.fn();

    resetAfter(ref, reset, 2000);
    vi.advanceTimersByTime(1500);
    resetAfter(ref, reset, 2000);
    vi.advanceTimersByTime(1000);
    expect(reset).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('cancels the pending timeout when cleaned up on unmount', () => {
    vi.useFakeTimers();
    const ref = { current: 0 };
    const reset = vi.fn();

    const cancel = resetAfter(ref, reset, 2000);
    cancel();
    vi.advanceTimersByTime(3000);
    expect(reset).not.toHaveBeenCalled();
  });
});

describe('shared UI primitives', () => {
  it('renders CopyButton, CloseButton and Bullets with accessible semantics', () => {
    const copy = renderToStaticMarkup(<CopyButton text="hello" label="Copy message" />);
    expect(copy).toContain('Copy message');
    expect(copy).toContain('aria-live="polite"');

    const close = renderToStaticMarkup(<CloseButton label="Close notice" />);
    expect(close).toContain('aria-label="Close notice"');
    expect(close).toContain('aria-hidden="true"');

    const bullets = renderToStaticMarkup(<Bullets items={['One', 'Two']} />);
    expect(bullets).toContain('One');
    expect(bullets).toContain('Two');
  });
});
