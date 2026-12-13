// The fan themes' faces, loaded the first time something wears them (the
// theme in force: ThemeProvider.jsx; a skin of the universe's HUD:
// universe/HudShift.jsx). Out of ThemeProvider.jsx so both can ask.
//
// loadThemeFonts(id) → nothing; a theme with no faces of its own, or none, asks nothing

// Fan themes bring their own type (see the end of styles/extras.css, and the
// Caribbean’s and Middle-earth’s own sheets beside it). The fonts load the
// first time their theme is on, not before.
const both = (...loaders) => () => Promise.all(loaders.map((l) => l()));
// (News Cycle on the house's vertical metrics, so its words sit in the
// middle of a button as Archivo's do: src/lib/faces/news-cycle.css)
const newsCycle = () => import('../lib/faces/news-cycle.css');
const cinzel = both(
  () => import('@fontsource/cinzel/600.css'),
  () => import('@fontsource/cinzel/700.css'),
  () => import('@fontsource/cinzel-decorative/700.css'),
);
const pirate = () => import('../components/caribbean/fonts.css');
const orbitron = both(
  () => import('@fontsource/orbitron/600.css'),
  () => import('@fontsource/orbitron/800.css'),
);
const THEME_FONTS = {
  jedi: newsCycle,
  sith: newsCycle,
  stark: () => import('@fontsource/bebas-neue/400.css'),
  dunder: both(
    () => import('@fontsource/courier-prime/400.css'),
    () => import('@fontsource/courier-prime/700.css'),
  ),
  arcade: () => import('@fontsource/press-start-2p/400.css'),
  raga: () => import('@fontsource/yatra-one/400.css'),
  tortuga: pirate,
  pearl: pirate,
  dutchman: pirate,
  shire: cinzel,
  mordor: cinzel,
  optimus: orbitron,
  megatron: orbitron,
  bumblebee: orbitron,
  shockwave: orbitron,
  soundwave: orbitron,
  portal: () => import('../lib/faces/luckiest-guy.css'),
  morty: () => import('../lib/faces/luckiest-guy.css'),
  summer: () => import('../lib/faces/luckiest-guy.css'),
  beth: () => import('../lib/faces/luckiest-guy.css'),
};

export function loadThemeFonts(id) {
  if (id) THEME_FONTS[id]?.().catch(() => {});
}
