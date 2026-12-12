import { describe, expect, it } from 'vitest';
import { createDesktopSocial } from './desktopSocial';

function setup() {
  const win = new EventTarget();
  win.document = Object.assign(new EventTarget(), { hasFocus: () => true });
  const input = createDesktopSocial();
  const detach = input.attach(win);
  const send = (type, props) => {
    const event = Object.assign(new Event(type, { cancelable: true }), props);
    win.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const step = (id = 'Chewie', eligible = true) => input.step(id, eligible);
  step();
  return { win, input, send, step, detach };
}
describe('desktop character input', () => {
  it('delivers a quick press once, including a completed chord between frames', () => {
    const { send, step } = setup();
    expect(send('keydown', { code: 'AltLeft' })).toBe(true);
    expect(send('keydown', { code: 'Digit3' })).toBe(true);
    send('keydown', { code: 'Digit3', repeat: true });
    send('keyup', { code: 'Digit3' });
    send('keyup', { code: 'AltLeft' });
    expect(step()).toMatchObject({ target: 'Chewie', action: 'challenge' });
    expect(step().action).toBeNull();
    expect(send('keydown', { code: 'Digit1' })).toBe(false);
  });
  it('uses the mouse alone, debounces a wheel gesture and prevents the follow-up click', () => {
    const { send, step } = setup();
    send('pointerdown', { button: 2 });
    expect(send('pointerdown', { button: 0 })).toBe(true);
    send('pointerup', { button: 0 });
    expect(send('click', { button: 0 })).toBe(true);
    expect(step().action).toBe('talk');
    for (let i = 0; i < 2; i++) {
      send('mousedown', { button: 0 });
      send('mouseup', { button: 0 });
      expect(step().action).toBe('talk');
    }
    send('wheel', { deltaY: -10 });
    send('wheel', { deltaY: -10 });
    expect(step().action).toBe('greet');
    expect(step().action).toBeNull();
    send('pointerup', { button: 2 });
    expect(step().owns).toBe(false);
  });
  it('drains a decision on a departing actor until release and yields to a covering panel', () => {
    const { send, step } = setup();
    send('pointerdown', { button: 2 });
    step('Leia');
    expect(send('mousedown', { button: 0 })).toBe(true);
    send('mouseup', { button: 0 });
    expect(send('wheel', { deltaY: 120 })).toBe(true);
    expect(step('Leia').action).toBeNull();
    step(null, false);
    expect(send('keydown', { code: 'Digit1' })).toBe(false);
    send('pointerup', { button: 2 });
    expect(send('mousedown', { button: 0 })).toBe(false);
  });
  it('drops a queued decision on loss of the actor, backgrounding or an overlay', () => {
    const { send, step, detach } = setup();
    for (const lose of [() => step('Leia'), () => send('blur', {}), () => step('Chewie', false)]) {
      step();
      send('keydown', { code: 'AltLeft' });
      send('keydown', { code: 'Digit1' });
      lose();
      expect(step().action).toBeNull();
      send('keyup', { code: 'AltLeft' });
    }
    step(null);
    expect(send('pointerdown', { button: 2 })).toBe(false);
    detach();
    expect(send('keydown', { code: 'AltLeft' })).toBe(false);
  });
});
