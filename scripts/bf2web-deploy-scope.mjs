// Deploy workflow scope: reuse the last successful main deploy's unrelated
// checks only when the sole changed file is Battlefront's release pointer.
// node scripts/bf2web-deploy-scope.mjs (GH_TOKEN, FULL, GITHUB_OUTPUT from Actions).
// A missing baseline or any failed command keeps the full lint and test run.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const command = (name, args) => execFileSync(name, args, {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000,
});

export function deploymentScope({ since, full = false, changes }) {
  if (full || !/^[0-9a-f]{40}$/.test(since ?? '')) return { pointerOnly: false, reason: 'full check or unknown baseline' };
  try {
    const files = changes(since);
    return { pointerOnly: files.length === 1 && files[0] === 'src/data/bf2web/play.json', files };
  } catch {
    return { pointerOnly: false, reason: 'baseline fetch or diff failed' };
  }
}

export function detectDeploymentScope(env = process.env) {
  if (env.FULL === 'true') return { pointerOnly: false, reason: 'full check requested' };
  try {
    const since = command('gh', ['run', 'list', '--repo', env.GITHUB_REPOSITORY,
      '--workflow', 'deploy.yml', '--branch', 'main', '--status', 'success', '--limit', '1',
      '--json', 'headSha', '--jq', '.[0].headSha // empty']).trim();
    return deploymentScope({ since, changes: (sha) => {
      command('git', ['fetch', '--quiet', '--depth=1', 'origin', sha]);
      return command('git', ['diff', '--no-renames', '--name-only', '-z', sha, 'HEAD']).split('\0').filter(Boolean);
    } });
  } catch {
    return { pointerOnly: false, reason: 'last successful deploy unavailable' };
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const scope = detectDeploymentScope();
  console.log(JSON.stringify(scope));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `pointer-only=${scope.pointerOnly}\n`);
}
