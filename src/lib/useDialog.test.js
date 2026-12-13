import { describe, expect, it, vi } from 'vitest';
import { covered, dialogStack } from './useDialog';

// a window and a document just big enough for the stack
const room = () => {
  const listeners = { keydown: new Set(), focusin: new Set() };
  const on = (type, fn) => listeners[type].add(fn);
  const off = (type, fn) => listeners[type].delete(fn);
  const body = { isConnected: true, focus() {} };
  const doc = { documentElement: { style: { overflow: 'auto' } }, body, activeElement: body, addEventListener: on, removeEventListener: off };
  const win = { addEventListener: on, removeEventListener: off };
  const press = (key, shiftKey = false, mods = {}) => {
    const e = { key, shiftKey, ...mods, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };
    for (const fn of [...listeners.keydown]) fn(e);
    return e;
  };
  const focusIn = (target) => {
    doc.activeElement = target;
    for (const fn of [...listeners.focusin]) fn({ target });
  };
  return { win, doc, press, focusIn, listeners };
};

// a focusable thing, and a dialog holding some
const thing = (doc, name) => {
  const t = { name, isConnected: true, disabled: false, offsetParent: {} };
  t.focus = vi.fn(() => {
    doc.activeElement = t;
  });
  return t;
};
const box = (items) => ({ contains: (x) => items.includes(x), querySelectorAll: () => items });

describe('the dialogs’ stack', () => {
  it('closes the topmost only on Escape, and keeps the page’s Escape from seeing it', () => {
    const { win, doc, press } = room();
    const s = dialogStack(win, doc);
    const under = s.push({ el: () => box([]), modal: true, lock: true, onClose: vi.fn() });
    const over = s.push({ el: () => box([]), modal: true, lock: true, onClose: vi.fn() });
    const e = press('Escape');
    expect(over.onClose).toHaveBeenCalledOnce();
    expect(under.onClose).not.toHaveBeenCalled();
    expect(e.stopImmediatePropagation).toHaveBeenCalled();
    s.remove(over);
    press('Escape');
    expect(under.onClose).toHaveBeenCalledOnce();
  });

  it('counts the scroll lock, so closing out of order lets go only with the last', () => {
    const { win, doc } = room();
    const s = dialogStack(win, doc);
    const a = s.push({ el: () => null, modal: true, lock: true });
    const b = s.push({ el: () => null, modal: true, lock: true });
    expect(doc.documentElement.style.overflow).toBe('hidden');
    s.remove(a);
    expect(doc.documentElement.style.overflow).toBe('hidden');
    s.remove(b);
    expect(doc.documentElement.style.overflow).toBe('auto');
    expect(s.locks()).toBe(0);
  });

  it('keeps Tab inside a modal dialog, round from the last to the first', () => {
    const { win, doc, press } = room();
    const s = dialogStack(win, doc);
    const [first, last] = [thing(doc, 'first'), thing(doc, 'last')];
    s.push({ el: () => box([first, last]), modal: true });
    doc.activeElement = last;
    expect(press('Tab').preventDefault).toHaveBeenCalled();
    expect(first.focus).toHaveBeenCalled();
    press('Tab', true);
    expect(last.focus).toHaveBeenCalledOnce();
  });

  it('gives focus back to the opener when focus was in the dialog or lost', () => {
    const { win, doc } = room();
    const s = dialogStack(win, doc);
    const opener = thing(doc, 'opener');
    const inside = thing(doc, 'inside');
    const d = s.push({ el: () => box([inside]), modal: true, opener });
    doc.activeElement = doc.body;
    s.remove(d);
    expect(opener.focus).toHaveBeenCalledOnce();
  });

  it('closes a popover when focus moves out of it, and leaves focus where it went', () => {
    const { win, doc, focusIn, listeners } = room();
    const s = dialogStack(win, doc);
    const opener = thing(doc, 'dot');
    const inside = thing(doc, 'option');
    const away = thing(doc, 'next link');
    const pop = s.push({ el: () => box([opener, inside]), modal: false, opener, onClose: vi.fn() });
    focusIn(inside);
    expect(pop.onClose).not.toHaveBeenCalled();
    focusIn(away);
    expect(pop.onClose).toHaveBeenCalledOnce();
    s.remove(pop);
    expect(opener.focus).not.toHaveBeenCalled();
    expect(doc.documentElement.style.overflow).toBe('auto');
    expect(listeners.keydown.size + listeners.focusin.size).toBe(0);
  });

  it('says whether a modal one is up', () => {
    const { win, doc } = room();
    const s = dialogStack(win, doc);
    const pop = s.push({ el: () => null, modal: false });
    expect(s.modalOpen()).toBe(false);
    const d = s.push({ el: () => null, modal: true });
    expect(s.modalOpen()).toBe(true);
    s.remove(d);
    s.remove(pop);
    expect(s.top()).toBe(null);
  });

  it('says the page is covered by a modal on the stack, one with its own keys, or the phone menu', () => {
    const { win, doc } = room();
    const s = dialogStack(win, doc);
    const page = (modal, menu) => ({ ...doc, documentElement: { dataset: menu ? { menu: '' } : {} }, querySelector: () => (modal ? {} : null) });
    expect(covered(page(false, false), s)).toBe(false);
    expect(covered(page(true, false), s)).toBe(true);
    expect(covered(page(false, true), s)).toBe(true);
    const d = s.push({ el: () => null, modal: true });
    expect(covered(page(false, false), s)).toBe(true);
    s.remove(d);
    s.push({ el: () => null, modal: false });
    expect(covered(page(false, false), s)).toBe(false);
  });

  it('keeps the palette’s key from the page under a modal dialog, but not from the palette itself', () => {
    const { win, doc, press } = room();
    const s = dialogStack(win, doc);
    const settings = s.push({ el: () => null, modal: true, onClose: vi.fn() });
    const held = press('k', false, { ctrlKey: true });
    expect(held.stopImmediatePropagation).toHaveBeenCalled();
    expect(settings.onClose).not.toHaveBeenCalled();
    expect(press('k').stopImmediatePropagation).not.toHaveBeenCalled(); // (a plain k is typing)
    const palette = s.push({ el: () => null, modal: true, paletteKey: true, onClose: vi.fn() });
    expect(press('k', false, { metaKey: true }).stopImmediatePropagation).not.toHaveBeenCalled();
    s.remove(palette);
    s.remove(settings);
  });

  it('tells whoever listens as dialogs open and close', () => {
    const { win, doc } = room();
    const s = dialogStack(win, doc);
    const heard = vi.fn();
    const off = s.subscribe(heard);
    const d = s.push({ el: () => null, modal: true });
    s.remove(d);
    expect(heard).toHaveBeenCalledTimes(2);
    off();
    s.remove(s.push({ el: () => null, modal: true }));
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
