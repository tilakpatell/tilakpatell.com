// The bodies a crew member may walk in, best first, so a figure whose file
// does not arrive is never the faceless mannequin (the live site, 2026-12-15:
// the game's crew bodies live in the asset bucket alone, and Han and Chewie
// walked as the built figure where they 404ed). Their own body first; else
// the site's committed figure of them (Meshy's Luke and Han); else a trooper
// of their side in the light cut the site always carries (the Rebel's). A
// figure that is built in code by design has only its own (Artoo was, until
// 16 December 2026: he is the game's astromech now, his built droid footScene.js's
// last resort).
//
//   SITE_FIGURES: by crew id, the committed model of them
//   STAND_IN: the cast kind a crew member of the galaxy is stood in by
//   bodyTries(spec, castSpec) → [{ spec, as: null | 'site' | 'trooper' }]: the specs to try, in order
//   triedLine(spec, as, url) → the console's line for a body that did not arrive
//
// Pure: castSpec is handed in (footFigures.js's), so the order is tested apart from any loading.

export const SITE_FIGURES = Object.freeze({ luke: '/models/galaxy/crew/luke.glb', han: '/models/galaxy/crew/han.glb' });
export const STAND_IN = 'rebel';

export function bodyTries(spec, castSpec = () => null) {
  if (!spec) return [];
  const tries = [{ spec, as: null }];
  if (spec.src?.built) return tries;
  const site = SITE_FIGURES[spec.id];
  if (site && site !== spec.src?.url) tries.push({ spec: { ...spec, src: { url: site }, rig: undefined, pack: null, ownRig: null, cuts: undefined }, as: 'site' });
  // (only a body on the game's rig is from the bucket; the site's own models, Walt's, Jesse's and the cast's, are committed)
  if (spec.rig === 'walrus') {
    const row = castSpec(STAND_IN);
    if (row) tries.push({ spec: { ...spec, ...row, id: spec.id, name: spec.name, gun: spec.gun, bolt: spec.bolt }, as: 'trooper' });
  }
  return tries;
}

export const triedLine = (spec, as, url) => `[on foot] ${spec?.name ?? spec?.id ?? 'A crew member'}’s body did not arrive (${url ?? 'no file'}): ${as === 'site' ? 'walking in the site’s own figure of them' : as === 'trooper' ? 'stood in by a trooper' : 'tried the next'}.`;
