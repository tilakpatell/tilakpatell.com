import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasCanvas, makeCanvas } from './canvas.js';

// (No jsdom here: a page is a stub `document` whose createElement hands back a plain object.)
class StubOffscreen {
  constructor(width, height) {
    this.width = width;
    this.height = height;
  }
}

const pageStub = () => ({ createElement: vi.fn((tag) => ({ tag })) });

afterEach(() => vi.unstubAllGlobals());

describe('canvas', () => {
  it('makes a page canvas where there is a document', () => {
    const doc = pageStub();
    vi.stubGlobal('document', doc);
    vi.stubGlobal('OffscreenCanvas', StubOffscreen);
    const c = makeCanvas(4, 2);
    expect(doc.createElement).toHaveBeenCalledWith('canvas');
    expect(c).toMatchObject({ tag: 'canvas', width: 4, height: 2 });
    expect(c).not.toBeInstanceOf(StubOffscreen);
  });

  it('makes an offscreen canvas where there is none', () => {
    vi.stubGlobal('document', undefined);
    vi.stubGlobal('OffscreenCanvas', StubOffscreen);
    const c = makeCanvas(4, 2);
    expect(c).toBeInstanceOf(StubOffscreen);
    expect(c.width).toBe(4);
    expect(c.height).toBe(2);
  });

  it('has a canvas with either, and none with neither', () => {
    vi.stubGlobal('document', pageStub());
    vi.stubGlobal('OffscreenCanvas', undefined);
    expect(hasCanvas()).toBe(true);
    vi.stubGlobal('document', undefined);
    vi.stubGlobal('OffscreenCanvas', StubOffscreen);
    expect(hasCanvas()).toBe(true);
    vi.stubGlobal('OffscreenCanvas', undefined);
    expect(hasCanvas()).toBe(false);
  });
});
