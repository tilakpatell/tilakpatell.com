// Loaded before a lane's own script on the desktop (node --import, by
// scripts/desktop/proof-run.mjs): every Chromium the script launches through
// playwright or playwright-core is moved onto the graphics chip, whatever
// flags the script asked for (most ask for SwiftShader, which is what the
// cloud has), and its renderer string is written to PROOF_RENDERERS, one JSON
// line a launch, so the run can fail one that fell back to software.
//
//   PROOF_CHROME     the browser to drive (the desktop's Chrome)
//   PROOF_RENDERERS  the file the renderers go to
//   PROOF_SUBJECT    the checkout whose playwright is patched

/* global document */
import { appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { gpuArgs } from './proof-gpu.mjs';

const subject = process.env.PROOF_SUBJECT ?? process.cwd();
const require = createRequire(join(subject, 'package.json'));

async function probe(browser) {
  try {
    const page = await browser.newPage();
    const r = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return { renderer: gl ? (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : null };
    });
    await page.close();
    return r;
  } catch (e) {
    return { renderer: null, error: String(e.message ?? e).slice(0, 200) };
  }
}

function patch(name) {
  let mod;
  try {
    mod = require(name);
  } catch {
    return; // the script's checkout has no such package
  }
  const type = mod.chromium;
  if (!type || type.__proof) return;
  const launch = type.launch.bind(type);
  type.launch = async (opts = {}) => {
    const browser = await launch({ ...opts, headless: opts.headless ?? true, executablePath: process.env.PROOF_CHROME || opts.executablePath, args: gpuArgs(opts.args ?? [], { angle: process.env.PROOF_ANGLE || 'd3d11', uncapped: true }) });
    const r = await probe(browser);
    if (process.env.PROOF_RENDERERS) appendFileSync(process.env.PROOF_RENDERERS, `${JSON.stringify({ ...r, version: browser.version(), where: process.argv[1] })}\n`);
    return browser;
  };
  type.__proof = true;
}

patch('playwright-core');
patch('playwright');
