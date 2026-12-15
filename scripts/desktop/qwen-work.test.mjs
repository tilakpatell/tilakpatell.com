import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { inputs } from './ask.mjs';
import { take } from './jobs.mjs';
import { fakeServer } from './qwen-fake.mjs';
import { commitMessage, make, parseIssue, picture, pictureOf, pictureReport, pipeline, prBody, request } from './qwen-work.mjs';

const body = `files: src/lib/a.js, src/lib/a.test.js
proof: npx vitest run src/lib/a.test.js
proof: npx eslint src/lib/a.js
docs: none, a lint fix changes no behaviour
rules: keep every export name
turns: 40  minutes: 30

task:
Remove the unused import in a.js.
Keep: its export's name.`;

describe('a task, asked and read back', () => {
  it('reads the fields, and everything after "task:" as the task', () => {
    expect(parseIssue({ number: 7, title: 'a-lint', body })).toEqual({
      number: 7,
      name: 'a-lint',
      title: 'a-lint',
      files: ['src/lib/a.js', 'src/lib/a.test.js'],
      proof: ['npx vitest run src/lib/a.test.js', 'npx eslint src/lib/a.js'],
      docs: 'none, a lint fix changes no behaviour',
      rules: ['keep every export name'],
      turns: 40,
      minutes: 30,
      text: 'Remove the unused import in a.js.\nKeep: its export\'s name.',
    });
  });
  it('says what is missing', () => {
    expect(parseIssue({ number: 1, title: 'x', body: 'task: do it' }).error).toMatch(/proof: name the command.*docs:/);
    expect(parseIssue({ number: 1, title: 'x', body: 'proof: a\ndocs: none, b\nturns: 900\ntask:' }).error).toMatch(/task: say what.*turns: a number/);
    expect(parseIssue({ number: 1, title: '', body })).toBeNull();
  });
  it('writes what it reads: the issue ask.mjs opens is the job the desktop takes', () => {
    const argv = ['a-lint', '--task', 'Remove the unused import in a.js.', '--files', 'src/lib/a.js,src/lib/a.test.js', '--proof', 'npx vitest run src/lib/a.test.js', '--proof', 'npx eslint src/lib/a.js', '--docs', 'none, a lint fix', '--turns', '40', '--dry-run'];
    const given = inputs('qwen', argv);
    expect(given).toMatchObject({ name: 'a-lint', proof: 'npx vitest run src/lib/a.test.js\nnpx eslint src/lib/a.js', dryRun: true });
    const { title, body: b } = request(given);
    expect(title).toBe('a-lint');
    const job = parseIssue({ number: 3, title, body: b });
    expect(job.error).toBeUndefined();
    expect(job).toMatchObject({ files: ['src/lib/a.js', 'src/lib/a.test.js'], proof: ['npx vitest run src/lib/a.test.js', 'npx eslint src/lib/a.js'], docs: 'none, a lint fix', turns: 40, text: 'Remove the unused import in a.js.' });
    expect(() => request({ name: 'x', task: 'y' })).toThrow(/proof/);
  });
  it('is one of the family: a label, a time limit, its parse and make', () => {
    expect(pipeline).toMatchObject({ name: 'qwen', label: 'qwen', vram: 0 });
    for (const k of ['parse', 'make', 'request', 'busy']) expect(typeof pipeline[k]).toBe('function');
  });
});

describe('who can start it', () => {
  // The hourly sweep (jobs.mjs sweep) and the issue workflow both reach a job through take(): a stranger's
  // issue is skipped there whoever put the label on it, before anything runs on the desktop.
  const issue = (author_association, login) => ({ number: 9, title: 'x', state: 'open', body, labels: ['qwen'], author_association, user: { login } });
  const spy = () => {
    const calls = [];
    return { calls, p: { ...pipeline, busy: async () => null, make: async (...a) => calls.push(a) && { pr: 'x' } } };
  };
  it.each([
    ['NONE', 'stranger'],
    ['CONTRIBUTOR', 'someone'],
    ['FIRST_TIME_CONTRIBUTOR', 'new'],
  ])('skips an issue opened by %s, with the label on it', async (assoc, login) => {
    const { calls, p } = spy();
    expect(await take(p, issue(assoc, login), '/nowhere', () => {})).toBe('skipped');
    expect(calls).toEqual([]);
  });
  it("and the issue workflow's condition checks the author, not who labelled it", async () => {
    const { readFileSync: read } = await import('node:fs');
    const flow = read(new URL('../../.github/workflows/qwen.yml', import.meta.url), 'utf8');
    expect(flow).toMatch(/contains\(fromJSON\('\["OWNER","MEMBER","COLLABORATOR"\]'\), github\.event\.issue\.author_association\)/);
  });
});

describe('what the job writes', () => {
  const job = parseIssue({ number: 7, title: 'a-lint', body });
  const result = { finished: { summary: 'src/lib/a.js: the disable removed, the unused import dropped.', complete: true }, turns: 9, tokens: { prompt: 120000, reply: 2400 }, seconds: 400, stopped: null };
  it('a commit with the Docs line and no model named', () => {
    const [subject, why, docs] = commitMessage(job, result);
    expect(subject).toBe('a-lint: src/lib/a.js: the disable removed, the unused import dropped.');
    expect(why).toMatch(/^Made by the desktop's worker from #7; not reviewed yet\./);
    expect(docs).toBe('Docs: none, a lint fix changes no behaviour');
    expect([subject, why, docs].join('\n')).not.toMatch(/qwen|claude|gpt|llama/i);
  });
  it('a draft that says it is unreviewed, with the proof and the tally', () => {
    const text = prBody(job, result, [{ command: 'npx vitest run src/lib/a.test.js', ok: true, code: 0, tail: '' }, { command: 'npx eslint src/lib/a.js', ok: false, code: 1, tail: '1 error' }], { files: ['src/lib/a.js'], run: 'https://x/runs/1' });
    expect(text).toMatch(/^> \*\*Written by the desktop's worker, not reviewed\.\*\* A Claude session reviews/);
    expect(text).toMatch(/## What changed\n\nsrc\/lib\/a\.js: the disable removed/);
    expect(text).toMatch(/run by the job after the worker stopped: \*\*FAILED\*\*/);
    expect(text).toMatch(/- pass: `npx vitest run src\/lib\/a\.test\.js`/);
    expect(text).toMatch(/\*\*fail\*\* \(exit 1\): `npx eslint src\/lib\/a\.js`[\s\S]*1 error/);
    expect(text).toMatch(/Tally: 9 turns, 120,000 prompt and 2,400 reply tokens, 7 min\./);
    expect(text).toMatch(/## Docs\n\nDocs: none, a lint fix changes no behaviour$/);
    for (const h of ['## What changed', '## Why', '## Checks', '## Docs']) expect(text).toContain(h);
  });
});

describe('a job, start to end, on a fake server', () => {
  let s;
  afterEach(() => s?.close());
  const sh = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

  // an origin with main, and a clone of it as the job's checkout
  const repos = () => {
    const dir = mkdtempSync(join(tmpdir(), 'qwen-work-'));
    const origin = join(dir, 'origin.git');
    const seed = join(dir, 'seed');
    const root = join(dir, 'job');
    sh(dir, 'init', '-q', '--bare', '-b', 'main', origin);
    sh(dir, 'clone', '-q', origin, seed);
    writeFileSync(join(seed, 'a.js'), 'export const answer = 41;\n');
    writeFileSync(join(seed, 'a.test.mjs'), "import { answer } from './a.js';\nif (answer !== 42) process.exit(1);\n");
    for (const [k, v] of [['user.name', 't'], ['user.email', 't@t']]) sh(seed, 'config', k, v);
    sh(seed, 'add', '-A');
    sh(seed, 'commit', '-q', '-m', 'seed');
    sh(seed, 'push', '-q', 'origin', 'main');
    sh(dir, 'clone', '-q', origin, root);
    for (const [k, v] of [['user.name', 't'], ['user.email', 't@t']]) sh(root, 'config', k, v);
    return root;
  };
  const job = parseIssue({ number: 5, title: 'the-answer', body: 'files: a.js\nproof: node a.test.mjs\ndocs: none, a test fixture\ntask:\nMake the answer 42.' });

  it('branches from origin/main, lets the model work, proves it, and commits with the Docs line', async () => {
    s = await fakeServer([
      { calls: [{ name: 'edit_file', args: { path: 'a.js', old: '41', new: '42' } }] },
      { calls: [{ name: 'run', args: { command: 'node a.test.mjs' } }] },
      { calls: [{ name: 'done', args: { summary: 'a.js: the answer is 42.' } }] },
    ]);
    const root = repos();
    const made = await make(job, root, { server: s, publish: false, log: () => {} });
    expect(sh(root, 'branch', '--show-current').trim()).toBe('qwen/the-answer');
    expect(readFileSync(join(root, 'a.js'), 'utf8')).toBe('export const answer = 42;\n');
    const msg = sh(root, 'log', '-1', '--format=%B');
    expect(msg).toMatch(/^the-answer: a\.js: the answer is 42\./);
    expect(msg).toMatch(/Docs: none, a test fixture/);
    expect(made.report).toMatch(/\*\*passed\*\*/);
    expect(made.report).toMatch(/Tally: 3 turns/);
    // the opening showed the model the file it may touch
    expect(s.requests[0].messages[1].content).toMatch(/a\.js \(start of it\)\n {4}1 {2}export const answer = 41;/);
  });
  it('fails, with what it had, when the model changed nothing and did not finish', async () => {
    s = await fakeServer([{ calls: [{ name: 'done', args: { summary: 'cannot see a.js', complete: false } }] }]);
    await expect(make(job, repos(), { server: s, publish: false, log: () => {} })).rejects.toThrow(/made no change.*cannot see a\.js/);
  });
  it('records a failed proof rather than hiding it', async () => {
    s = await fakeServer([{ calls: [{ name: 'edit_file', args: { path: 'a.js', old: '41', new: '43' } }] }, { calls: [{ name: 'done', args: { summary: 'a.js: 43' } }] }]);
    const made = await make(job, repos(), { server: s, publish: false, log: () => {} });
    expect(made.report).toMatch(/\*\*FAILED\*\*[\s\S]*\*\*fail\*\* \(exit 1\): `node a\.test\.mjs`/);
  });
});

describe('a picture task: the desktop proof, no model', () => {
  const pass = { pass: true, why: [], plan: { proof: 'sheet', ref: 'claude/x' }, commit: 'abcdef1234567', gpu: { name: 'NVIDIA GeForce RTX 5090', driver: '621.01' }, browser: '159.0', renderers: [{ renderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 5090 Direct3D11, D3D11)' }], measurement: 'performance', contextLost: 0, rows: [{ route: '/universe', level: 'ultra', drawn: [3840, 2160], landed: '/universe' }] };

  it('reads the proof’s own words from the picture line, quoted values whole', () => {
    expect(pictureOf('sheet --ref claude/x --routes /universe,/galaxy/yavin/surface --levels ultra,low')).toEqual({ proof: 'sheet', ref: 'claude/x', routes: '/universe,/galaxy/yavin/surface', levels: 'ultra,low' });
    expect(pictureOf('script --ref claude/x --script exhaust-shots --args "falcon VIEWS=chase,side" --budget-ms 8.3')).toEqual({ proof: 'script', ref: 'claude/x', script: 'exhaust-shots', args: 'falcon VIEWS=chase,side', budget_ms: '8.3' });
    expect(() => pictureOf('shell --ref x')).toThrow(/sheet, frames or script/);
    expect(() => pictureOf('sheet --routes /a')).toThrow(/--ref/);
    expect(() => pictureOf('sheet --ref x --out C:/x')).toThrow(/"--out" is not one of/);
  });

  it('is an issue with a picture line and a pull request, needing no task, proof or docs', () => {
    const job = parseIssue({ number: 4, title: 'yavin sheet', body: 'picture: `sheet --ref claude/x --routes /galaxy/yavin/surface`\npr: #2717' });
    expect(job).toMatchObject({ name: 'yavin-sheet', pr: 2717, picture: { proof: 'sheet', ref: 'claude/x', routes: '/galaxy/yavin/surface' } });
    expect(job.error).toBeUndefined();
    expect(parseIssue({ number: 5, title: 'bad', body: 'picture: sheet --routes /a\npr: x' }).error).toMatch(/--ref.*pr: the number/);
    const { title, body } = request({ name: 'Hull sheet', picture: 'frames --ref claude/y --routes /universe', pr: '#9' });
    expect(title).toBe('hull-sheet');
    expect(body).toBe('picture: frames --ref claude/y --routes /universe\npr: 9');
    expect(pipeline.keys).toEqual(expect.arrayContaining(['picture', 'pr']));
  });

  it('runs the proof, tells the lane’s pull request, and touches no branch or model', async () => {
    const said = [];
    const asked = [];
    const job = parseIssue({ number: 4, title: 'yavin sheet', body: 'picture: sheet --ref claude/x --routes /universe\npr: 2717' });
    const made = await picture(job, { log: () => {}, prove: async (o) => (asked.push(o), pass), comment: (pr, text) => said.push([pr, text]) });
    expect(asked[0]).toMatchObject({ proof: 'sheet', ref: 'claude/x', routes: '/universe' });
    expect(asked[0].out).toMatch(/qwen-artifacts[\\/]proof$/);
    expect(said[0][0]).toBe(2717);
    expect(said[0][1]).toMatch(/\*\*Desktop proof: pass\*\*/);
    expect(made.pr).toMatch(/#2717/);
    // (make() sends it there before any checkout or server)
    await expect(make(job, '/no/such/checkout', { log: () => {} }).catch((e) => e.message)).resolves.not.toMatch(/qwen\/yavin/);
  });

  it('is red when the proof is, and still tells the pull request why', async () => {
    const said = [];
    const job = parseIssue({ number: 4, title: 'x', body: 'picture: sheet --ref claude/x --routes /galaxy/hoth/surface\npr: 1' });
    const fail = { ...pass, pass: false, why: ['/galaxy/hoth/surface at ultra: landed on /, not /galaxy/hoth/surface'] };
    await expect(picture(job, { log: () => {}, prove: async () => fail, comment: (pr, text) => said.push(text) })).rejects.toThrow(/landed on \//);
    expect(said[0]).toMatch(/FAIL[\s\S]*Why: \/galaxy\/hoth/);
  });

  it('says renderer, GPU, measurement and each row in the report', () => {
    const t = pictureReport(pass, 'https://x/runs/1');
    expect(t).toMatch(/RTX 5090 Direct3D11/);
    expect(t).toMatch(/driver 621\.01/);
    expect(t).toMatch(/measurement: performance/);
    expect(t).toMatch(/\| \/universe \| ultra \| 3840×2160 \| \/universe \|/);
    expect(t).toMatch(/https:\/\/x\/runs\/1/);
  });
});
