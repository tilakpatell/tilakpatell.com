// What the nav lets go of, first to last, when its contents won't fit the
// bar: the ⌘K hint (the search button stays), LinkedIn and GitHub (they're in
// the footer and the menu), the colour's name (its dot stays), the words on
// the view switch but the one you're in, Terminal, Music, the links themselves
// (into the menu, as on a phone), and last the view switch's last word (its
// icons stay), then the back arrow a world's switch leads with (a 360 px
// phone's bar has no room for it), and last of all nothing goes: 'snug' draws
// what stays closer together (the name a size down, less padding; index.css's
// .nav-bar[data-fit~='snug']). The Résumé button and the view switch's icons are never among
// them. `fit` is how many it has let go.
export const DROPS = ['kbd', 'social', 'colorName', 'viewLabel', 'terminal', 'music', 'links', 'viewActive', 'viewBack', 'snug'];

export const dropped = (fit, item) => {
  const at = DROPS.indexOf(item);
  return at >= 0 && at < fit;
};

export const nextFit = (fit, overflowing) => (overflowing && fit < DROPS.length ? fit + 1 : fit);

// Where a new colour starts the fit: null to do nothing, else the fit to
// measure on from. `before` and `now` are the width of what is in the bar
// (at this fit) under the last colour and this one; `held` is the fit that
// held for this colour at this bar width before, if it has been on (a scroll
// passes through the same few colours again and again). With none held: the
// same width changes nothing; a wider one measures on from this fit (each
// fit under it overflowed with less); a narrower one starts over from all,
// since it may let something back.
export const refitFrom = (fit, { before, now, held }) => {
  if (held !== undefined) return held === fit ? null : held;
  if (before === now) return null;
  return now > before ? fit : 0;
};
