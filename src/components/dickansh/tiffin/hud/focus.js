import { useEffect } from 'react';

// A card's focus, as a dialog keeps it: taken as the card opens (its first
// action, `[data-first]`, else its first button), given back as it closes to
// what had it before, if that's still on the page and nothing else has
// taken it since. So a keyboard or a controller (../../games/PadNavigation.jsx)
// starts on the card's clear first action, and leaves it where it was.
//
// useCardFocus(ref) — `ref`: the card's element.

export function useCardFocus(ref) {
  useEffect(() => {
    const card = ref.current;
    if (!card) return undefined;
    const before = document.activeElement;
    const first = card.querySelector('[data-first]:not(:disabled)') ?? card.querySelector('button:not(:disabled)');
    first?.focus({ preventScroll: true });
    return () => {
      const now = document.activeElement;
      if (before?.isConnected && (!now || now === document.body || card.contains(now) || !now.isConnected)) before.focus?.({ preventScroll: true });
    };
  }, [ref]);
}
