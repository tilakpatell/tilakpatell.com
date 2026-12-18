import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COVER, DRAWING, carriesOn, coverWay, liftNow, liftWay, onWayCover, wayCover } from './wayCover';

describe('the colour a page leaves in, held over the change', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    liftWay();
    vi.useRealTimers();
  });

  it('is held in the colour it was taken in, and told to whoever listens', () => {
    const heard = vi.fn();
    const off = onWayCover(heard);
    coverWay('#d9e7ff');
    expect(wayCover()).toMatchObject({ colour: '#d9e7ff' });
    expect(heard).toHaveBeenCalledTimes(1);
    liftWay();
    expect(wayCover()).toBe(null);
    expect(heard).toHaveBeenCalledTimes(2);
    off();
    coverWay('#ffffff');
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('carries the way in with it: what the next page is come into by, and who you are there', () => {
    const arrival = { how: 'world', was: 'Han and Chewie', as: 'Jim Halpert', world: 'Scranton' };
    coverWay('#9cc2f0', arrival);
    expect(wayCover()).toMatchObject({ colour: '#9cc2f0', arrival });
    coverWay('#ffffff');
    expect(wayCover().arrival).toBe(null);
  });

  it('says so when taken over a page already up (an entry cutscene handing over), and not otherwise', () => {
    coverWay('#b8c8e8', null, { up: true });
    expect(wayCover()).toMatchObject({ colour: '#b8c8e8', up: true });
    coverWay('#b8c8e8');
    expect(wayCover().up).toBeUndefined();
  });

  it('takes nothing without a colour', () => {
    coverWay(null);
    coverWay('');
    coverWay(undefined);
    expect(wayCover()).toBe(null);
  });

  it('has the latest colour when taken twice, as a new cover', () => {
    coverWay('#d9e7ff');
    const first = wayCover().id;
    coverWay('#ffe2b0');
    expect(wayCover().colour).toBe('#ffe2b0');
    expect(wayCover().id).not.toBe(first);
  });

  it('is let go with none held without a word', () => {
    const heard = vi.fn();
    const off = onWayCover(heard);
    liftWay();
    expect(heard).not.toHaveBeenCalled();
    off();
  });

  it('never outstays its most, from its taking', () => {
    coverWay('#d9e7ff');
    vi.advanceTimersByTime(COVER.most - 1);
    expect(wayCover()).not.toBe(null);
    vi.advanceTimersByTime(1);
    expect(wayCover()).toBe(null);
  });

  it('runs a second taking’s most from that taking, not the first’s', () => {
    coverWay('#d9e7ff');
    vi.advanceTimersByTime(COVER.most - 100);
    coverWay('#ffe2b0');
    vi.advanceTimersByTime(200);
    expect(wayCover()).not.toBe(null);
    vi.advanceTimersByTime(COVER.most);
    expect(wayCover()).toBe(null);
  });
});

describe('when a cover goes', () => {
  it('stays while the next page is not up yet', () => {
    expect(liftNow({ now: 1500, taken: 0, arrived: null, drawing: false })).toBe(false);
  });

  it('goes once the page has been up a moment with nothing left to draw', () => {
    expect(liftNow({ now: 1400 + COVER.settle - 1, taken: 0, arrived: 1400, drawing: false })).toBe(false); // (a world near the view may not have said so yet)
    expect(liftNow({ now: 1400 + COVER.settle, taken: 0, arrived: 1400, drawing: false })).toBe(true);
  });

  it('stays while the page’s world makes its first frame', () => {
    expect(liftNow({ now: 1500, taken: 0, arrived: 1400, drawing: true })).toBe(false);
  });

  it('goes after a while for a world slow to draw, so its own loading line shows', () => {
    expect(liftNow({ now: 1400 + COVER.wait - 1, taken: 0, arrived: 1400, drawing: true })).toBe(false);
    expect(liftNow({ now: 1400 + COVER.wait, taken: 0, arrived: 1400, drawing: true })).toBe(true);
  });

  it('holds a world drawn at once long enough to read who you are there now', () => {
    const at = 1400;
    expect(liftNow({ now: at + COVER.settle, taken: 0, arrived: at, drawing: false, hold: COVER.read })).toBe(false);
    expect(liftNow({ now: at + COVER.read, taken: 0, arrived: at, drawing: false, hold: COVER.read })).toBe(true);
    // (and a slow world's own loading line comes no later for it)
    expect(COVER.read).toBeLessThan(COVER.wait);
    expect(liftNow({ now: at + COVER.wait, taken: 0, arrived: at, drawing: true, hold: COVER.read })).toBe(true);
  });

  it('never stays past its most, whatever the page', () => {
    expect(liftNow({ now: COVER.most, taken: 0, arrived: null, drawing: true })).toBe(true);
  });

  it('waits no longer for a world than it holds at most, and settles before it waits', () => {
    expect(COVER.settle).toBeLessThan(COVER.wait);
    expect(COVER.wait).toBeLessThan(COVER.most);
  });
});

describe('a cover gone for a slow world', () => {
  it('leaves its colour on in the world’s loading veil, gone because the world was slow', () => {
    expect(carriesOn({ now: 1000 + COVER.wait, arrived: 1000, drawing: true })).toBe(true);
    expect(liftNow({ now: 1000 + COVER.wait, taken: 900, arrived: 1000, drawing: true })).toBe(true);
  });

  it('leaves nothing when it went because the page was ready, or before the page came', () => {
    expect(carriesOn({ now: 1000 + COVER.settle, arrived: 1000, drawing: false })).toBe(false);
    expect(carriesOn({ now: 1000 + COVER.wait, arrived: 1000, drawing: false })).toBe(false);
    expect(carriesOn({ now: 1000 + COVER.wait - 1, arrived: 1000, drawing: true })).toBe(false);
    expect(carriesOn({ now: 900 + COVER.most, arrived: null, drawing: true })).toBe(false);
  });

  it('counts Suspense loading fallbacks as still drawing so the cover waits for the page', () => {
    expect(DRAWING).toContain('main [data-fallback]');
    expect(DRAWING).toContain('main .feed-loading');
    expect(DRAWING).toContain('main [data-loading-fallback]');
  });
});
