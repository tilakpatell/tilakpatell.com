// Motion: Reduced, the site’s own, in every stylesheet. The visitor can ask
// for less motion two ways: the system’s setting, which a stylesheet hears
// as `@media (prefers-reduced-motion: reduce)`, and the site’s (Settings,
// Motion: Reduced), which puts html[data-motion='reduced'] on the page. The
// code hears both (src/lib/hooks’s prefersReducedMotion); a stylesheet heard
// only the first, so with the site’s setting chosen a toast or a title that
// comes and goes, cut short by the house rule in src/index.css, ended on its
// faded-out last frame and was never seen, where the system’s setting showed
// it still. This step, the last in postcss.config.js, puts a copy of every
// rule in a reduced-motion block straight after the block, under the site’s
// setting, so the one rule written serves both.
//
//   @media (prefers-reduced-motion: reduce) { .hud-toast { animation: none; } }
//   html[data-motion='reduced'] .hud-toast { animation: none; }
//
// A rule already under the setting isn’t copied; keyframes stay where they
// are (a name is the page’s, wherever it’s written). Tested beside this file.

const ON = "[data-motion='reduced']";
const QUERY = /^\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)$/i;

// A selector under the setting: a selector that starts at the root joins it
// (html[data-mode='dark'] .x is html[data-motion='reduced'][data-mode='dark'] .x),
// any other is inside it. null for one that already names the setting.
export function underSiteSetting(selector) {
  const s = selector.trim();
  if (s.includes('data-motion')) return null;
  const root = /^(html|:root)(?=$|[\s.#[:>+~])/.exec(s);
  if (root) return root[1] + ON + s.slice(root[1].length);
  return `html${ON} ${s}`;
}

// a node of the block, copied under the setting (null: nothing to copy)
function copy(node) {
  if (node.type === 'rule') {
    const selectors = node.selectors.map(underSiteSetting).filter(Boolean);
    return selectors.length ? node.clone({ selectors }) : null;
  }
  if (node.type === 'atrule' && !/keyframes$/i.test(node.name) && node.nodes) {
    const kids = node.nodes.map(copy).filter(Boolean);
    if (!kids.length) return null;
    const out = node.clone({ nodes: [] });
    out.append(kids);
    return out;
  }
  return null;
}

export default function reducedMotion() {
  return {
    postcssPlugin: 'tp-reduced-motion',
    OnceExit(root) {
      const blocks = [];
      root.walkAtRules('media', (at) => {
        if (QUERY.test(at.params.trim())) blocks.push(at);
      });
      for (const at of blocks) {
        const kids = (at.nodes ?? []).map(copy).filter(Boolean);
        if (kids.length) at.after(kids);
      }
    },
  };
}
reducedMotion.postcss = true;
