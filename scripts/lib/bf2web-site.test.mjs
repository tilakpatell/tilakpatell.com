import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { CONTRACT, ENCODINGS, RETIRED_KEPT, SHARED_UI, adopted, compressible, contractProblems, encodingsOf, floorNeeds, hookProblems, levelProblems, missingFiles, newest, programNeeds, removable, rulebookProblems, staged, uiDataFor, uploadPlan } from './bf2web-site.mjs';
import BOOK from '../../src/data/bf2017/modes.json' with { type: 'json' };

const sha = (c) => c.repeat(64);
const entry = (path, bytes = 10, s = sha('a')) => ({ path, role: 'retail-derived', bytes, sha256: s });
const manifest = (extra = [], over = {}) => ({
  schema: CONTRACT.schema,
  created: '2026-10-28T09:09:08.569Z',
  routes: { '/export/': {}, '/ui-data/': {}, '/profile/': {} },
  entries: [...CONTRACT.files.map((f) => entry(f)), ...extra],
  ...over,
});
const WORLD_PLAY = "window.__playFlow = flow; flow.sessions.push(record); s.endReason = reason; const setState = state => { document.body.className = 'play-' + state; }; if (action === 'quit') end();";

describe('a bf2-web build against the site’s contract', () => {
  it('takes a build that keeps to it', () => {
    expect(contractProblems(manifest())).toEqual([]);
    expect(hookProblems(WORLD_PLAY)).toEqual([]);
  });

  it('names what a build broke, so a person looks at that change and not every build', () => {
    expect(contractProblems(manifest([], { schema: 'bf2-play-site/2' }))[0]).toMatch(/schema "bf2-play-site\/2"/);
    expect(contractProblems(manifest([], { routes: { '/export/': {}, '/assets/': {} } }))).toEqual(['a root the Worker doesn’t serve: /assets/']);
    expect(contractProblems({ ...manifest(), entries: manifest().entries.filter((e) => e.path !== 'ui/main.js') })).toEqual(['missing ui/main.js']);
    expect(contractProblems(manifest([entry('../secret'), entry('a//b'), { path: 'x', bytes: -1, sha256: 'no' }]))).toEqual([
      'an unsafe path: "../secret"',
      'an unsafe path: "a//b"',
      'no size: x',
      'no sha256: x',
    ]);
    expect(contractProblems(null)).toEqual(['no manifest']);
    expect(hookProblems(WORLD_PLAY.replace('endReason', 'reason'))).toEqual(['the play page no longer has a session’s endReason']);
    expect(hookProblems('')).toEqual(['no runtime/world-play.mjs']);
  });

  it('holds an upload to every file its manifest lists, at its size', () => {
    const m = manifest();
    const listed = [{ key: 'sites/b/manifest.json', size: 1 }, ...m.entries.map((e) => ({ key: `sites/b/${e.path}`, size: e.bytes }))];
    expect(missingFiles(m, 'sites/b/', listed)).toEqual([]);
    expect(missingFiles(m, 'sites/b/', listed.slice(0, -1))).toEqual(['not uploaded: runtime/world-play.mjs']);
    expect(missingFiles(m, 'sites/b/', listed.slice(1).map((f, i) => (i === 0 ? { ...f, size: 3 } : f)))).toEqual(['manifest.json not uploaded', 'index.html: 3 bytes, the manifest says 10']);
  });

  it('asks for the front end’s nine rulebooks', () => {
    const all = CONTRACT.rulebooks.map((r) => ({ key: `library/ui/frontend/${r}`, size: 1 }));
    expect(rulebookProblems(all)).toEqual([]);
    expect(rulebookProblems(all.filter((f) => !f.key.endsWith('fonts.json')))).toEqual(['rulebook missing: fonts.json']);
  });

  it('serves a build’s own rulebooks when it carries all nine, else the shared ones', () => {
    const own = CONTRACT.rulebooks.map((r) => ({ key: `sites/b/ui-data/${r}`, size: 1 }));
    const shared = CONTRACT.rulebooks.map((r) => ({ key: `${SHARED_UI}${r}`, size: 1 }));
    expect(uiDataFor('b', own, [])).toEqual({ uiData: 'sites/b/ui-data/', problems: [] });
    expect(uiDataFor('b', own.slice(1), shared)).toEqual({ uiData: SHARED_UI, problems: [] });
    expect(uiDataFor('b', [], shared.slice(1)).problems).toEqual(['rulebook missing: screens.json']);
  });
});

describe('which build the site plays', () => {
  const at = (id, created, problems = []) => ({ id, created, problems });

  it('takes the newest good build newer than the one it plays, and none when nothing is newer', () => {
    const current = { id: 'main-0000000a', created: '2026-10-28T09:00:00Z' };
    const cs = [at('main-0000000a', '2026-10-28T09:00:00Z'), at('main-0000000b', '2026-10-29T09:00:00Z'), at('main-0000000c', '2026-10-30T09:00:00Z', ['missing ui/main.js'])];
    expect(newest(cs, current)).toBe('main-0000000b');
    expect(newest([at('main-0000000a', '2026-10-28T09:00:00Z'), at('main-000000ff', '2026-10-27T09:00:00Z')], current)).toBeNull();
    expect(newest(cs, null)).toBe('main-0000000b');
  });

  it('takes only a build of bf2-web’s main on its own, never a branch’s or a worktree’s', () => {
    const current = { id: 'main-da7a51b3', created: '2026-10-28T09:09:08Z' };
    // (2026-10-28: the desktop's round-1030 worktree build, uploaded beside main's, was adopted until this)
    expect(newest([at('r1030-306142c9', '2026-10-28T15:15:35Z')], current)).toBeNull();
    expect(newest([at('r1030-306142c9', '2026-10-28T15:15:35Z'), at('main-f675e260', '2026-10-28T14:00:00Z')], current)).toBe('main-f675e260');
  });

  it('names the build in play.json with its size, keeping the rest', () => {
    const play = { _about: 'x', build: 'main-a', site: 'sites/main-a/', export: 'web/', uiData: 'library/ui/frontend/', exportAllow: ['fonts/'], mb: 1 };
    const m = manifest([entry('big', 2_000_000_000)]);
    expect(adopted(play, 'main-b', m)).toEqual({ ...play, build: 'main-b', site: 'sites/main-b/', mb: 2000,
      retainedBuilds: { 'main-a': { site: play.site, export: play.export, uiData: play.uiData, exportAllow: play.exportAllow } } });
    expect(adopted(play, 'main-b', m, 'sites/main-b/ui-data/').uiData).toBe('sites/main-b/ui-data/');
    expect(adopted(play, 'main-b', m, undefined, { features: [], limits: { maxBindGroups: 4 } }).needs).toEqual({ features: [], limits: { maxBindGroups: 4 } });
    // (the levels it plays, its play-config.json's; a build that sends none keeps the ones play.json had)
    expect(adopted(play, 'main-b', m, undefined, null, ['Hoth_01', 'Endor_01']).levels).toEqual(['Hoth_01', 'Endor_01']);
    expect(adopted({ ...play, levels: ['Hoth_01'] }, 'main-b', m).levels).toEqual(['Hoth_01']);
  });

  it('takes a build only when its levels are a galaxy world’s ground, so the engine stays on the worlds it plays', () => {
    // (hoth-a82a3be8's play-config.json, 2026-10-29: levels Hoth_01, modes SkirmishOnslaught)
    expect(levelProblems({ levels: ['Hoth_01'], modes: ['SkirmishOnslaught'] }, BOOK.worlds)).toEqual([]);
    expect(levelProblems({ levels: ['Hoth_01', 'Crait_01'] }, BOOK.worlds)).toEqual([]);
    expect(levelProblems({ levels: ['Crait_01'] }, BOOK.worlds)).toEqual(['its levels are no galaxy world’s ground: Crait_01']);
    expect(levelProblems({ levels: [] }, BOOK.worlds)).toEqual(['play-config.json lists no levels']);
    expect(levelProblems({}, BOOK.worlds)).toEqual(['play-config.json lists no levels']);
    expect(levelProblems(null, BOOK.worlds)).toEqual(['play-config.json lists no levels']);
  });

  it('keeps the exact published roots of the one build it replaced, across adoption and rollback, without nesting histories', () => {
    const a = { build: 'a', site: 'sites/a/', uiData: 'sites/a/ui-data/', export: 'export-a/', exportAllow: ['fonts/'] };
    const m = manifest([]);
    const b = adopted(a, 'b', m, 'sites/b/ui-data/');
    expect(Object.keys(b.retainedBuilds)).toEqual(['a']);
    expect(b.retainedBuilds.a.uiData).toBe('sites/a/ui-data/');
    expect(b).not.toHaveProperty('retiredBuilds');
    const c = adopted(b, 'c', m, 'sites/c/ui-data/');
    expect(Object.keys(c.retainedBuilds)).toEqual(['b']);
    expect(c.retainedBuilds.b.uiData).toBe('sites/b/ui-data/');
    expect(c.retainedBuilds.b).not.toHaveProperty('retainedBuilds');
    expect(c.retiredBuilds).toEqual(['a']);
    // (the same build adopted again lets nothing go)
    expect(adopted(c, 'c', m, c.uiData)).toEqual(c);
    const rollback = adopted(c, 'b', m, 'sites/b/ui-data/');
    expect(Object.keys(rollback.retainedBuilds)).toEqual(['c']);
    expect(rollback.retainedBuilds.c.uiData).toBe('sites/c/ui-data/');
    expect(rollback.retiredBuilds).toEqual(['a']);
    expect(adopted({ ...a, build: null }, 'b', m).retainedBuilds).toEqual({});
  });

  it('lets go the staged builds of the adopted round and before, keeps a later one and one with no round in its name', () => {
    const at = (id) => ({ site: `sites/${id}/`, uiData: `sites/${id}/ui-data/`, export: 'web/', exportAllow: [] });
    const play = { build: 'r1084-aaaaaaaa', ...at('r1084-aaaaaaaa'), stagedBuilds: Object.fromEntries(['r999-00000009', 'r1085-bbbbbbbb', 'r1085-cccccccc', 'r1086-dddddddd', 'hoth-eeeeeeee'].map((id) => [id, at(id)])) };
    const next = adopted(play, 'r1085-cccccccc', manifest([]));
    expect(Object.keys(next.stagedBuilds)).toEqual(['r1086-dddddddd', 'hoth-eeeeeeee']);
    expect(next.retiredBuilds).toEqual(['r999-00000009', 'r1085-bbbbbbbb']);
    // (going back a round keeps what was staged after it)
    expect(Object.keys(adopted(next, 'r1084-aaaaaaaa', manifest([])).stagedBuilds)).toEqual(['r1086-dddddddd', 'hoth-eeeeeeee']);
  });

  it('takes a build back out of the retired list when it is staged or adopted again, and keeps the list short', () => {
    const play = { build: 'b', site: 'sites/b/', uiData: 'sites/b/ui-data/', export: 'web/', exportAllow: [], retiredBuilds: ['a', 'z'] };
    expect(staged(play, 'a').retiredBuilds).toEqual(['z']);
    expect(adopted(play, 'a', manifest([])).retiredBuilds).toEqual(['z']);
    expect(staged({ ...play, retiredBuilds: ['a'] }, 'a')).not.toHaveProperty('retiredBuilds');
    let p = play;
    for (let i = 0; i < 40; i++) p = adopted(p, `n${i}`, manifest([]));
    expect(p.retiredBuilds).toHaveLength(RETIRED_KEPT);
    expect(p.retiredBuilds.at(-1)).toBe('n37');
  });

  it('stages a pre-uploaded build by name without moving the build, and promotes it on adoption', () => {
    const a = { build: 'a', site: 'sites/a/', uiData: 'sites/a/ui-data/', export: 'web/', exportAllow: ['fonts/'], retainedBuilds: { z: { site: 'sites/z/' } } };
    const s = staged(staged(a, 'b', 'sites/b/ui-data/'), 'c', 'sites/c/ui-data/');
    expect(s.build).toBe('a');
    expect(s.site).toBe('sites/a/');
    expect(s.retainedBuilds).toEqual(a.retainedBuilds);
    expect(s.stagedBuilds).toEqual({
      b: { site: 'sites/b/', export: 'web/', uiData: 'sites/b/ui-data/', exportAllow: ['fonts/'] },
      c: { site: 'sites/c/', export: 'web/', uiData: 'sites/c/ui-data/', exportAllow: ['fonts/'] },
    });
    expect(a).not.toHaveProperty('stagedBuilds');
    // (the current build is never staged)
    expect(staged(a, 'a')).toBe(a);
    const promoted = adopted(s, 'b', manifest([]), 'sites/b/ui-data/');
    expect(promoted.build).toBe('b');
    expect(Object.keys(promoted.stagedBuilds)).toEqual(['c']);
    expect(Object.keys(promoted.retainedBuilds)).toEqual(['a']);
    expect(promoted.retainedBuilds.a.uiData).toBe('sites/a/ui-data/');
    expect(promoted.retiredBuilds).toEqual(['z']);
  });
});

describe('which builds’ files may be deleted', () => {
  const at = (id) => ({ site: `sites/${id}/`, uiData: `sites/${id}/ui-data/`, export: 'web/' });
  const play = { build: 'live', ...at('live'), retainedBuilds: { last: at('last') }, stagedBuilds: { next: at('next') }, retiredBuilds: ['old', 'older'] };

  it('are the retired ones, and never one the site still serves', () => {
    expect(removable(play)).toEqual(['old', 'older']);
    expect(removable({ ...play, retiredBuilds: ['live', 'last', 'next', 'old'] })).toEqual(['old']);
    expect(removable({ ...play, retiredBuilds: undefined })).toEqual([]);
    // (a served build whose rulebooks or export are read from a retired one's folder keeps that folder)
    expect(removable({ ...play, uiData: 'sites/old/ui-data/' })).toEqual(['older']);
    expect(removable({ ...play, retainedBuilds: { last: { ...at('last'), export: 'sites/older/export/' } } })).toEqual(['old']);
  });

  it('refuses a name that is not one build’s folder, and a config that names no live build', () => {
    expect(removable({ ...play, retiredBuilds: ['', '.', '..', 'a/b', '../web', 'old/', null, 'old'] })).toEqual(['old']);
    expect(removable({ ...play, build: null })).toEqual([]);
  });
});

describe('what a build asks of the visitor’s GPU', () => {
  const tex = (group, binding) => ({ group, binding, layout: { texture: { sampleType: 'float', viewDimension: '2d' } } });
  const smp = (group, binding) => ({ group, binding, layout: { sampler: { type: 'filtering' } } });
  const ubo = (group, binding) => ({ group, binding, layout: { buffer: { type: 'uniform' } } });

  it('counts each stage’s bindings against WebGPU’s per-stage limits, and the groups a layout spans', () => {
    // (Hoth's worst material: 23 textures in its pixel stage, over the default 16, so a GPU that allows 16 never makes its pipeline)
    const material = { vertex: { bindings: [ubo(0, 0)] }, pixel: { wgsl: 'fn main() {}', bindings: [ubo(0, 1), ...Array.from({ length: 23 }, (_, i) => tex(1, i)), smp(2, 0), smp(2, 1)] } };
    const { limits, features } = programNeeds([material]);
    expect(limits).toMatchObject({ maxSampledTexturesPerShaderStage: 23, maxSamplersPerShaderStage: 2, maxUniformBuffersPerShaderStage: 1, maxBindGroups: 3 });
    expect(features).toEqual([]);
  });

  it('asks for dual-source blending when a material blends so, and counts only the programs the build draws', () => {
    const dual = { name: 'material/dual', vertex: { bindings: [] }, pixel: { wgsl: 'enable dual_source_blending;\nfn main() {}', bindings: [] } };
    const wide = { name: 'material/unused', vertex: { bindings: [] }, pixel: { wgsl: '', bindings: Array.from({ length: 30 }, (_, i) => tex(0, i)) } };
    expect(programNeeds([dual, wide]).limits.maxSampledTexturesPerShaderStage).toBe(30);
    const { limits, features } = programNeeds([dual, wide], new Set(['material/dual']));
    expect(features).toEqual(['dual-source-blending']);
    expect(limits.maxSampledTexturesPerShaderStage).toBe(0);
  });
});

describe('the brotli copies', () => {
  it('are made for the binary files Cloudflare sends as they are, not what it compresses on its own or a tiny file', () => {
    const typeOf = (p) => (/\.(wasm|json|js)$/.test(p) ? 'application/wasm' : 'application/octet-stream');
    const m = manifest([entry('scene-t-1.pixels', 22_000_000), entry('scene-r-0.res', 53_000_000), entry('tiny.dbx', 600)]);
    expect(compressible(m, typeOf).map((e) => e.path)).toEqual(['scene-t-1.pixels', 'scene-r-0.res']);
  });

  it('are listed in encodings.json by path, with their sizes', () => {
    expect(encodingsOf(new Map([['b.res', 2], ['a.pixels', 9]]), 9)).toEqual({ schema: ENCODINGS, quality: 9, br: { 'a.pixels': 9, 'b.res': 2 } });
  });
});

describe('uploading a build', () => {
  const prefix = 'sites/n/', previousPrefix = 'sites/o/';
  const movedPlan = (next, old, listed = []) => uploadPlan({entries: next}, {prefix, previous: {entries: old}, previousPrefix, previousExisting: listed});

  it('copies moved exact bytes only after the previous remote object size is confirmed', () => {
    const bytes = Buffer.from([0, 17, 34, 128, 255]), digest = createHash('sha256').update(bytes).digest('hex');
    const next = entry('scene-cloudy/scene-t-591.pixels', bytes.length, digest), old = entry('scene-t-581.pixels', bytes.length, digest);
    expect(movedPlan([next], [old], [{key: previousPrefix + old.path, size: bytes.length}])).toEqual([
      {action: 'copy', key: prefix + next.path, from: previousPrefix + old.path, path: next.path, replaceMetadata: true},
      {action: 'put', key: prefix + 'manifest.json', path: 'manifest.json'},
    ]);
  });

  it('refuses moved copies with a different hash, manifest size, extension, or remote size', () => {
    const next = entry('new.pixels', 5, sha('b'));
    for (const [old, remoteSize] of [
      [entry('old.pixels', 5, sha('c')), 5], [entry('old.pixels', 6, sha('b')), 6],
      [entry('old.res', 5, sha('b')), 5], [entry('old.pixels', 5, sha('b')), 4],
    ]) expect(movedPlan([next], [old], [{key: previousPrefix + old.path, size: remoteSize}])[0])
      .toEqual({action: 'put', key: prefix + next.path, path: next.path});
  });

  it('does not trust an absent remote source, another build prefix, or an unsafe manifest path', () => {
    const next = entry('new.pixels', 5, sha('b')), old = entry('old.pixels', 5, sha('b'));
    for (const listed of [[], [{key: 'sites/other/old.pixels', size: 5}]])
      expect(movedPlan([next], [old], listed)[0].action).toBe('put');
    const unsafe = entry('../old.pixels', 5, sha('b'));
    expect(movedPlan([next], [unsafe], [{key: previousPrefix + unsafe.path, size: 5}])[0].action).toBe('put');
  });

  it('chooses the lexically first eligible source regardless of manifest or inventory order', () => {
    const next = entry('new.pixels', 5, sha('b')), old = ['z.pixels', 'a.pixels', '0-missing.pixels'].map(p => entry(p, 5, sha('b')));
    const listed = old.slice(0, 2).map(e => ({key: previousPrefix + e.path, size: e.bytes}));
    expect(movedPlan([next], old, listed)[0].from).toBe(previousPrefix + 'a.pixels');
    expect(movedPlan([next], [...old].reverse(), [...listed].reverse())).toEqual(movedPlan([next], old, listed));
  });

  it('keeps target skips and same-path copies ahead of moved copies without changing their metadata', () => {
    const next = entry('new.pixels', 5, sha('b')), old = [entry('a.pixels', 5, sha('b')), next];
    const options = {prefix, previousPrefix, previous: {entries: old}, previousExisting: old.map(e => ({key: previousPrefix + e.path, size: e.bytes}))};
    expect(uploadPlan({entries: [next]}, {...options, existing: [{key: prefix + next.path, size: 5, sha256: sha('b')}]})[0]).toEqual({action: 'skip', key: prefix + next.path});
    expect(uploadPlan({entries: [next]}, {...options, existing: [{key: prefix + next.path, size: 4}]})[0]).toEqual({action: 'copy', key: prefix + next.path, from: previousPrefix + next.path, path: next.path, replaceMetadata: true});
    expect(uploadPlan({entries: [next]}, {prefix, previousPrefix, previous: {entries: [next]}})[0]).toEqual({action: 'copy', key: prefix + next.path, from: previousPrefix + next.path, path: next.path, replaceMetadata: true});
  });

  it('skips a key already there only when its recorded sha256 matches the manifest, not on its size alone', () => {
    // 13 Nov 2026: a rebuilt site uploaded under a build id already used kept the old bytes of every same-size key.
    const m = manifest([entry('cooked-programs.json', 7, sha('c'))]), key = 'sites/n/cooked-programs.json';
    const at = (existing) => uploadPlan(m, { prefix: 'sites/n/', existing }).find((p) => p.key === key);
    expect(at([{ key, size: 7, sha256: sha('c') }])).toEqual({ action: 'skip', key });
    expect(at([{ key, size: 7, sha256: sha('d') }])).toEqual({ action: 'put', key, path: 'cooked-programs.json' });
    expect(at([{ key, size: 7 }])).toEqual({ action: 'put', key, path: 'cooked-programs.json' });
    expect(at([{ key, size: 7, sha256: null }])).toEqual({ action: 'put', key, path: 'cooked-programs.json' });
    expect(at([{ key, size: 6, sha256: sha('c') }])).toEqual({ action: 'put', key, path: 'cooked-programs.json' });
    const bad = manifest([{ ...entry('x.bin', 3, ''), sha256: undefined }]);
    expect(uploadPlan(bad, { prefix: 'sites/n/', existing: [{ key: 'sites/n/x.bin', size: 3, sha256: undefined }] }).find((p) => p.key === 'sites/n/x.bin').action).toBe('put');
  });

  it('copies what the last build has byte for byte, skips what is up already, puts the rest and the manifest last', () => {
    const m = manifest([entry('scene.res', 5, sha('b')), entry('new.res', 6, sha('c'))]);
    const previous = manifest([entry('scene.res', 5, sha('b')), entry('new.res', 6, sha('d'))]);
    const plan = uploadPlan(m, { prefix: 'sites/n/', previous, previousPrefix: 'sites/o/', existing: [{ key: 'sites/n/index.html', size: 10, sha256: sha('a') }] });
    expect(plan.find((p) => p.key === 'sites/n/index.html')).toEqual({ action: 'skip', key: 'sites/n/index.html' });
    expect(plan.find((p) => p.key === 'sites/n/scene.res')).toEqual({ action: 'copy', key: 'sites/n/scene.res', from: 'sites/o/scene.res', path: 'scene.res', replaceMetadata: true });
    expect(plan.find((p) => p.key === 'sites/n/new.res')).toEqual({ action: 'put', key: 'sites/n/new.res', path: 'new.res' });
    expect(plan.at(-1)).toEqual({ action: 'put', key: 'sites/n/manifest.json', path: 'manifest.json' });
    expect(uploadPlan(m, { prefix: 'sites/n/' }).filter((p) => p.action === 'put')).toHaveLength(m.entries.length + 1);
  });

});

describe('a build that sends its own floor', () => {
  it('is held to its page’s floor: its features, its limits with requires over them, the textures it packs capped', () => {
    const floor = { features: ['texture-compression-bc'], limits: { maxTextureDimension2D: 8192, maxBufferSize: 268435456 } };
    const requires = { maxBindGroups: 4, maxSampledTexturesPerShaderStage: 23, maxStorageBuffersPerShaderStage: 10 };
    expect(floorNeeds(floor, 16, requires)).toEqual({ features: ['texture-compression-bc'], limits: { maxTextureDimension2D: 8192, maxBufferSize: 268435456, maxBindGroups: 4, maxSampledTexturesPerShaderStage: 16, maxStorageBuffersPerShaderStage: 10 } });
    // (a page with no packing asks the full count; one under the cap keeps its own)
    expect(floorNeeds(floor, null, requires).limits.maxSampledTexturesPerShaderStage).toBe(23);
    expect(floorNeeds(floor, 16, { maxSampledTexturesPerShaderStage: 12 }).limits.maxSampledTexturesPerShaderStage).toBe(12);
  });
});

// (fast-release-path-1086 B1) every copy records the manifest's sha256, so the next run (the publish after the pre-upload) finds it by HEAD and skips
it('a same-path copy replaces its metadata and names its manifest entry, so its sha256 is recorded', async () => {
  const { copyUploadHeaders } = await import('./bf2web-upload-response.mjs');
  const e = { path: 'scene.res', bytes: 3, sha256: 'ab'.repeat(32) };
  const p = uploadPlan({ entries: [e] }, { prefix: 'sites/n/', previousPrefix: 'sites/o/', previous: { entries: [e] } })[0];
  expect(p).toEqual({ action: 'copy', key: 'sites/n/scene.res', from: 'sites/o/scene.res', path: 'scene.res', replaceMetadata: true });
  expect(copyUploadHeaders('/b/sites/o/scene.res', p.replaceMetadata, e.sha256)['x-amz-meta-sha256']).toBe(e.sha256);
});
