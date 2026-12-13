import { describe, expect, it } from 'vitest';
import { PAD_PRESSES, TARGET_HOLD, createTargetButton, holdTap, targetMem } from './controls';

const DT = 1 / 60;
// `frames` of the button down (true) or up, what each frame said, the ones it said
const run = (mem, frames, down) => {
  const said = [];
  for (let i = 0; i < frames; i++) {
    const s = holdTap(mem, down, DT);
    if (s) said.push(s);
  }
  return said;
};

describe('the target button: a tap for the next, held for what’s on you', () => {
  it('is a tap let go before the hold, said on the release', () => {
    const m = targetMem();
    expect(run(m, 6, true)).toEqual([]);
    expect(run(m, 1, false)).toEqual(['tap']);
    expect(run(m, 30, false)).toEqual([]);
  });

  it('is a hold once it’s down the hold’s time, said once, and no tap on its release', () => {
    const m = targetMem();
    const frames = Math.ceil(TARGET_HOLD / DT) + 30;
    expect(run(m, frames, true)).toEqual(['hold']);
    expect(run(m, 1, false)).toEqual([]);
  });

  it('holds about a third of a second, as decided', () => {
    expect(TARGET_HOLD).toBeGreaterThanOrEqual(0.3);
    expect(TARGET_HOLD).toBeLessThanOrEqual(0.4);
  });

  it('takes the pad’s RB off its plain press: the scene reads it as a tap or a hold', () => {
    expect(PAD_PRESSES.rb).toBeUndefined();
    expect(PAD_PRESSES.lb).toBe('prevTarget');
  });
});

describe('the target key and the touch Target button, on a clock', () => {
  const timers = () => {
    let now = 0;
    const due = [];
    return {
      now: () => now,
      late: (ms) => (now += ms), // (time going by with the timer not yet run: a long frame holding the page)
      setTimeout: (fn, ms) => (due.push({ at: now + ms, fn }), due.length),
      clearTimeout: (id) => (due[id - 1].fn = null),
      wait: (ms) => {
        now += ms;
        for (const d of due) if (d.fn && d.at <= now) (d.fn(), (d.fn = null));
      },
    };
  };

  it('says tap when let go before the hold, hold once held that long, and nothing on that release', () => {
    const t = timers();
    const said = [];
    const b = createTargetButton((k) => said.push(k), t);
    b.down();
    t.wait(100);
    b.up();
    b.down();
    t.wait(TARGET_HOLD * 1000 + 10);
    b.up();
    expect(said).toEqual(['tap', 'hold']);
  });

  it('takes a key’s repeats as the one press, and a cancel (the window lost) as nothing', () => {
    const t = timers();
    const said = [];
    const b = createTargetButton((k) => said.push(k), t);
    b.down();
    b.down();
    b.down();
    t.wait(50);
    b.cancel();
    t.wait(1000);
    b.up();
    expect(said).toEqual([]);
  });

  it('is a hold let go after the hold’s time even when a long frame kept its timer from running', () => {
    const t = timers();
    const said = [];
    const b = createTargetButton((k) => said.push(k), t);
    b.down();
    t.late(TARGET_HOLD * 1000 + 300);
    b.up();
    t.wait(0);
    expect(said).toEqual(['hold']);
  });

  it('goes by the events’ own times: a tap’s release handled late, behind a long frame, is still a tap', () => {
    const t = timers();
    const said = [];
    const b = createTargetButton((k) => said.push(k), t);
    b.down(1000);
    t.late(TARGET_HOLD * 1000 + 300);
    b.up(1000 + 120);
    t.wait(0);
    expect(said).toEqual(['tap']);
  });
});
