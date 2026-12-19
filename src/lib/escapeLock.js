// Single-press Escape under pointer lock (docs/superpowers/specs/2026-12-17-game-ux-and-ui-design.md, §4.3):
// when a browser holds pointer lock, the user’s first Escape only releases the
// pointer and never dispatches a keydown event to page code. These pure rules
// distinguish an unasked pointer-lock release (the browser’s Escape) from a
// programmatic release by the app, and decide whether the pause or world menu
// should open in that same single press.

/**
 * True when a held pointer lock ended without the app asking for it while the
 * page is visible (the browser’s own Escape under pointer lock).
 */
export function isUnaskedLockLoss({ was = false, locked = false, asked = false, hidden = false } = {}) {
  return Boolean(was) && !locked && !asked && !hidden;
}

/**
 * True when an unasked pointer-lock release should open the world or pause
 * menu in the same single Escape press.
 */
export function shouldOpenOnLockLoss({ enabled = true, open = false, otherDialog = false, busy = false, hidden = false, typing = false } = {}) {
  return Boolean(enabled) && !open && !otherDialog && !busy && !hidden && !typing;
}

/**
 * Pure state machine tracking pointer-lock transitions so programmatic
 * releases never trigger an Escape open, while a browser Escape release opens
 * the menu once when allowed.
 */
export function createEscapeLock({ onEscape = () => {}, isAllowed = () => true } = {}) {
  let current = null;
  let asked = false;
  let lost = null;

  return {
    onChange(next, { hidden = false } = {}) {
      const now = next ?? null;
      if (now) {
        current = now;
        asked = false;
        lost = null;
        return false;
      }
      if (!current) return false;
      const prev = current;
      const unasked = isUnaskedLockLoss({ was: true, locked: false, asked, hidden: Boolean(hidden) });
      current = null;
      asked = false;
      lost = unasked ? prev : null;
      if (unasked && isAllowed(prev)) {
        onEscape(prev);
        return true;
      }
      return false;
    },
    markProgrammatic() {
      if (current) asked = true;
    },
    held() {
      return current;
    },
    lastLost() {
      return lost;
    },
    reset() {
      current = null;
      asked = false;
      lost = null;
    },
  };
}
