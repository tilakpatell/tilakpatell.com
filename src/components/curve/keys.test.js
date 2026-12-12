import { describe, expect, it } from 'vitest';
import { createKeys } from './keys';

const MAP = { w: 'up', shift: 'boost' };
const fake = () => {
  const win = new EventTarget();
  const doc = new EventTarget();
  doc.hidden = false;
  return { win, doc };
};
const key = (type, k) => Object.assign(new Event(type), { key: k });

describe('the Curve’s keys', () => {
  it('holds a key while it’s down and lets it go when it’s up', () => {
    const { win, doc } = fake();
    const k = createKeys(MAP, { win, doc });
    win.dispatchEvent(key('keydown', 'w'));
    expect(k.keys.up).toBe(true);
    win.dispatchEvent(key('keyup', 'W'));
    expect(k.keys.up).toBe(false);
    k.dispose();
  });
  it('lets every key go when the window loses focus, so the ship doesn’t fly on by itself', () => {
    const { win, doc } = fake();
    const k = createKeys(MAP, { win, doc });
    win.dispatchEvent(key('keydown', 'w'));
    win.dispatchEvent(key('keydown', 'Shift'));
    win.dispatchEvent(new Event('blur'));
    expect(k.keys.up).toBeFalsy();
    expect(k.keys.boost).toBeFalsy();
    k.dispose();
  });
  it('and when the tab is hidden', () => {
    const { win, doc } = fake();
    const k = createKeys(MAP, { win, doc });
    win.dispatchEvent(key('keydown', 'w'));
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(k.keys.up).toBeFalsy();
    k.dispose();
  });
  it('hears nothing once it’s gone', () => {
    const { win, doc } = fake();
    const k = createKeys(MAP, { win, doc });
    k.dispose();
    win.dispatchEvent(key('keydown', 'w'));
    expect(k.keys.up).toBeFalsy();
  });
  it('requires a fresh steering press when the portal picker gives the keyboard back', () => {
    const { win, doc } = fake();
    let blocked = false;
    const k = createKeys(MAP, { win, doc, blocked: () => blocked });
    win.dispatchEvent(key('keydown', 'w'));
    blocked = true;
    k.clear();
    win.dispatchEvent(key('keydown', 'Shift'));
    blocked = false;
    win.dispatchEvent(Object.assign(key('keydown', 'w'), { repeat: true }));
    expect(k.keys.up).toBeFalsy();
    expect(k.keys.boost).toBeFalsy();
    win.dispatchEvent(key('keyup', 'w'));
    win.dispatchEvent(key('keydown', 'w'));
    expect(k.keys.up).toBe(true);
    k.dispose();
  });
});
