import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { mountHudDom } from '../../../runtime/hud/fixtures/domHarness';
import { HOLD_MS } from '../../../runtime/hud/menu/hold.js';
import SiteTab from './SiteTab';

describe('SiteTab 0.6 s hold-to-confirm guard', () => {
  let dom;
  let rafQueue;
  let now;

  beforeEach(() => {
    vi.useFakeTimers();
    dom = mountHudDom();
    rafQueue = [];
    now = 5000;
    vi.stubGlobal('requestAnimationFrame', (cb) => {
      const id = rafQueue.length + 1;
      rafQueue.push({ id, cb, alive: true });
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id) => {
      const item = rafQueue.find((x) => x.id === id);
      if (item) item.alive = false;
    });
  });

  afterEach(async () => {
    await dom?.done();
    dom = null;
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const flushFrame = (ms) => {
    now += ms;
    const pending = rafQueue.splice(0);
    dom.act(() => {
      for (const item of pending) if (item.alive) item.cb(now);
    });
  };

  it('never wipes on a single accidental click and shows early-release feedback plus accessible fallback', () => {
    const onRestart = vi.fn();
    const onLeave = vi.fn();
    dom.render(
      <MemoryRouter>
        <SiteTab skin="destroyer" onLeave={onLeave} onRestart={onRestart} holdClock={() => now} />
      </MemoryRouter>,
    );

    const startBtn = dom.host.querySelector('.fm-hold-row');
    expect(startBtn).not.toBeNull();
    expect(startBtn.textContent).toContain('Start over');
    const credits = dom.host.querySelector('.fm-credits summary.hm-row.fm-credits-sum');
    expect(credits).not.toBeNull();
    expect(credits.textContent).toContain('Credits');
    expect(credits.textContent).toContain('3D models and attributions');

    // A bare accidental click never resets the visit
    dom.click(startBtn);
    expect(onRestart).not.toHaveBeenCalled();
    expect(onLeave).not.toHaveBeenCalled();
    // Accessible fallback becomes available after a non-hold activation
    const fallbackBtn = dom.host.querySelector('.fm-hold-fallback-btn');
    expect(fallbackBtn).not.toBeNull();

    // Two-step fallback: Keep it cancels cleanly, Confirm start over fires once
    dom.click(fallbackBtn);
    const keepBtn = [...dom.host.querySelectorAll('.fm-confirm button')].find((b) => b.textContent === 'Keep it');
    expect(keepBtn).not.toBeNull();
    dom.click(keepBtn);
    expect(onRestart).not.toHaveBeenCalled();

    dom.click(dom.host.querySelector('.fm-hold-fallback-btn'));
    const confirmBtn = dom.host.querySelector('.fm-confirm .fm-danger');
    dom.click(confirmBtn);
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

  it('draws the clockwise Cap SVG hold ring while holding Enter and confirms after 0.6 s', () => {
    const onRestart = vi.fn();
    const onLeave = vi.fn();
    dom.render(
      <MemoryRouter>
        <SiteTab skin="falcon" onLeave={onLeave} onRestart={onRestart} holdClock={() => now} />
      </MemoryRouter>,
    );

    const startBtn = dom.host.querySelector('.fm-hold-row');
    dom.keyDown(startBtn, 'Enter');
    expect(startBtn.hasAttribute('data-holding')).toBe(true);
    expect(startBtn.textContent).toContain('Keep holding to start over');

    flushFrame(HOLD_MS / 2);
    const ring = startBtn.querySelector('.hm-c-hold');
    expect(ring).not.toBeNull();
    expect(ring.getAttribute('stroke-dasharray')).toBe('0.500 1');
    expect(onRestart).not.toHaveBeenCalled();

    flushFrame(HOLD_MS / 2);
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onRestart).toHaveBeenCalledTimes(1);
  });

  it('cancels cleanly with feedback when released early before 0.6 s', () => {
    const onRestart = vi.fn();
    dom.render(
      <MemoryRouter>
        <SiteTab skin="xwing" onRestart={onRestart} holdClock={() => now} />
      </MemoryRouter>,
    );

    const startBtn = dom.host.querySelector('.fm-hold-row');
    dom.keyDown(startBtn, ' ');
    flushFrame(240);
    expect(onRestart).not.toHaveBeenCalled();

    // Release early via keyup
    dom.act(() => {
      startBtn._fire('keyup', { type: 'keyup', key: ' ', preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} }, false);
    });
    // Also simulate React synthetic onKeyUp by dispatching blur on early exit
    dom.act(() => startBtn.focus());
    dom.act(() => startBtn.blur());
    expect(onRestart).not.toHaveBeenCalled();
    expect(startBtn.textContent).toContain('Released early. Hold for 0.6 s to confirm.');
  });
});
