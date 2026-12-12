// The deflector’s say on the screen, and the presses that raise it, through
// a great portal’s crossing (crossingBolts.js fires, crossingFire.js
// decides): a line low over the overlay while a bolt is on its way (“Space or
// click to deflect”, “Tap to deflect” on a touch screen), a word as each
// lands (“Deflected!”, “Deflected! ×3” for three in a row, “Shields
// holding”) and the count turned.
//
// A press is Space, or a click or a tap anywhere, while the line shows; Space
// is the crossing’s alone then (the page under it, held for the overlay’s
// word, is not told), a click or a tap goes on to the page as ever. Made
// only once there’s something to say, and taken away with the overlay.
//
// deflectInput({ look, press, doc, win }) → { set(state), dispose() }
//   `press()` → whether it raised the deflector; `state` crossingBolts.js’s

const SAY = 750; // ms a landed bolt’s word shows

export function deflectInput({ look, press, doc = typeof document === 'undefined' ? null : document, win = typeof window === 'undefined' ? null : window }) {
  if (!doc || !win) return { set() {}, dispose() {} };
  let el = null;
  let line = null;
  let tally = null;
  let open = false;
  let said = -1;
  let shown = '';
  let streak = 0; // (bolts turned in a row, as last said)
  const coarse = Boolean(win.matchMedia?.('(pointer: coarse)')?.matches);

  const make = () => {
    el = doc.createElement('div');
    el.className = 'hyperspace-deflect';
    el.dataset.look = look;
    el.setAttribute('aria-hidden', 'true');
    line = doc.createElement('span');
    line.className = 'hyperspace-deflect-line';
    tally = doc.createElement('span');
    tally.className = 'hyperspace-deflect-tally';
    el.append(line, tally);
    doc.body.appendChild(el);
  };
  const ask = () => {
    if (coarse) line.textContent = 'Tap to deflect';
    else {
      line.textContent = '';
      const key = doc.createElement('kbd');
      key.className = 'kbd';
      key.dataset.size = 'sm'; // (the house cap's quiet size: it sits in a line of text)
      key.textContent = 'Space';
      line.append(key, ' or click to deflect');
    }
  };
  const say = (what) => {
    if (what === shown) return;
    shown = what;
    el.dataset.state = what;
    if (what === 'ready') ask();
    else line.textContent = what === 'turned' ? (streak > 1 ? `Deflected! ×${streak}` : 'Deflected!') : 'Shields holding';
  };

  const onKey = (e) => {
    if (!open || e.code !== 'Space' || e.repeat) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    press();
  };
  const onPoint = () => {
    if (open) press();
  };
  win.addEventListener('keydown', onKey, { capture: true });
  win.addEventListener('pointerdown', onPoint, { capture: true, passive: true });

  return {
    set(state) {
      open = state?.prompt === 'ready';
      const fresh = state && state.last && state.lastAt !== said && state.lastAt >= 0;
      if (fresh) said = state.lastAt;
      const landed = state?.last && (state.s - state.lastAt) * 1000 < SAY ? state.last : null;
      const what = landed ?? (open ? 'ready' : null);
      if (!what) {
        if (el && !('gone' in el.dataset)) el.dataset.gone = '';
        return;
      }
      if (!el) make();
      delete el.dataset.gone;
      // (bolts turned in a row: a new one says it again)
      if ((state.streak ?? 0) !== streak && what === 'turned') {
        streak = state.streak ?? 0;
        shown = '';
      }
      say(what);
      const n = state.turned ?? 0;
      const text = n ? `${n} turned` : '';
      if (tally.textContent !== text) tally.textContent = text;
    },
    dispose() {
      win.removeEventListener('keydown', onKey, { capture: true });
      win.removeEventListener('pointerdown', onPoint, { capture: true });
      el?.remove();
      el = null;
    },
  };
}
