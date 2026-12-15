// What a desktop proof needs of the machine (scripts/desktop/proof-run.mjs):
// the ref in a checkout of its own, installed; the GPU's line; and its
// memory over the run, dedicated and shared, for the whole card and for the
// proof's own browser.

import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { freemem, totalmem } from 'node:os';
import { join } from 'node:path';
import { HOME, REPO, kill } from './lib.mjs';
import { foldVram, gpuLine } from './proof-gpu.mjs';

const SMI = ['--query-gpu=name,driver_version,memory.total,memory.used', '--format=csv,noheader,nounits'];

export const gpuNow = () => {
  try {
    return gpuLine(execFileSync('nvidia-smi', SMI, { encoding: 'utf8', timeout: 15000, windowsHide: true }));
  } catch {
    return null;
  }
};

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', windowsHide: true, ...opts }).trim();

// The ref (already checked by proof-plan.mjs) in a checkout of its own
// beside the jobs' other state (~/.desktop-jobs/proof-subject), its packages
// installed again only when its lockfile changed. → the checkout's path
export function checkout(ref, { dir = process.env.PROOF_SUBJECT_DIR ?? join(HOME, 'proof-subject'), log = console.log } = {}) {
  if (!existsSync(join(dir, '.git'))) {
    const url = process.env.GITHUB_REPOSITORY ? `https://github.com/${process.env.GITHUB_REPOSITORY}.git` : run('git', ['-C', REPO, 'remote', 'get-url', 'origin']);
    mkdirSync(dir, { recursive: true });
    log(`cloning ${url} into ${dir}`);
    run('git', ['clone', '--filter=blob:none', '--no-checkout', url, dir], { stdio: 'inherit' });
  }
  log(`fetching ${ref}`);
  run('git', ['-C', dir, 'fetch', '--depth', '1', '--force', 'origin', ref], { stdio: 'inherit' });
  run('git', ['-C', dir, 'checkout', '--force', '--detach', 'FETCH_HEAD'], { stdio: 'inherit' });
  run('git', ['-C', dir, 'clean', '-fdxq', '-e', 'node_modules']);
  const lock = createHash('sha256').update(readFileSync(join(dir, 'package-lock.json'))).digest('hex');
  const stamp = join(dir, 'node_modules', '.proof-lock');
  if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== lock) {
    log('installing (npm ci: the lockfile changed)');
    // (a fixed command, no input in it: npm is a .cmd on Windows, which only a shell runs)
    const r = spawnSync('npm ci --ignore-scripts --no-audit --no-fund', { cwd: dir, shell: true, stdio: 'inherit', windowsHide: true });
    if (r.status !== 0) throw new Error(`npm ci failed in ${dir}`);
    writeFileSync(stamp, lock);
  }
  return dir;
}

// Windows' GPU memory counters, every three seconds: the card's dedicated and
// shared bytes in use, and those of the browsers this proof launched
// (Playwright's profile in their command line) and every process under them.
const SAMPLER = `$ErrorActionPreference = 'SilentlyContinue'
while ($true) {
  $all = @(Get-CimInstance Win32_Process -Filter "Name='msedge.exe' or Name='chrome.exe'")
  $ids = @($all | Where-Object { $_.CommandLine -like '*playwright*' } | ForEach-Object { [int]$_.ProcessId })
  for ($i = 0; $i -lt 3; $i++) { $ids += @($all | Where-Object { $ids -contains [int]$_.ParentProcessId } | ForEach-Object { [int]$_.ProcessId }) }
  $a = (Get-Counter '\\GPU Adapter Memory(*)\\Dedicated Usage', '\\GPU Adapter Memory(*)\\Shared Usage').CounterSamples
  $p = (Get-Counter '\\GPU Process Memory(*)\\Dedicated Usage', '\\GPU Process Memory(*)\\Shared Usage').CounterSamples
  $mine = @($p | Where-Object { $_.InstanceName -match '^pid_(\\d+)_' -and $ids -contains [int]$Matches[1] })
  [pscustomobject]@{
    ad = ($a | Where-Object Path -like '*dedicated usage' | Measure-Object CookedValue -Maximum).Maximum
    as = ($a | Where-Object Path -like '*shared usage' | Measure-Object CookedValue -Maximum).Maximum
    bd = ($mine | Where-Object Path -like '*dedicated usage' | Measure-Object CookedValue -Sum).Sum
    bs = ($mine | Where-Object Path -like '*shared usage' | Measure-Object CookedValue -Sum).Sum
  } | ConvertTo-Json -Compress
  Start-Sleep -Seconds 3
}`;

// The run's memory: nvidia-smi's VRAM in use at the start and its peak, the
// counters' dedicated and shared peaks (Windows only), the host's. → { stop() → summary }
export function memoryWatch() {
  const start = gpuNow();
  let m = { vramTotalMb: start?.totalMb ?? null, vramStartMb: start?.usedMb ?? null, vramFreeStartMb: start ? start.totalMb - start.usedMb : null, vramPeakMb: start?.usedMb ?? null, hostFreeMinMb: Math.round(freemem() / 2 ** 20), hostTotalMb: Math.round(totalmem() / 2 ** 20) };
  const t = setInterval(() => {
    m.hostFreeMinMb = Math.min(m.hostFreeMinMb, Math.round(freemem() / 2 ** 20));
    execFile('nvidia-smi', SMI, { windowsHide: true, timeout: 10000 }, (err, out) => {
      const g = !err && gpuLine(out);
      if (g?.usedMb != null) m.vramPeakMb = Math.max(m.vramPeakMb ?? 0, g.usedMb);
    });
  }, 2000);
  let sampler = null;
  if (process.platform === 'win32') {
    try {
      sampler = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SAMPLER], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
      let buf = '';
      sampler.stdout.on('data', (b) => {
        buf += b;
        const lines = buf.split(/\r?\n/);
        buf = lines.pop();
        for (const l of lines) m = foldVram(m, l);
      });
      sampler.on('error', () => {});
    } catch {
      sampler = null;
    }
  }
  return {
    stop() {
      clearInterval(t);
      if (sampler) kill(sampler.pid);
      return { ...m, vramAddedMb: m.vramStartMb != null ? m.vramPeakMb - m.vramStartMb : null, hostUsedMb: m.hostTotalMb - m.hostFreeMinMb };
    },
  };
}
