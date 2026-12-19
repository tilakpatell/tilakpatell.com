import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountHudDom } from '../fixtures/domHarness';
import { HOLD_MS } from './hold.js';
import { useHold } from './useHold.js';

function Harness({ onConfirm, onCancel, clock, out }) {
  const h = useHold({ onConfirm, onCancel, clock });
  out.current = h;
  return (
    <button
      type="button"
      data-holding={h.holding ? '1' : '0'}
      data-cancelled={h.cancelled ? '1' : '0'}
      data-confirmed={h.confirmed ? '1' : '0'}
      data-share={h.share == null ? '' : h.share.toFixed(2)}
      {...h.bind}
    >
      Hold me
    </button>
  );
}

describe('useHold', () => {
  let dom;
  let rafQueue;
  let now;

  beforeEach(() => {
    vi.useFakeTimers();
    dom = mountHudDom();
    rafQueue = [];
    now = 1000;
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

  const flushFrame = (advanceMs) => {
    now += advanceMs;
    const pending = rafQueue.splice(0);
    dom.act(() => {
      for (const item of pending) if (item.alive) item.cb(now);
    });
  };

  it('cancels cleanly without firing when released before 0.6 s', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const out = { current: null };
    dom.render(<Harness onConfirm={onConfirm} onCancel={onCancel} clock={() => now} out={out} />);

    dom.act(() => out.current.bind.onPointerDown({ pointerType: 'mouse', button: 0 }));
    expect(out.current.holding).toBe(true);

    flushFrame(HOLD_MS / 2);
    expect(out.current.share).toBeCloseTo(0.5);
    expect(onConfirm).not.toHaveBeenCalled();

    dom.act(() => out.current.bind.onPointerUp());
    expect(out.current.holding).toBe(false);
    expect(out.current.cancelled).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('fills progress and confirms once after holding for 0.6 s via Enter or Space', () => {
    const onConfirm = vi.fn();
    const out = { current: null };
    dom.render(<Harness onConfirm={onConfirm} clock={() => now} out={out} />);

    dom.act(() => out.current.bind.onKeyDown({ key: 'Enter', repeat: false, preventDefault() {} }));
    expect(out.current.holding).toBe(true);
    flushFrame(300);
    expect(out.current.share).toBeCloseTo(0.5);
    flushFrame(300);
    expect(out.current.confirmed).toBe(true);
    expect(out.current.holding).toBe(false);
    expect(onConfirm).toHaveBeenCalledTimes(1);

    // releasing after firing does not mark cancelled
    dom.act(() => out.current.bind.onKeyUp({ key: 'Enter', preventDefault() {} }));
    expect(out.current.cancelled).toBe(false);
  });

  it('ignores Space key repeats while held and cancels cleanly on blur', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const out = { current: null };
    dom.render(<Harness onConfirm={onConfirm} onCancel={onCancel} clock={() => now} out={out} />);

    dom.act(() => out.current.bind.onKeyDown({ key: ' ', repeat: false, preventDefault() {} }));
    flushFrame(240);
    dom.act(() => out.current.bind.onKeyDown({ key: ' ', repeat: true, preventDefault() {} }));
    expect(out.current.share).toBeCloseTo(0.4);

    dom.act(() => out.current.bind.onBlur());
    expect(out.current.holding).toBe(false);
    expect(out.current.cancelled).toBe(true);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
