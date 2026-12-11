// A sheet over a station's walk (StallDialog.jsx, HomeCard.jsx): a modal, as
// the party's is: focus in and kept in, Esc, a controller's B and the close
// button shut it, focus back to the page; with a controller the D-pad goes
// along its buttons and A presses one (padFocus.js), its focus shown while it
// does (data-hands="pad"). No frame of its own, the frames being the
// runtime's: a controller is looked at every PAD_POLL ms.
//
//   useSheet(sheet, onClose, first?) → hold   sheet: a ref to the sheet; first: the selector focused
//     as it opens (its first button where nothing matches); hold: the scrim's onKeyDown (a key
//     pressed in it goes no further: the walk under it listens on the window)
//   focusables(el) → what Tab and the D-pad go along

import { useEffect } from 'react';
import { edges, readPad } from '../../games/pad';
import { focusBack, wrapFocus } from '../../../lib/focus';
import { createPadRest } from '../../../lib/padRest';
import { createSocialFocus } from '../../../lib/ai/socialFocus';
import { HELD, padStep, stepIn } from './padFocus';

const PAD_POLL = 50; // (a press is longer, as the scene's own poll has it)

export const focusables = (el) => [...el.querySelectorAll('button, a[href], input, [tabindex]')].filter((x) => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length > 0);

const hold = (e) => {
  if (!e.metaKey && !e.ctrlKey && !e.altKey) e.stopPropagation();
};

export function useSheet(sheet, onClose, first = null) {
  useEffect(() => {
    const was = document.activeElement;
    const ownsFocus = () => {
      if (!sheet.current || document.hidden || !document.hasFocus()) return false;
      const modals = [...document.querySelectorAll('[aria-modal="true"], dialog[open]')];
      return modals.findLast((el) => el.getClientRects().length) === sheet.current;
    };
    const into = setTimeout(() => ((first && sheet.current?.querySelector(first)) ?? sheet.current?.querySelector('button'))?.focus({ preventScroll: true }), 0);
    const onKey = (e) => {
      if (!ownsFocus()) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== 'Tab' || !sheet.current) return;
      const next = wrapFocus(focusables(sheet.current), document.activeElement, e.shiftKey);
      if (!next) return;
      e.preventDefault();
      next.focus();
    };
    window.addEventListener('keydown', onKey, true);
    // (a controller: B shuts it, the D-pad goes along its buttons, A presses the one in focus; each from up to
    // down, and none held as it opened, padFocus.js's HELD: the press that opened it was X)
    let before = HELD;
    const afterRest = createPadRest();
    const focus = createSocialFocus();
    const reset = () => {
      afterRest(null, true);
      focus.reset();
      sheet.current?.removeAttribute('data-addressing');
      before = HELD;
    };
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset);
    const poll = setInterval(() => {
      const pad = readPad();
      const now = afterRest(pad, pad && !ownsFocus());
      const e = edges(now, before);
      before = now;
      const el = sheet.current;
      const actor = el?.querySelector('[data-sheet-actor]');
      const social = focus.step(now, actor?.dataset.sheetActor);
      if (actor) {
        if (pad && el.dataset.socialPad !== pad.family) el.dataset.socialPad = pad.family;
        if (!pad) delete el.dataset.socialPad;
        el.toggleAttribute('data-addressing', social.target !== null);
      }
      if (e.b) onClose();
      else if (social.owns) {
        if (social.action) actor?.querySelector(`[data-sheet-verb="${social.action}"]`)?.click();
      }
      else if (el && (padStep(e) || e.a)) {
        el.dataset.hands = 'pad';
        const list = focusables(el);
        const at = stepIn(list.length, list.indexOf(document.activeElement), padStep(e));
        if (padStep(e) && at >= 0) list[at].focus({ preventScroll: false });
        else if (e.a && el.contains(document.activeElement)) document.activeElement.click();
      }
    }, PAD_POLL);
    return () => {
      clearTimeout(into);
      clearInterval(poll);
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', reset);
      window.removeEventListener('keydown', onKey, true);
      focusBack(was, () => null);
    };
  }, [sheet, onClose, first]);
  return hold;
}
