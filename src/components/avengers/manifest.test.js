import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GROUPS, MODELS, askState, batchOf, modelOf, texOf, tryOf } from './manifest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

// The design’s table (§4.6), written out again here so the manifest is held to
// it rather than to itself: name → [top cut’s faces, hero]. The clock’s parts
// other than its base are “10,000 to 20,000”, the rubble “4,000 to 10,000”.
const span = (a, b) => ({ min: a, max: b });
const TABLE = {
  'mv-crown-centre': [120000, true],
  'mv-crown-west': [120000, true],
  'mv-crown-east': [120000, true],
  'mv-crown-tower': [120000, true],
  ...Object.fromEntries('abcdef'.split('').map((k) => [`mv-rock-${k}`, [20000, false]])),
  'mv-shelf': [30000, false],
  'mv-stair-run': [20000, false],
  'mv-stair-landing': [20000, false],
  'mv-sentinel-left': [60000, true],
  'mv-sentinel-right': [60000, true],
  'mv-sentinel-fallen': [30000, false],
  'mv-door-left': [40000, true],
  'mv-door-right': [40000, true],
  'mv-hall-bay': [60000, false],
  'mv-hall-column': [30000, true],
  'mv-dial': [40000, true],
  'mv-pendulum': [20000, false],
  'mv-lift-car': [40000, false],
  'mv-lift-gate': [15000, false],
  'mv-study': [80000, false],
  'mv-fireplace': [40000, true],
  'mv-desk': [40000, true],
  'mv-chair': [30000, true],
  ...Object.fromEntries('abcdef'.split('').map((k) => [`mv-curio-${k}`, [10000, false]])),
  'mv-clock-base': [60000, true],
  ...Object.fromEntries(['dial', 'hand', 'arm-a', 'arm-b', 'globe-here', 'globe-other'].map((k) => [`mv-clock-${k}`, [span(10000, 20000), true]])),
  'mv-ruin-wall-a': [60000, false],
  'mv-ruin-wall-b': [60000, false],
  'mv-ruin-wall-c': [60000, false],
  'mv-ruin-stair': [40000, false],
  'mv-throne': [120000, true],
  ...Object.fromEntries('abcd'.split('').map((k) => [`mv-rubble-${k}`, [span(4000, 10000), false]])),
};

describe('the Citadel’s manifest', () => {
  it('has the fifty models of the design’s table, none twice, each named mv-…', () => {
    expect(MODELS).toHaveLength(50);
    expect(Object.keys(TABLE)).toHaveLength(50);
    expect(new Set(MODELS.map((m) => m.name)).size).toBe(50);
    for (const m of MODELS) expect(m.name).toMatch(/^mv-[a-z0-9-]+$/);
    expect(MODELS.map((m) => m.name).sort()).toEqual(Object.keys(TABLE).sort());
  });

  it('gives each the table’s faces and marks the table’s heroes', () => {
    for (const m of MODELS) {
      const [faces, hero] = TABLE[m.name];
      if (typeof faces === 'number') expect(m.faces, m.name).toBe(faces);
      else expect(m.faces >= faces.min && m.faces <= faces.max, m.name).toBe(true);
      expect(m.hero, m.name).toBe(hero);
      expect(texOf(m)).toBe(hero ? 4096 : 2048);
    }
  });

  it('puts every model in a stream group, the shelf, causeway and front at boot', () => {
    for (const m of MODELS) expect(GROUPS, m.name).toContain(m.group);
    const boot = MODELS.filter((m) => m.group === 'boot').map((m) => m.name);
    for (const n of ['mv-shelf', 'mv-stair-run', 'mv-stair-landing', 'mv-crown-centre', 'mv-crown-tower', 'mv-door-left', 'mv-sentinel-left']) expect(boot).toContain(n);
    expect(modelOf('mv-dial').group).toBe('hall');
    expect(modelOf('mv-clock-base').group).toBe('study');
    expect(modelOf('mv-throne').group).toBe('ruin');
  });

  it('asks in batches of eight, the boot stretch first', () => {
    const batches = [...new Set(MODELS.map((m) => m.batch))];
    expect(batches).toEqual([1, 2, 3, 4, 5, 6, 7]);
    for (const b of batches.slice(0, -1)) expect(batchOf(b), `batch ${b}`).toHaveLength(8);
    expect(batchOf(7).length).toBeLessThanOrEqual(8);
    expect(batchOf(1).every((m) => m.group === 'boot')).toBe(true);
    // the moving parts are their own models (§4.6, 7)
    for (const n of ['mv-door-left', 'mv-door-right', 'mv-pendulum', 'mv-clock-hand', 'mv-clock-arm-a', 'mv-clock-arm-b', 'mv-clock-globe-here', 'mv-clock-globe-other']) expect(modelOf(n), n).not.toBeNull();
  });

  it('says where each ask stands and which try it is on, an issue at most once', () => {
    const issues = [];
    const whole = (n) => Number.isInteger(n) && n > 0;
    for (const m of MODELS) {
      expect(['waiting', 'held', 'asked', 'answered', 'made']).toContain(askState(m));
      if (!m.ask) continue;
      expect(whole(m.ask.issue), m.name).toBe(true);
      if (m.ask.pr !== undefined) expect(whole(m.ask.pr), m.name).toBe(true);
      const earlier = m.ask.earlier ?? [];
      expect(earlier.every(whole), m.name).toBe(true);
      // a try n has n − 1 issues before it, and a second try has come back once already (its pull request)
      expect(tryOf(m), m.name).toBe(earlier.length + 1);
      if (tryOf(m) > 1) expect(m.ask.pr, m.name).toBeDefined();
      if (m.ask.merged) expect(m.ask.pr, m.name).toBeDefined();
      issues.push(m.ask.issue, ...earlier);
    }
    expect(new Set(issues).size).toBe(issues.length);
    // nothing is sent out of order: a batch is asked only once every earlier one is
    const asked = (b) => batchOf(b).every((m) => m.ask);
    for (let b = 2; b <= 7; b++) if (batchOf(b).some((m) => m.ask)) expect(asked(b - 1), `batch ${b - 1} before ${b}`).toBe(true);
  });

  it('reads plainly', () => {
    expect(askState({ ask: null })).toBe('waiting');
    expect(askState({ ask: { issue: 3 } })).toBe('asked');
    expect(askState({ ask: { issue: 3, held: true } })).toBe('held');
    expect(askState({ ask: { issue: 3, pr: 4, back: true } })).toBe('answered');
    expect(askState({ ask: { issue: 5, try: 2, earlier: [3], pr: 4 } })).toBe('asked');
    expect(askState({ ask: { issue: 3, pr: 4, back: true, merged: true } })).toBe('made');
    expect(askState({ made: 'meshy', ask: { issue: 3, held: true } })).toBe('made');
    expect(askState({ made: 'meshy', ask: null })).toBe('made');
    expect(tryOf({ ask: null })).toBe(0);
    expect(tryOf({ ask: { issue: 3 } })).toBe(1);
    expect(tryOf({ ask: { issue: 5, try: 2 } })).toBe(2);
    expect(modelOf('mv-nothing')).toBeNull();
    expect(Object.isFrozen(MODELS) && MODELS.every(Object.isFrozen)).toBe(true);
  });

  it('has every model made on the site: its three cuts and its credit', () => {
    const credits = JSON.parse(readFileSync(join(ROOT, 'public/games/credits.json'), 'utf8'));
    const made = MODELS.filter((m) => askState(m) === 'made');
    expect(made.length).toBeGreaterThanOrEqual(22);
    for (const m of made) {
      for (const cut of ['.hq', '', '.lo']) expect(existsSync(join(ROOT, `public/models/gen3d/${m.name}${cut}.glb`)), `${m.name}${cut}`).toBe(true);
      expect(credits[`gen3d/${m.name}`]?.name, m.name).toBeTruthy();
      if (m.made === 'meshy') expect(credits[`gen3d/${m.name}`].source, m.name).toBe('https://www.meshy.ai');
    }
  });
});
