// The surface's mode menu (ModeMenu.jsx draws it): shut as you land, so a
// world comes down into free roam, and opened from the Menu's Change mode.
// (It used to open by itself once the title card was done; a world the
// engine plays lands in the engine, gameLevels.js, and has no menu here.)
//
// useModeMenu({ system }) → { open, setOpen, cards }

import { useMemo, useState } from 'react';
import { modesFor } from './modes';

export function useModeMenu({ system }) {
  const [open, setOpen] = useState(false);
  const cards = useMemo(() => modesFor(system), [system]);
  return { open, setOpen, cards };
}
