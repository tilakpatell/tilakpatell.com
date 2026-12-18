// What scripts/combat-ui-shots.mjs is asked to do: its arguments in the house’s way (as capital-check.mjs reads
// them) and the names of what it writes. Pure, tested in plan.test.mjs.
//
//   parseArgs(argv, env) → { surfaces, sizes, quality, out, port, tag, serve, only }
//   sizeOf('1180x820t')  → { width, height, touch, name }: a size ending in `t` is a tablet by touch
//   shotName({ surface, n, state, size, quality, tag?, plate? }) → '<surface>/<nn>-<state>-<size>-<quality>[-<tag>][-plate].png'
//   tableOf(pictures) → the census of the report’s pictures as a Markdown table, the evidence README’s columns

// in the order they are shot, a module each under ./surfaces/ (the gunner, the capital ship’s stations, the galaxy,
// the flown capital, on foot, the menus and other worlds follow on claude/combat-ui-shots-2)
export const SURFACES = ['flight', 'flight-giveway']; // (flight-giveway: the flight screen's give-way in motion, piece 2's strips)

export function parseArgs(argv, env = {}) {
  const a = {};
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) a[argv[i].slice(2)] = argv[i + 1] === undefined || argv[i + 1].startsWith('--') ? true : argv[++i];
  const list = (v, d) => String(v ?? d).split(',').map((s) => s.trim()).filter(Boolean);
  const surfaces = list(a.surfaces, SURFACES.join(','));
  const unknown = surfaces.filter((s) => !SURFACES.includes(s));
  if (unknown.length) throw new Error(`no such surface: ${unknown.join(', ')} (there are ${SURFACES.join(', ')})`);
  const sizes = list(a.sizes, '1920x1080,1180x820t,820x1180t');
  sizes.forEach(sizeOf);
  return {
    surfaces,
    sizes,
    quality: list(a.quality, 'low'),
    // (on the owner's desktop the proof runner says where pictures go, OUT: what is written anywhere else is not collected)
    out: String(env.OUT ?? a.out ?? 'lab/combat-ui-shots'),
    port: Number(a.port ?? env.PORT ?? 5173),
    tag: a.tag && a.tag !== true ? String(a.tag) : null,
    // (a dev server of its own, hot reload off: one restarted under a run reloads its page)
    serve: a.serve === true || a.serve === 'true',
    // (shoot again only the states whose names start so; the others keep their numbers, so names match a full run)
    only: a.only && a.only !== true ? list(a.only, '') : [],
  };
}

export function sizeOf(s) {
  const m = /^(\d+)x(\d+)(t?)$/.exec(s);
  if (!m) throw new Error(`a size is <w>x<h>, with t on the end for a tablet by touch: ${s}`);
  return { width: Number(m[1]), height: Number(m[2]), touch: m[3] === 't', name: s };
}

export function shotName({ surface, n, state, size, quality, tag = null, plate = false }) {
  return `${surface}/${String(n).padStart(2, '0')}-${state}-${size}-${quality}${tag ? `-${tag}` : ''}${plate ? '-plate' : ''}.png`;
}

// the census of some pictures as a Markdown table, a row a picture, in the evidence README’s columns
const pc = (v) => `${(v * 100).toFixed(1)}%`;
export function tableOf(pictures) {
  const head = ['state', 'cover', 'mid', 'cells', 'panels', 'texts', 'words', 'caps', 'icons', 'sizes', 'faces', 'weights', 'colours', 'min px', '<11.2', 'bare', 'anim'];
  const rows = pictures.map(({ state, census: c }) => [state, pc(c.cover), pc(c.coverMiddle), c.cells.length, c.panels, c.textThings, c.words, c.keyCaps, c.icons, c.typeSizes.length, c.faces.length, c.weights.length, c.colours, c.smallestPx == null ? '–' : Math.round(c.smallestPx * 10) / 10, c.underFloor.length, c.bareText.length, c.animating.length]);
  return [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
}
