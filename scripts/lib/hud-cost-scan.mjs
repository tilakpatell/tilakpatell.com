// The fight's HUD, read as text for what can cost a frame: a list of smells by file and line, not a verdict
// (scripts/combat-ui-cost.mjs measures what they cost in a browser). Pure: it takes a file's text and gives back
// what it found; the script reads the files. Tested beside it.
//
// What it counts, by kind:
//   filter, backdrop-filter, mask, mix-blend-mode   each makes the browser draw the element apart and again
//   shadow-blur       a box- or text-shadow with a blur over 0 (the detail is the largest blur)
//   gradient          a linear, radial or conic gradient drawn (a ring or a wash)
//   will-change       a layer kept whether or not it moves
//   infinite-animation  an animation that never ends: it asks for a frame forever
//   zoom              the scale of a subtree, laid out again when it changes
//   fade              text or a mark faded below 0.55 (opacity, or a colour's alpha): the house rule dims by colour
// A vendor-prefixed twin of a declaration in the same rule (`-webkit-mask` beside `mask`) is left out, so a rule is
// counted once. In a component the same names are read in camel case, from inline styles and style writes.

// The fight's sheets and components, by part: the flight kit, the kit's cluster, the map's and the galaxy's HUD,
// the gunner's seat and the Star Destroyer's tour.
export const FILES = [
  {
    path: "src/runtime/hud/flight/flight.css",
    what: "the flight HUD: sight, strip, radar, thumbs",
  },
  { path: "src/runtime/hud/flight/quiet.css", what: "the flight HUD at rest" },
  {
    path: "src/runtime/hud/flight/FlightHud.jsx",
    what: "the flight HUD’s markup",
  },
  {
    path: "src/runtime/hud/flight/flightHud.js",
    what: "the flight HUD’s writes, a frame",
  },
  {
    path: "src/runtime/hud/flight/HeldButton.jsx",
    what: "a held touch button",
  },
  {
    path: "src/runtime/hud/cluster.css",
    what: "the kit’s cluster: vitals, arms, powers",
  },
  {
    path: "src/runtime/hud/hud.css",
    what: "the kit’s tokens and parts, every world’s",
  },
  { path: "src/runtime/hud/Cluster.jsx", what: "the kit’s cluster" },
  { path: "src/runtime/hud/Vitals.jsx", what: "the kit’s shields and hull" },
  { path: "src/runtime/hud/Arms.jsx", what: "the kit’s guns" },
  { path: "src/runtime/hud/Powers.jsx", what: "the kit’s power tiles" },
  { path: "src/runtime/hud/Abilities.jsx", what: "the kit’s abilities" },
  { path: "src/runtime/hud/Reticle.jsx", what: "the kit’s reticle" },
  { path: "src/components/universe/hud.css", what: "the map’s HUD" },
  { path: "src/components/universe/powers.css", what: "the map’s power bar" },
  {
    path: "src/components/universe/thumbs.css",
    what: "the map’s touch controls",
  },
  { path: "src/components/universe/shift.css", what: "the map’s HUD shift" },
  { path: "src/components/universe/skins.css", what: "the map’s HUD skins" },
  { path: "src/components/universe/PowerBar.jsx", what: "the map’s power bar" },
  {
    path: "src/components/universe/AttackSight.jsx",
    what: "the map’s attack sight",
  },
  { path: "src/components/universe/HudShift.jsx", what: "the map’s HUD shift" },
  { path: "src/components/galaxy/flight.css", what: "the galaxy’s flight HUD" },
  { path: "src/components/galaxy/warmap.css", what: "the galaxy’s war lines" },
  { path: "src/components/galaxy/WarHud.jsx", what: "the galaxy’s war HUD" },
  {
    path: "src/components/galaxy/StarfighterHud.jsx",
    what: "the galaxy’s starfighter HUD",
  },
  { path: "src/components/universe/ride/ride.css", what: "the gunner’s seat" },
  {
    path: "src/components/universe/ride/GunnerHud.jsx",
    what: "the gunner’s HUD",
  },
  { path: "src/runtime/imperial/tour.css", what: "the Star Destroyer’s tour" },
  { path: "src/runtime/imperial/Interior.jsx", what: "the tour’s stations" },
];

export const KINDS = [
  "filter",
  "backdrop-filter",
  "mask",
  "mix-blend-mode",
  "shadow-blur",
  "gradient",
  "will-change",
  "infinite-animation",
  "zoom",
  "fade",
];

const FADE_BELOW = 0.55;

// a 1-based line of an offset in a text
export const lineOf = (text, at) => {
  let n = 1;
  for (let i = 0; i < at && i < text.length; i++)
    if (text.charCodeAt(i) === 10) n++;
  return n;
};

// comments blanked to spaces, the newlines kept, so every offset still points at its line
const blank = (s) => s.replace(/[^\n]/g, " ");
const stripCss = (t) => t.replace(/\/\*[\s\S]*?\*\//g, blank);
const stripJs = (t) =>
  t
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(
      /(^|[^:'"`\\])\/\/[^\n]*/g,
      (m, p) => p + blank(m.slice(p.length)),
    );

const LENGTH = /^(-?\d*\.?\d+)(px|em|rem|vh|vw|%)?$/;
// the largest blur in a shadow list (the third length of each shadow), 0 when none is blurred
export const blurOf = (value) => {
  let most = 0;
  for (const one of value.split(/,(?![^(]*\))/)) {
    const lengths = one
      .replace(/\([^)]*\)/g, " ")
      .trim()
      .split(/\s+/)
      .filter((w) => LENGTH.test(w));
    if (lengths.length >= 3) most = Math.max(most, parseFloat(lengths[2]));
  }
  return most;
};
const blurText = (value) => {
  for (const one of value.split(/,(?![^(]*\))/)) {
    const lengths = one
      .replace(/\([^)]*\)/g, " ")
      .trim()
      .split(/\s+/)
      .filter((w) => LENGTH.test(w));
    if (lengths.length >= 3 && parseFloat(lengths[2]) === blurOf(value))
      return lengths[2];
  }
  return null;
};

// what fades a thing below the house's floor: an opacity under 0.55 and over 0, or a colour's alpha under it
export const fadeOf = (prop, value) => {
  const v = value.trim();
  if (prop === "opacity") {
    if (!/^\d*\.?\d+$/.test(v)) return null;
    const n = parseFloat(v);
    return n > 0 && n < FADE_BELOW ? `opacity ${n}` : null;
  }
  if (prop === "color") {
    let a = null;
    const comma = v.match(
      /^(?:rgba?|hsla?)\(\s*[^,)]+,[^,)]+,[^,)]+,\s*([\d.]+%?)\s*\)$/,
    );
    const slash = v.match(
      /^(?:rgba?|hsla?|oklch|oklab|lab|lch)\([^/)]*\/\s*([\d.]+%?)\s*\)$/,
    );
    const raw = comma?.[1] ?? slash?.[1];
    if (raw != null)
      a = raw.endsWith("%") ? parseFloat(raw) / 100 : parseFloat(raw);
    return a != null && a > 0 && a < FADE_BELOW
      ? `color alpha ${+a.toFixed(3)}`
      : null;
  }
  return null;
};

const kebab = (s) =>
  s
    .replace(/^(Webkit|Moz|ms)(?=[A-Z])/, (m) => `-${m.toLowerCase()}`)
    .replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const unprefixed = (p) => p.replace(/^-(webkit|moz|ms)-/, "");

// what one declaration costs, as findings without a place
const judge = (prop, value) => {
  const out = [];
  const p = unprefixed(prop);
  if (p === "filter" && value.trim() !== "none")
    out.push({ kind: "filter", detail: value.trim().slice(0, 60) });
  if (p === "backdrop-filter" && value.trim() !== "none")
    out.push({ kind: "backdrop-filter", detail: value.trim().slice(0, 60) });
  if ((p === "mask" || p === "mask-image") && value.trim() !== "none")
    out.push({ kind: "mask", detail: p });
  if (p === "mix-blend-mode" && value.trim() !== "normal")
    out.push({ kind: "mix-blend-mode", detail: value.trim() });
  if (
    (p === "box-shadow" || p === "text-shadow" || /^--.*shadow/.test(p)) &&
    blurOf(value) > 0
  )
    out.push({ kind: "shadow-blur", detail: blurText(value) });
  for (const g of value.matchAll(
    /\b(?:repeating-)?(linear|radial|conic)-gradient\(/g,
  ))
    out.push({ kind: "gradient", detail: g[0].slice(0, -1) });
  if (p === "will-change" && value.trim() !== "auto")
    out.push({ kind: "will-change", detail: value.trim() });
  if (
    (p === "animation" && /\binfinite\b/.test(value)) ||
    (p === "animation-iteration-count" && /\binfinite\b/.test(value))
  )
    out.push({ kind: "infinite-animation", detail: value.trim().slice(0, 60) });
  if (p === "zoom" && !/^(1|normal|100%)$/.test(value.trim()))
    out.push({ kind: "zoom", detail: value.trim() });
  const fade = fadeOf(p, value);
  if (fade) out.push({ kind: "fade", detail: fade });
  return out;
};

const scanCss = (path, text) => {
  const t = stripCss(text);
  const found = [];
  const blocks = []; // [start of the block's selector, offset of its '{']
  const seen = new Map(); // block → unprefixed props with an unprefixed declaration in it
  for (let i = 0; i < t.length; i++) if (t[i] === "{") blocks.push(i);
  const blockOf = (at) => {
    let b = -1;
    for (const o of blocks) if (o < at) b = o;
    return b;
  };
  const selectorOf = (b) => {
    if (b < 0) return "";
    const before = t.slice(0, b);
    const from =
      Math.max(
        before.lastIndexOf("}"),
        before.lastIndexOf("{"),
        before.lastIndexOf(";"),
      ) + 1;
    return before.slice(from).trim().replace(/\s+/g, " ");
  };
  const decls = [
    ...t.matchAll(
      /(?<=[{;\s])(-{0,2}[a-zA-Z][\w-]*)\s*:\s*([^;{}]+?)\s*(?=[;}])/g,
    ),
  ];
  for (const m of decls) {
    const b = blockOf(m.index);
    if (!/^-(webkit|moz|ms)-/.test(m[1])) {
      if (!seen.has(b)) seen.set(b, new Set());
      seen.get(b).add(m[1]);
    }
  }
  for (const m of decls) {
    const [, prop, value] = m;
    const b = blockOf(m.index);
    if (/^-(webkit|moz|ms)-/.test(prop) && seen.get(b)?.has(unprefixed(prop)))
      continue;
    for (const f of judge(prop.toLowerCase(), value))
      found.push({
        file: path,
        line: lineOf(t, m.index),
        selector: selectorOf(b),
        ...f,
      });
  }
  return found;
};

const JS_PROPS =
  "filter|backdropFilter|WebkitBackdropFilter|mask|maskImage|WebkitMask|WebkitMaskImage|mixBlendMode|boxShadow|textShadow|willChange|animation|animationIterationCount|zoom|opacity|color|background|backgroundImage";
const scanJs = (path, text) => {
  const t = stripJs(text);
  const found = [];
  const put = (at, prop, value) => {
    for (const f of judge(prop, value))
      found.push({ file: path, line: lineOf(t, at), selector: "", ...f });
  };
  // inline style objects: `prop: 'value'` or `prop: 0.3`, the prop one the scan reads (`items.filter(` is a call, not a key)
  for (const m of t.matchAll(
    new RegExp(
      `(?<![\\w.])(${JS_PROPS})\\s*:\\s*(?:(['"\`])([^'"\`]*)\\2|(\\d*\\.?\\d+)\\b)`,
      "g",
    ),
  ))
    put(m.index, kebab(m[1]), m[3] ?? m[4]);
  // writes: `.style.prop = '…'` and `.style.setProperty('prop', '…')`
  for (const m of t.matchAll(
    new RegExp(`\\.style\\.(${JS_PROPS})\\s*=\\s*(['"\`])([^'"\`]*)\\2`, "g"),
  ))
    put(m.index, kebab(m[1]), m[3]);
  for (const m of t.matchAll(
    /\.style\.setProperty\(\s*(['"`])([a-z-]+)\1\s*,\s*(['"`])([^'"`]*)\3/g,
  ))
    put(m.index, m[2], m[4]);
  return found.sort((a, b) => a.line - b.line);
};

// one file's findings
export const scanText = (path, text) =>
  /\.css$/.test(path) ? scanCss(path, text) : scanJs(path, text);

// every file's findings, with the totals by kind and by file
export const scan = (files) => {
  const findings = files.flatMap((f) => scanText(f.path, f.text));
  const byKind = {};
  const byFile = {};
  for (const f of findings) {
    byKind[f.kind] = (byKind[f.kind] ?? 0) + 1;
    (byFile[f.file] ??= {})[f.kind] = (byFile[f.file][f.kind] ?? 0) + 1;
  }
  return { findings, byKind, byFile };
};
