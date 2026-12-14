// One model on its own at a fixed pose and light (model.html: the hall sky's
// 2,048 light and a key light), for a before and after of a file a level
// fetches: the archive's keepsakes, #2453. SwiftShader: pictures, never
// frame times. The JPEGs are written beside this file.
//
//   node docs/superpowers/evidence/asset-census/skies/model-shot.mjs '[["keepsake-owl-before","models/hogwarts/props/owl.lo.glb"],["keepsake-owl-after","models/hogwarts/props/owl.glb"]]'
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFile } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const REPO = resolve(HERE, '../../../../..');
// (the machine's Chromium; CHROME overrides)
const found = existsSync('/opt/pw-browsers') ? readdirSync('/opt/pw-browsers').filter((d) => d.startsWith('chromium-')).map((d) => `/opt/pw-browsers/${d}/chrome-linux64/chrome`) : [];
const exe = [process.env.CHROME, '/opt/pw-browsers/chromium', ...found].find((p) => p && existsSync(p));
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
srv.listen(8766, async () => {
  const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  for (const [name, file] of JSON.parse(process.argv[2])) {
    await p.goto(`http://localhost:8766/model.html?glb=/public/${file}`);
    await p.waitForFunction(() => document.title.startsWith('done'), null, { timeout: 180000 });
    console.log(name, await p.title(), 'triangles');
    await p.screenshot({ path: join(HERE, `${name}.jpg`), type: 'jpeg', quality: 88 });
  }
  await b.close();
  srv.close();
});
