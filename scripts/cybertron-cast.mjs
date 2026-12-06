#!/usr/bin/env node
/* global window */
// Cybertron's cast, looked at: contact sheets of the catalogue's robots,
// each made by the game's own makeFigure (src/components/cybertron/game/
// bots.js) and stepped into a state, so a pose that is wrong is seen in a
// minute and not after walking the world to find it. It starts the dev
// server, opens scripts/cybertron-cast/index.html in Playwright's Chromium
// (software GL will do: one robot on a grey stage) and writes JPEGs to
// lab/cybertron-cast/ (ignored by git), three robots a sheet.
//
//   node scripts/cybertron-cast.mjs                       every robot, eight cells each
//   node scripts/cybertron-cast.mjs vehicon arcee         only these
//   node scripts/cybertron-cast.mjs --states idle:0,walk:0.6,run0:1.57 trooper
//   node scripts/cybertron-cast.mjs --big megatron-foc    larger cells
//   node scripts/cybertron-cast.mjs --rig grimlock        print what its skeleton was read as
//
// A cell is state:yaw, the yaw the camera's way round the robot (0 in front
// of it, 1.57 on its left). The states are the stage's: idle, walk, run,
// back, strafe, aim, brace, hurt, jump, falling, dead, wave, talk, arms,
// taunt, released, run0…run7 and walk0…walk7 (a stride frame by frame),
// hold:<seconds> (a transformation clip held there), thing (the file as it
// is), ghost (as another traveller online wears it) and joints (what autorig.js reads off the shape). The sheets are read
// by eye; nothing here passes or fails.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'lab', 'cybertron-cast');
const PORT = 5197;
const DEFAULT = 'idle:0,idle:1.57,walk:0.6,run:1.57,aim:0.6,hurt:1.2,dead:0.6,thing:0';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return null;
  return args.splice(i, 2)[1] ?? '';
};
const has = (name) => {
  const i = args.indexOf(name);
  if (i >= 0) args.splice(i, 1);
  return i >= 0;
};
const states = (flag('--states') ?? DEFAULT).split(',').map((s) => {
  const at = s.lastIndexOf(':');
  // (hold:9 is a state with no yaw; hold:9:0.6 has one)
  const yaw = at > 0 && !/^hold:[\d.]+$/.test(s) ? Number(s.slice(at + 1)) : 0.6;
  return [at > 0 && !/^hold:[\d.]+$/.test(s) ? s.slice(0, at) : s, yaw];
});
const big = has('--big');
const rig = has('--rig');

const { MODELS } = await import(path.join(root, 'src/components/cybertron/game/catalog.js'));
const ROBOTS = new Set(['player', 'npc', 'enemy', 'boss']);
const kinds = args.length ? args : Object.keys(MODELS).filter((k) => ROBOTS.has(MODELS[k].role));
for (const k of kinds) if (!MODELS[k]) throw new Error(`no ${k} in the catalogue`);

// (vite found as node finds it: a worktree has no node_modules of its own)
const viteBin = path.join(path.dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
const vite = spawn(process.execPath, [viteBin, '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
const stop = () => vite.kill();
process.on('exit', stop);
await new Promise((resolve, reject) => {
  vite.stdout.on('data', (d) => String(d).includes('Local:') && resolve());
  vite.on('exit', (code) => reject(new Error(`the dev server stopped (${code})`)));
});

// (the browser: CHROMIUM, or the one a cloud session carries, wherever its build keeps it)
const carried = fs.existsSync('/opt/pw-browsers') ? fs.readdirSync('/opt/pw-browsers').filter((n) => /^chromium-\d+$/.test(n)) : [];
const exe = [process.env.CHROMIUM, '/opt/pw-browsers/chromium', ...carried.flatMap((n) => ['chrome-linux', 'chrome-linux64'].map((d) => `/opt/pw-browsers/${n}/${d}/chrome`))].find((f) => f && fs.existsSync(f) && fs.statSync(f).isFile());
const browser = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('[page error]', String(e).slice(0, 300)));
  page.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !/GL Driver/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 300));
  });
  await page.goto(`http://127.0.0.1:${PORT}/scripts/cybertron-cast/index.html${big ? '?big' : ''}`);
  await page.waitForFunction('window.castReady', null, { timeout: 120000 });
  if (rig) {
    for (const k of kinds) console.log(JSON.stringify(await page.evaluate((kind) => window.rigOf(kind), k)));
  } else {
    fs.mkdirSync(out, { recursive: true });
    for (let i = 0; i < kinds.length; i += 3) {
      const three = kinds.slice(i, i + 3);
      const cells = three.flatMap((k) => states.map(([state, yaw]) => [k, state, yaw]));
      const url = await page.evaluate(([c, n]) => window.sheet(c, n), [cells, states.length]);
      const file = path.join(out, `${three.join('+')}.jpg`);
      fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
      console.log(path.relative(root, file));
    }
  }
} finally {
  await browser.close();
  stop();
}
