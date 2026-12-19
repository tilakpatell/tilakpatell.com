/* global window */
// Sheet 7 of the game UI audit: the calm screen's parts (src/runtime/hud/calm/), drawn by their own code on their
// preview page (scripts/preview/game-ui-calm/index.html), never reachable by a visitor: every part alone, and the
// frames' own screens rebuilt from the parts. Two skins (`xwing`, `falcon`), by the hand of the run: keys; a controller
// once by each family; a tablet by touch, both ways up. Each screen is held to §3.11's lines for the calm screen, a talk
// and a wheel held, read off the page (window.__calm.count); a line over its budget is noted.
//
//   run(ctx): the surface's states, in the plan's order (scripts/lib/game-ui/plan.mjs, `calm`)
//   LINES: §3.11's lines, summed for each screen;  budget(view, count, { touch, wide }) → the lines over (pure)

export const VIEWS = ['parts', 'rest', 'prompt', 'worst', 'refused', 'door', 'talk', 'wheel', 'lesson'];
export const SKINS = ['xwing', 'falcon'];
const FAMILIES = { keys: ['keys'], pad: ['letters', 'shapes', 'diamond'], touch: ['touch'] };

// §3.11, at 1920 × 1080 with keys or a controller: at rest 1.5%, 6 words, 1 cap (the way out's, while it is taught);
// a prompt 2.5% and 7 words and 2 caps more; news 3% and 18 words and a cap more; a voice two lines (24 words) more;
// a talk 3%, the voice's two lines and four answers (their caps let off); a wheel a word a gesture, its cover its own;
// a lesson the prompt's shape, two caps for a control of two keys (A21), the way out's cap given way (A25). Words a
// visitor reads; a cap's letters and a figure are counted apart (A2)
const REST = { cover: 0.015, words: 6, caps: 1 };
const PROMPT = { cover: 0.025, words: REST.words + 7, caps: REST.caps + 2 };
export const LINES = Object.freeze({
  rest: REST,
  prompt: PROMPT,
  refused: PROMPT,
  door: PROMPT,
  lesson: { ...PROMPT, caps: 2 },
  worst: { cover: 0.03, words: PROMPT.words + 18 + 24, caps: PROMPT.caps + 1 },
  talk: { cover: 0.03, words: REST.words + 24 + 4 * 6, caps: REST.caps + 4 },
  wheel: { cover: null, words: REST.words + 8, caps: REST.caps },
});

export function budget(view, c, { touch = false, wide = true } = {}) {
  const over = [];
  const most = (what, v, n) => n != null && v > n && over.push(`${what} ${v} > ${n}`);
  if (view === 'parts') return touch && c.leastHit != null && c.leastHit < 44 ? [`least hit ${c.leastHit} < 44`] : [];
  const line = LINES[view];
  if (!line) throw new Error(`no calm view ${view}`);
  most('panels', c.panels, 0);
  most('sizes', c.sizes, 2);
  most('colour roles', c.colours, 4);
  // (the cover, words and caps are §3.11's at 1920 × 1080; a tablet's are held by touch's own lines)
  if (wide && !touch) {
    most('cover', c.cover, line.cover);
    most('words', c.words, line.words);
    most('caps', c.caps, line.caps);
  }
  if (touch) {
    most('caps by touch', c.caps, 0);
    most('controls on the picture', c.controls, 8);
    if (c.leastHit != null && c.leastHit < 44) over.push(`least hit ${c.leastHit} < 44`);
  }
  return over;
}

export async function run(ctx) {
  const families = FAMILIES[ctx.hands] ?? ['keys'];
  const { width, height } = ctx.view;
  for (const view of VIEWS)
    for (const skin of SKINS)
      for (const hand of families) {
        const state = `${view}-${skin}${families.length > 1 ? `-${hand}` : ''}`;
        if (!ctx.want(state)) continue;
        await ctx.open(`/scripts/preview/game-ui-calm/index.html?view=${view}&skin=${skin}&hand=${hand}&size=${width}x${height}`, { wait: () => Boolean(window.__calm) });
        const count = await ctx.page().evaluate(() => window.__calm.count);
        const over = budget(view, count, { touch: hand === 'touch', wide: width >= 1920 });
        if (over.length) ctx.note(`${state}: over §3.11: ${over.join('; ')}`);
        await ctx.shot(state, () => window.__calm);
        await ctx.closeAll();
      }
}
