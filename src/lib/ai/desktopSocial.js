// A world supplies its reachable speaker. Capture the initiating gesture at
// its source so a short click between game frames is still delivered once.
const IDLE = Object.freeze({ target: null, action: null, owns: false });
const KEYS = { Digit1: 'talk', Digit2: 'greet', Digit3: 'challenge' };
const CONTROLS = 'input, textarea, select, button, a[href], [contenteditable="true"], [aria-modal="true"], [data-pad-menu]';
export const desktopSocialHint = locked => locked
  ? '1 or click: Talk · 2 or wheel up: Greet · 3 or wheel down: Challenge'
  : 'Hold left Alt or the right mouse button to focus';

export function createDesktopSocial() {
  let candidate = null;
  let eligible = false;
  let target = null;
  let owner = '';
  let actions = [];
  let suppressClick = false;
  let leftHeld = false;
  let suppressMenu = false;
  let wheelAt = -Infinity;
  function reset() {
    target = null;
    owner = '';
    actions = [];
    candidate = null;
    eligible = false;
    wheelAt = -Infinity;
    suppressClick = false;
    leftHeld = false;
    suppressMenu = false;
  }
  const consume = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  return {
    get held() { return Boolean(owner); },
    get pending() { return actions.length > 0; },
    reset,
    step(id, available = true) {
      candidate = id ?? null;
      eligible = available;
      if (!eligible || (target !== null && target !== candidate)) {
        target = null;
        actions = [];
        if (!eligible) owner = '';
      }
      if (target === null) return IDLE;
      const action = actions.shift() ?? null;
      const choice = { target, action, owns: Boolean(owner) || action !== null };
      if (!owner && !actions.length) target = null;
      return choice.owns ? choice : IDLE;
    },
    attach(win, candidateAtPress) {
      // Outside a browser (a test’s bare window) there is nothing to listen to.
      if (typeof win?.addEventListener !== 'function' || !win.document) return reset;
      const doc = win.document;
      const removers = [];
      const listen = (node, type, handler) => {
        node.addEventListener(type, handler, { capture: true, passive: false });
        removers.push(() => node.removeEventListener(type, handler, true));
      };
      function begin(e, source) {
        if (owner || !eligible || doc.hidden || !doc.hasFocus() || e.target?.closest?.(CONTROLS)) return;
        const id = candidateAtPress ? candidateAtPress() : candidate;
        if (id == null) return;
        candidate = target = id;
        owner = source;
        actions = [];
        wheelAt = -Infinity;
        consume(e);
      }
      function queue(e, action) {
        if (!owner || e.target?.closest?.(CONTROLS)) return false;
        consume(e);
        if (target !== null && !e.repeat && actions.length < 4) actions.push(action);
        return true;
      }
      listen(win, 'keydown', e => {
        if (e.ctrlKey || e.metaKey) return;
        if (e.code === 'AltLeft' && !e.repeat) begin(e, 'key');
        else if (KEYS[e.code]) queue(e, KEYS[e.code]);
      });
      listen(win, 'keyup', e => {
        if (owner === 'key' && e.code === 'AltLeft') { owner = ''; consume(e); }
      });
      listen(win, 'pointerdown', e => {
        if (e.pointerType === 'touch') return;
        if (e.button === 2) {
          suppressMenu = false;
          begin(e, 'mouse');
          suppressMenu = owner === 'mouse';
        } else if (e.button === 0) leftHeld = suppressClick = queue(e, 'talk');
      });
      // Browsers emit mousedown/up rather than another pointerdown/up when
      // a second button changes on a mouse that is already pressed.
      listen(win, 'mousedown', e => {
        if (e.button === 0 && owner === 'mouse' && !leftHeld) leftHeld = suppressClick = queue(e, 'talk');
      });
      const up = e => {
        if (e.button === 2 && owner === 'mouse') { owner = ''; consume(e); }
        else if (e.button === 0) {
          leftHeld = false;
          if (suppressClick) consume(e);
        }
      };
      listen(win, 'pointerup', up);
      listen(win, 'mouseup', up);
      listen(win, 'click', e => {
        if (e.button === 0 && suppressClick) { suppressClick = false; consume(e); }
      });
      listen(win, 'contextmenu', e => {
        if (suppressMenu) { suppressMenu = false; consume(e); }
      });
      listen(win, 'wheel', e => {
        if (!owner || !e.deltaY || e.ctrlKey || e.target?.closest?.(CONTROLS)) return;
        const now = e.timeStamp;
        if (now - wheelAt > 160) queue(e, e.deltaY < 0 ? 'greet' : 'challenge');
        else consume(e);
        wheelAt = now;
      });
      listen(win, 'blur', reset);
      listen(win, 'pointercancel', reset);
      listen(doc, 'visibilitychange', reset);
      return () => { removers.forEach(remove => remove()); reset(); };
    },
  };
}
