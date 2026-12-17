// The count of some pictures as a Markdown table, a row a picture, in the evidence README’s columns
// (docs/superpowers/evidence/game-ui/README.md): the census’s own (scripts/lib/hud-census.mjs) and this lane’s five
// (counts.mjs). Pure, tested in table.test.mjs.
const pc = (v) => (v == null ? '–' : `${(v * 100).toFixed(1)}%`);
export const HEAD = ['state', 'cover', 'panels', 'words', 'caps', 'sizes', 'colours', 'min px', 'bare', 'anim', 'controls', 'small', 'nest', 'radii', 'borders', 'contrast', '<4.5', 'sheet', 'shows'];
export function tableOf(pictures) {
  const rows = pictures.map(({ state, frame, reduced, census: c, counts: k }) => [
    `${state}${frame != null ? ` t${frame}` : ''}${reduced ? ' reduced' : ''}`,
    pc(c.cover),
    c.panels,
    c.words,
    c.keyCaps,
    c.typeSizes.length,
    c.colours,
    c.smallestPx == null ? '–' : Math.round(c.smallestPx * 10) / 10,
    c.bareText.length,
    c.animating.length,
    k.controls.count,
    k.controls.under.length,
    k.nesting,
    k.frames.radii == null ? '–' : k.frames.radii.length,
    k.frames.borders == null ? '–' : k.frames.borders.length,
    k.contrast.lowest ?? '–',
    k.contrast.under,
    pc(k.sheet?.share),
    pc(k.sheet?.pictureShows),
  ]);
  return [HEAD, HEAD.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
}
