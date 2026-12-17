// Is this machine ready to run Houdini jobs? Finds hython, checks it
// starts under a licence, and (with --mcp) runs houdini-mcp's own tool
// tests against a headless Houdini. Run it where the runner runs, or from
// the houdini-doctor workflow. Exits 1 when something a job needs is
// missing. See scripts/houdini/README.md.
//
//   node scripts/houdini/doctor.mjs [--mcp] [--json]

import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const HYTHON = { darwin: 'hython', linux: 'hython', win32: 'hython.exe' };

// "Houdini22.0.508", "Houdini 22.0.508", "hfs22.0.508" → [22, 0, 508]
export function versionOf(name) {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(name);
  return m ? m.slice(1).map(Number) : null;
}

// The newest Houdini install folder among names; null if none.
export function newest(names) {
  const versioned = names.map((n) => ({ n, v: versionOf(n) })).filter((x) => x.v);
  versioned.sort((a, b) => b.v[0] - a.v[0] || b.v[1] - a.v[1] || b.v[2] - a.v[2]);
  return versioned[0]?.n ?? null;
}

// Where hython lives on each OS, under the default install roots.
export function hythonPath(os, root, folder) {
  if (os === 'darwin') return join(root, folder, 'Frameworks/Houdini.framework/Versions/Current/Resources/bin', HYTHON.darwin);
  return join(root, folder, 'bin', HYTHON[os] ?? 'hython');
}

const ROOTS = {
  darwin: { root: '/Applications/Houdini', match: /^Houdini\d/ },
  win32: { root: 'C:\\Program Files\\Side Effects Software', match: /^Houdini \d/ },
  linux: { root: '/opt', match: /^hfs\d/ },
};

export function findHython(env = process.env, os = process.platform) {
  if (env.HFS) {
    const p = join(env.HFS, 'bin', HYTHON[os] ?? 'hython');
    if (existsSync(p)) return p;
  }
  const where = ROOTS[os];
  if (!where || !existsSync(where.root)) return null;
  const folder = newest(readdirSync(where.root).filter((d) => where.match.test(d)));
  if (!folder) return null;
  const p = hythonPath(os, where.root, folder);
  return existsSync(p) ? p : null;
}

export function mcpDir(env = process.env) {
  return env.HOUDINI_MCP_DIR || join(homedir(), 'tools', 'houdinimcp');
}

const run = (cmd, args, opts = {}) => {
  try {
    return { ok: true, out: execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim() };
  } catch (e) {
    return { ok: false, out: `${e.stdout ?? ''}${e.stderr ?? ''}`.trim() || e.message };
  }
};

// Start houdini-mcp's plugin inside a headless hython, run its tool tests
// against it, then stop it.
function mcpTests(hython, dir, port = 19878) {
  return new Promise((resolve) => {
    const host = spawn(hython, [join(dir, 'tests', 'headless_host.py'), String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      host.kill();
      resolve(result);
    };
    let timer = setTimeout(() => finish({ ok: false, out: `headless Houdini never said READY in 5 minutes:\n${log.slice(-2000)}` }), 300_000);
    let started = false;
    const onData = (chunk) => {
      log = (log + chunk).slice(-20_000);
      if (started || !log.includes('HEADLESS HOST READY')) return;
      started = true;
      clearTimeout(timer);
      timer = setTimeout(() => finish({ ok: false, out: 'the tool tests took over 10 minutes' }), 600_000);
      // async, so the host's output keeps draining while the tests talk to it
      const test = spawn('uv', ['run', '--project', dir, 'python', join(dir, 'tests', 'test_tools.py'), String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '';
      test.stdout.on('data', (c) => { out += c; });
      test.stderr.on('data', (c) => { out += c; });
      test.on('error', (e) => finish({ ok: false, out: e.message }));
      test.on('close', (code) => {
        const passed = (out.match(/^\s*PASS\b/gm) ?? []).length;
        finish({ ok: code === 0, out: code === 0 ? `${passed} tool tests passed` : out.slice(-3000) });
      });
    };
    host.stdout.on('data', onData);
    host.stderr.on('data', (c) => { log = (log + c).slice(-20_000); });
    host.on('error', (e) => finish({ ok: false, out: e.message }));
    host.on('exit', (code) => finish({ ok: false, out: `headless Houdini quit (code ${code}) before it was ready:\n${log.slice(-2000)}` }));
  });
}

export async function checks({ mcp = false, env = process.env, os = process.platform } = {}) {
  const list = [];
  const add = (name, ok, detail, fix) => list.push({ name, ok: Boolean(ok), detail, fix: ok ? undefined : fix });

  const hython = findHython(env, os);
  add('hython found', hython, hython ?? 'no Houdini install under the default folder, and HFS not set',
    'install Houdini with Houdini Launcher (Production Build), or set HFS to the install folder');
  if (!hython) return list;

  const probe = run(hython, ['-c', 'import hou; print(hou.applicationVersionString()); print(hou.licenseCategory())'], { timeout: 300_000 });
  const [version, licence] = probe.out.split('\n').slice(-2);
  add('hython starts under a licence', probe.ok, probe.ok ? `Houdini ${version}, ${licence}` : probe.out.split('\n').slice(-5).join(' | '),
    'open Houdini once on this machine as the runner\'s user and pick the Education licence; hython needs a licence with Engine (not Apprentice)');
  if (!mcp) return list;

  const dir = mcpDir(env);
  const have = existsSync(join(dir, 'server.py')) && existsSync(join(dir, 'tests', 'headless_host.py'));
  add('houdini-mcp present', have, dir, `git clone https://github.com/capoomgit/houdini-mcp "${dir}" (the folder must be named houdinimcp), then uv sync there; or set HOUDINI_MCP_DIR`);
  const uv = run('uv', ['--version']);
  add('uv', uv.ok, uv.out.split('\n')[0], 'install uv (https://docs.astral.sh/uv/), then uv sync in the houdini-mcp folder');
  if (have && uv.ok && probe.ok) {
    const t = await mcpTests(hython, dir);
    add('houdini-mcp tool tests (headless)', t.ok, t.out, 'read the output above; the plugin runs inside hython, the tests talk to it on 127.0.0.1');
  }
  return list;
}

function report(list) {
  const lines = list.map((c) => `${c.ok ? 'ok  ' : 'FAIL'}  ${c.name}: ${c.detail}${c.fix ? `\n      fix: ${c.fix}` : ''}`);
  return lines.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2);
  const list = await checks({ mcp: args.includes('--mcp') });
  const text = report(list);
  console.log(args.includes('--json') ? JSON.stringify(list, null, 2) : text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\`\`\`\n${text}\n\`\`\`\n`);
  process.exit(list.every((c) => c.ok) ? 0 : 1);
}
