// The skies' light before and after (2026-12-14): a chrome, a brushed and a
// glass sphere lit by a sky's 512 env.hdr and its 2,048 env-hq.hdr at the same
// pose, in headless Chromium (SwiftShader: pictures, never frame times).
//
//   node docs/superpowers/evidence/asset-census/skies/shot.mjs '[["kaon-512","games/hdri/kaon.hdr"],["kaon-2048","games/hdri/kaon-hq.hdr"]]'
//
// A name with "close" in it looks at the chrome sphere close up. The PNGs are
// written beside this file and are not committed.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFile } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// (the machine's Chromium, as scripts/cockpit-shots.mjs finds it; CHROME overrides)
const found = existsSync('/opt/pw-browsers') ? readdirSync('/opt/pw-browsers').filter((d) => d.startsWith('chromium-')).map((d) => `/opt/pw-browsers/${d}/chrome-linux64/chrome`) : [];
const exe = [process.env.CHROME, '/opt/pw-browsers/chromium', ...found].find((p) => p && existsSync(p));
const HERE = fileURLToPath(new URL('.', import.meta.url));
const REPO = resolve(HERE, '../../../../..');
const roots = { '/three/': join(REPO, 'node_modules/three/'), '/public/': join(REPO, 'public/'), '/': HERE };
const type = (f) => (f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream');
const srv = createServer((q, s) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  const k = Object.keys(roots).find((r) => u.startsWith(r));
  const f = join(roots[k], u.slice(k.length));
  readFile(f, (e, b) => {
    if (e) return s.writeHead(404).end();
    s.writeHead(200, { 'content-type': type(f) }).end(b);
  });
});
srv.listen(8765, async () => {
  const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  for (const [name, file] of JSON.parse(process.argv[2])) {
    await p.goto(`http://localhost:8765/page.html?hdr=/public/${file}${name.includes('close') ? '&close=1' : ''}`);
    await p.waitForFunction(() => document.title.startsWith('done'), null, { timeout: 120000 });
    console.log(name, await p.title());
    await p.screenshot({ path: join(HERE, `${name}.png`) });
  }
  await b.close();
  srv.close();
});
