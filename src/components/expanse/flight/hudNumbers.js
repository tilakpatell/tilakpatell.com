// The flight HUD's numbers past the speed and height, written by the page
// into the elements FlightHud holds (numbers through refs, not state: ten
// times a second, no render). Pure of React; tested with plain objects.
//
//   MODE_WORDS: what the tag says while the ship hovers or burns
//   climbText(m/s) → '+12', '−4' or '0'
//   orbitShare(alt, orbit) → 0…1: how far up toward where the air is left behind
//   paintHud(n, { climb, heading, mode, orbit, alt }): n holds the elements (any may be missing)

export const MODE_WORDS = { hover: 'Hover', burn: 'Burn' };

export function climbText(v) {
  const r = Math.round(Number(v) || 0);
  return r > 0 ? `+${r}` : r < 0 ? `−${-r}` : '0';
}

export const orbitShare = (alt, orbit) => (Number.isFinite(orbit) && orbit > 0 ? Math.min(1, Math.max(0, (Number(alt) || 0) / orbit)) : 0);

export function paintHud(n, e) {
  if (!n || !e) return;
  if (n.climb) n.climb.textContent = climbText(e.climb);
  if (n.heading && Number.isFinite(e.heading)) n.heading.textContent = String(e.heading).padStart(3, '0');
  if (n.mode) {
    const word = MODE_WORDS[e.mode] ?? '';
    n.mode.hidden = !word;
    n.mode.textContent = word;
    if (word) n.mode.dataset.mode = e.mode;
  }
  if (n.orbit) {
    const on = Number.isFinite(e.orbit);
    n.orbit.hidden = !on;
    if (on) {
      n.orbit.title = `Orbit at ${Math.round(e.orbit).toLocaleString('en-GB')} m up`;
      if (n.orbitBar) n.orbitBar.style.width = `${Math.round(orbitShare(e.alt, e.orbit) * 100)}%`;
    }
  }
}
