// The stations' measure, Part 2: everything each station draws, as data. Not pure (it reads public/ and src/); what
// it reads a file with is glbStats.mjs. Every model row is read from the file's own bytes; every count of code from
// the station's own source; the lists of what a station loads are its loaders', each with the line that builds the
// URL. `node scripts/stations-measure.mjs --assets` writes it as JSON.

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { glbStats, levelBytes } from './glbStats.mjs';

const U = 'src/components/universe';
const PL = `${U}/places`;
const HOMEM = 'public/models/universe/home';

// what each station draws in code: its source files (a folder takes every .js under it but tests)
const CODE = {
  'map bodies (the four on the spine; Home and Projects on #3268)': [`${U}/stations.js`, `${U}/kit.js`, `${U}/stationFinish.js`],
  'the hung bay (Experience, Résumé, Contact, Terminal)': [`${U}/homeBay.js`, `${U}/bayFx.js`],
  'Home and Projects’ hulls': [`${U}/homeHull.js`],
  Home: [`${PL}/home/home.js`, `${PL}/home/homeScene.js`, `${PL}/home/station/home/`, `${PL}/home/station/stage.js`, `${PL}/home/station/scene.js`],
  Projects: [`${PL}/home/projects.js`, `${PL}/home/projectsScene.js`, `${PL}/home/station/projects/`],
  'Home and Projects (shared: the built library)': ['src/lib/three/built/', `${PL}/home/station/worldSky.js`],
  Experience: [`${PL}/home/experience.js`, `${PL}/home/experienceScene.js`, `${PL}/home/experience/`],
  Résumé: [`${PL}/home/resume.js`, `${PL}/home/resumeScene.js`, `${PL}/home/resumeWay.js`],
  Contact: [`${PL}/home/contact.js`, `${PL}/home/contactScene.js`, `${PL}/home/contactDial.js`, `${PL}/home/contactPost.js`],
  Terminal: [`${PL}/home/terminal.js`, `${PL}/home/terminalScene.js`, `${PL}/home/terminalBreakers.js`, `${PL}/home/terminalRain.js`, `${PL}/home/terminalRainMat.js`],
  'the spine stations (shared: dress, lamps)': [`${PL}/homeDress.js`, `${PL}/homeLamps.js`, `${PL}/homeLights.js`],
  'generated stations (outside)': [`${PL}/stationPlans.js`, `${PL}/stationPlansCurve.js`, `${PL}/stationPlansWeathered.js`, `${PL}/stationParts.js`, `${PL}/stationHangars.js`, `${PL}/stationMeshes.js`, `${PL}/stationLook.js`, 'src/lib/three/hull/'],
  'generated stations (insides)': [`${PL}/interior.js`, `${PL}/insideBuild.js`, `${PL}/insideKit.js`, `${PL}/insideScene.js`, `${PL}/insideDress.js`, `${PL}/insideLight.js`, `${PL}/liftShaft.js`],
};

// what each station loads, as the stems of its models (a stem's cuts are `<stem>hq`, `<stem>lo`), and the line that
// builds the URL; `props` are homeThingsOf's pieces for that station, laid by homeDress.js
const LOADS = {
  Home: { why: `${PL}/home/homeScene.js:33 (url('home/bronze'))`, stems: ['home/bronze'] },
  Experience: { why: `${PL}/home/experienceScene.js:46 (experience/<piece>), dioramas.js, wings.js, docent.js`, dir: 'experience', only: /^(m-|radio|binder|boombox|scope|ecg|medbox|instrument|toolchest|microscope)/, props: true },
  Résumé: { why: `${PL}/homeDress.js:60 (homeUrl), resumeScene.js:385`, dir: 'resume', props: true },
  Contact: { why: `${PL}/home/contactScene.js:53-54`, dir: 'contact', props: true },
  Terminal: { why: `${PL}/home/terminalScene.js:33-35, terminalBreakers.js:19-20`, stems: ['terminal/kit', 'terminal/housing', 'terminal/desk', 'terminal/chiller', 'do/breaker'], props: true },
  'the hung bay (Experience, Résumé, Contact, Terminal)': { why: `${U}/homeBay.js:105,246,278`, stems: ['bay', 'door', 'beacon'] },
};

// shipped and never drawn: each traced from its loader (the line that would build its URL, and what it builds instead)
const NEVER = [
  { match: /^home\/(?!bronze)[a-z]+(hq|lo)?\.glb$/, why: `the Home station loads home/bronze alone (${PL}/home/homeScene.js:33); its furniture is built in code (src/lib/three/built/props.js)` },
  { match: /^experience\/(engine|spectrometer|headphones|desk)(hq|lo)?\.glb$/, why: `Experience loads experience/m-<piece> (${PL}/home/experience/dioramas.js:204,241,289)` },
  { match: /^handheld(hq|lo|hq\.lo)?\.glb$/, why: 'named only in src/lib/three/lighterCuts.js:24, by no loader' },
  { match: /^folk\/[a-z]+-idle\.glb$/, why: `${PL}/homeCast.js:82: Meshy’s own idle is never played` },
  { match: /index\.json$/, why: 'a generator’s index, fetched by no loader' },
];

const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)])) : []);
const filesOf = (root, entry) => (entry.endsWith('/') ? walk(join(root, entry)).filter((f) => f.endsWith('.js') && !/\.test\./.test(f)) : [join(root, entry)].filter(existsSync));

export function codeCounts(text) {
  const n = (re) => (text.match(re) ?? []).length;
  const by = (re) => {
    const out = {};
    for (const m of text.matchAll(re)) out[m[1]] = (out[m[1]] ?? 0) + 1;
    return out;
  };
  return {
    geometries: n(/new THREE\.\w*Geometry\(/g),
    builderCalls: n(/\.(box|bb|cyl|geo)\(/g),
    materials: by(/new THREE\.(Mesh\w*Material|ShaderMaterial|SpriteMaterial|PointsMaterial|LineBasicMaterial)\(/g),
    unlit: n(/MeshBasicMaterial\(/g),
    notToneMapped: n(/toneMapped:\s*false/g),
    emissive: n(/emissive(Intensity)?\s*[:=]/g),
    lights: by(/new THREE\.(\w+Light)\(/g),
    shadows: n(/castShadow\s*=\s*true|castShadow:\s*true/g),
    levelBranches: n(/(tier|level|quality)\s*===?\s*'(low|mid|high|ultra)'|\blow\s*\?|T\.small/g),
  };
}

export async function readAssets(root, { homeThingsOf, bodies }) {
  const pub = (p) => join(root, p);
  // code, a station
  const code = {};
  for (const [st, entries] of Object.entries(CODE)) {
    const files = entries.flatMap((e) => filesOf(root, e));
    const per = files.map((f) => ({ file: relative(root, f), ...codeCounts(readFileSync(f, 'utf8')) }));
    const total = per.reduce(
      (t, r) => {
        for (const k of ['geometries', 'builderCalls', 'unlit', 'notToneMapped', 'emissive', 'shadows', 'levelBranches']) t[k] += r[k];
        for (const k of ['materials', 'lights']) for (const [m, c] of Object.entries(r[k])) t[k][m] = (t[k][m] ?? 0) + c;
        return t;
      },
      { geometries: 0, builderCalls: 0, unlit: 0, notToneMapped: 0, emissive: 0, shadows: 0, levelBranches: 0, materials: {}, lights: {} },
    );
    code[st] = { total, files: per };
  }
  // models, a station: every cut's bytes, triangles, maps and channels
  const sizes = {};
  for (const f of walk(pub(HOMEM))) sizes[relative(pub(HOMEM), f)] = statSync(f).size;
  const modelRow = (rel) => {
    const path = pub(`${HOMEM}/${rel}`);
    if (!existsSync(path)) return null;
    const s = glbStats(readFileSync(path));
    return { file: `models/universe/home/${rel}`, bytes: sizes[rel], ...s };
  };
  const models = {};
  for (const [st, l] of Object.entries(LOADS)) {
    let stems = l.stems ? [...l.stems] : [];
    if (l.dir) stems.push(...[...new Set(Object.keys(sizes).filter((k) => k.startsWith(`${l.dir}/`) && k.endsWith('.glb')).map((k) => k.replace(/(hq|lo)?\.glb$/, '').replace(/hq$/, '')))].filter((s) => !l.only || l.only.test(s.split('/').pop())).filter((s) => !NEVER.some((n) => n.match.test(`${s}.glb`))));
    if (l.props) {
      const id = { Experience: 'experience', Résumé: 'resume', Contact: 'contact', Terminal: 'terminal' }[st];
      stems.push(...new Set(homeThingsOf(id).props.map((p) => p.piece)));
    }
    stems = [...new Set(stems)];
    const rows = stems.flatMap((s) => ['hq', '', 'lo'].map((c) => modelRow(`${s}${c}.glb`)).filter(Boolean));
    models[st] = { loader: l.why, stems, fetched: levelBytes(stems, sizes), rows };
  }
  // the generated insides' kit and pieces
  const inside = walk(pub('public/models/universe/inside')).map((f) => ({ file: relative(pub('public'), f), bytes: statSync(f).size, ...glbStats(readFileSync(f)) }));
  const insideSizes = Object.fromEntries(inside.map((r) => [r.file.split('/').pop(), r.bytes]));
  const fam = (f) => ['kit-' + f, `${f}-pad`, `${f}-stall`, `${f}-bar`];
  const insideFetched = Object.fromEntries(['own', 'rm', 'sw'].map((f) => [f, { highOrUltra: fam(f).reduce((n, s) => n + (insideSizes[`${s}.glb`] ?? 0), 0), midOrLow: fam(f).reduce((n, s) => n + (insideSizes[`${s}lo.glb`] ?? 0), 0) }]));
  // the generated stations' hull maps
  const hullMaps = walk(pub('public/textures/space/hull')).map((f) => ({ file: relative(pub('public'), f), bytes: statSync(f).size }));
  // shipped and never drawn
  const never = [];
  for (const [rel, bytes] of Object.entries(sizes)) {
    const n = NEVER.find((x) => x.match.test(rel));
    if (n) never.push({ file: `models/universe/home/${rel}`, bytes, why: n.why });
  }
  const derelict = pub('public/models/universe/props/derelict.lo.glb');
  if (existsSync(derelict)) never.push({ file: 'models/universe/props/derelict.lo.glb', bytes: statSync(derelict).size, why: 'named only in src/lib/three/lighterCuts.js:25; no derelict.glb and no loader' });
  for (const k of ['bush', 'connector', 'grass', 'planet', 'plant', 'ramp', 'stairs', 'mech_barbarathebee', 'mech_fernandotheflamingo', 'mech_finnthefrog', 'mech_raetheredpanda']) {
    const p = pub(`public/kit/space/${k}.glb`);
    if (existsSync(p)) never.push({ file: `kit/space/${k}.glb`, bytes: statSync(p).size, why: 'listed in kit/space/index.json; no loader builds its URL (homeCast.js loads astronaut_<id> alone; rickmorty/pack.js and expanse/flight/pack.js name others)' });
  }
  return {
    code,
    models,
    inside: { rows: inside, fetched: insideFetched, loader: `${PL}/insideDress.js:55 (kitUrl: the plain file on high and ultra, lo on mid and low)` },
    hullMaps: { rows: hullMaps, loader: 'src/lib/three/hull/materials.js:36-37 (1k on low, 2k on mid, 4k on high and ultra)' },
    bodies,
    never: { rows: never, bytes: never.reduce((n, r) => n + r.bytes, 0) },
  };
}
