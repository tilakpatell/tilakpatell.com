// What the render tier renders through: a dev server on the repository
// (scripts/preview/glb-shot.html and the models, served as the judge's
// renders are) on a free port, and a Chromium to draw with.
//
//   const s = await serve(root)   → { base, stop }
//   chromium()                    → a browser's path, or null

import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { findChromium } from '../../lib/chromium.mjs';
import { startVite } from '../../lib/server.mjs';

export async function serve(root, { seconds = 60 } = {}) {
  const { base, stop } = await startVite({ root, target: root, probe: '/scripts/preview/glb-shot.html', timeoutMs: seconds * 1000 });
  return { base, stop };
}

// CHROME when set; else the Chromium `npx playwright install chromium` put
// where playwright-core looks; else the sandbox's /opt/pw-browsers; else
// Chrome/Edge on Windows (what the desktop's judge uses).
export function chromium() {
  if (process.env.CHROME && existsSync(process.env.CHROME)) return process.env.CHROME;
  try {
    const pw = createRequire(import.meta.url)('playwright-core').chromium.executablePath();
    if (pw && existsSync(pw)) return pw;
  } catch {
    /* no browser installed for it */
  }
  return findChromium({ env: {} });
}
