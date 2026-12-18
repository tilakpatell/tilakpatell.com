// Which of the stations' models a station's loader can name (scripts/lib/station-files.test.mjs holds the
// repository to it: a model under public/models/universe/home/ that no loader names is shipped and never drawn).
// Pure: source text in, names out. The tracing, from the space stations' measure (#3326): a model is drawn only
// if a line builds its URL, `/models/universe/home/<folder>/${…}`, and the stations say a name that fills it
// (`homeUrl(piece)` with `prop('case', …)`, `ctx.model('experience/m-radar', …)`, `own('brakk')`). A grep of
// basenames is no evidence: `table`, `engine` and `tree` are everywhere. It is a guard, not a proof: a name one
// station says can pair with another's prefix (Résumé's 'desk' with Experience's `experience/${…}`), so a file it
// passes may still be undrawn; one it fails is named by no loader at all.
//
//   ROOT_DIR, SOURCES: the stations' models, and the source that loads them
//   stemOf(file, files) → the model a file is a cut of (`hq`, `lo`, `hq.lo` before .glb), where that model is there
//   namedIn(texts) → Set of stems (folder/name, no cut) the sources can name: every URL prefix they build (and every
//     relative path built from a piece, `resume/${piece}`) × every name they say, with a prefix's own name (`terminal/kit${…}`) and its `-walk` clips (`${id}-walk`)
//   unnamed(stems, named, kept) → { unnamed, keptButNamed, keptButGone }
//   KEPT: the models no loader on main names that stay, each with the station that names it: the owner's stations
//     being brought onto the kit from their own branches. The list only shrinks.

export const ROOT_DIR = 'public/models/universe/home';
export const SOURCES = ['src/components/universe/places/', 'src/components/universe/homeBay.js'];

const CUT = /(hq\.lo|hq|lo)$/;
export function stemOf(file, files) {
  const bare = file.replace(/\.glb$/, '');
  const cut = bare.replace(CUT, '');
  return cut !== bare && files.includes(`${cut}.glb`) ? cut : bare;
}

const HOME = '/models/universe/home';
export function namedIn(texts) {
  const prefixes = new Set();
  const stems = new Set();
  const names = new Set();
  let walks = false;
  for (const t of texts) {
    // `${HOME}/<folders>/${…}`: a prefix; `${HOME}/<folders>/<name>${…}`: a stem of its own
    for (const m of t.matchAll(/\/models\/universe\/home\/((?:[a-z0-9-]+\/)*)([a-z0-9-]*)\$\{/g)) (m[2] ? stems.add(`${m[1]}${m[2]}`) : prefixes.add(m[1]));
    // a constant holding a folder, `'/models/universe/home/folk'`, used as `${OWN}/${id}`
    for (const m of t.matchAll(/['"`]\/models\/universe\/home\/((?:[a-z0-9-]+\/)*[a-z0-9-]+)['"`]/g)) prefixes.add(`${m[1]}/`);
    // a path under the folder, built from a piece: `experience/${pl.piece}`, `resume/${piece}` (handed to homeUrl)
    for (const m of t.matchAll(/`((?:[a-z0-9-]+\/)+)\$\{/g)) if (!m[1].startsWith('models/')) prefixes.add(m[1]);
    if (/\$\{\w+\}-walk/.test(t)) walks = true;
    for (const m of t.matchAll(/['"]([a-z][a-z0-9-]*(?:\/[a-z0-9-]+)*)['"]/g)) names.add(m[1]);
  }
  prefixes.add(''); // (homeUrl's: `${HOME}/${piece}`, which the first match finds too, and is here for a source without it)
  const out = new Set(stems);
  for (const p of prefixes)
    for (const n of names) {
      out.add(`${p}${n}`);
      if (walks) out.add(`${p}${n}-walk`);
    }
  void HOME;
  return out;
}

export function unnamed(stems, named, kept) {
  const isKept = (s) => kept.some((k) => s === k.match || (k.match.endsWith('/') && s.startsWith(k.match)));
  return {
    unnamed: stems.filter((s) => !named.has(s) && !isKept(s)).sort(),
    keptButNamed: stems.filter((s) => named.has(s) && isKept(s)).sort(),
    keptButGone: kept.filter((k) => !stems.some((s) => s === k.match || (k.match.endsWith('/') && s.startsWith(k.match)))).map((k) => k.match),
  };
}

const HANGAR = 'the Home station on origin/claude/hangar-source (its homeScene.js loads home/home/${piece}; its home.js places it)';
export const KEPT = Object.freeze([
  ...['backbar', 'barrel', 'bench', 'console', 'crown', 'fern', 'flowers', 'lamp', 'lounger', 'palm', 'plant', 'planter', 'rocks', 'shrub', 'sidetable', 'stool', 'table', 'telescope', 'tree'].map((p) => ({ match: `home/${p}`, why: HANGAR })),
  { match: 'handheld', why: 'the Projects station on origin/claude/hangar-source (its projectsScene.js loads home/handheld)' },
  ...['binder', 'boombox', 'ecg', 'instrument', 'm-desk', 'm-engine', 'm-headphones', 'm-rack', 'm-radar', 'm-spectrometer', 'medbox', 'microscope', 'radio', 'scope', 'toolchest'].map((p) => ({
    match: `experience/${p}`,
    why: "Experience's dioramas: taken out of the old hall by #3333, to stand again in his rooms on the kit",
  })),
]);
