// Regenerate the optional standalone explorer. Run from this repo after npm ci:
// node scripts/astra-explorer.mjs /path/to/astra-universe
// Verify the checked-in output without the source: node scripts/astra-explorer.mjs --verify
// Production needs only the generated public files. No build or client reaches
// into the source repository or needs its credentials.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = resolve(process.argv[2] ?? '../astra-universe');
const rev = 'a9405eea79a0c5eb35ab15815c33041b133496f2';
const css = ['style.css', 'map.css', 'flight.css', 'ground.css'];
const base = join(root, 'public/astra');
const out = join(base, 'explorer');
const digest = data => createHash('sha256').update(data).digest('hex');

function verify() {
  const read = file => readFileSync(join(out, file));
  const { rev: version, assets } = JSON.parse(read('manifest.json'));
  assert.equal(version, rev);
  assert.equal(new Set(assets.map(a => a.path)).size, 75);
  const program = read('explorer.mjs').toString();
  for (const { path, bytes, sha256, url } of assets) {
    const hash = createHash('sha256');
    let count = 0;
    for (const file of [url].flat()) {
      const part = read(file);
      assert.ok(part.length < 25 * 1024 * 1024, file);
      assert.ok(program.includes(file), 'No loader entry for ' + file);
      hash.update(part);
      count += part.length;
    }
    assert.equal(count, bytes, path);
    assert.equal(hash.digest('hex'), sha256, path);
  }
  const page = read('index.html').toString();
  assert.match(page, /import { handheld } from '\/phone.js'/);
  assert.match(page, /location.replace\('\/#\/universe'\)/);
  assert.match(page, /worldCheck\(/);
  assert.match(program, /siteReturn/);
  assert.match(read('credits.txt').toString(), /Data, artwork and software credits/);
  console.log('Verified all', assets.length, 'Astra files including shared textures and joined Earth elevation.');
}

if (process.argv[2] === '--verify') {
  verify();
  process.exit(0);
}

const git = (...args) => execFileSync('git', ['-C', source, ...args], { encoding: 'utf8' });
git('diff', '--exit-code', '--quiet', rev, '--', 'src', 'assets', ...css, 'index.html', 'CREDITS.md', 'OFL.txt');
const paths = git('ls-tree', '-r', '--name-only', rev, 'assets').trim().split('\n');
const text = name => readFileSync(join(source, name), 'utf8');
const store = (path, bytes) => {
  // Normalize line endings in CSS, license notices and bundled shader text.
  if (typeof bytes === 'string') bytes = bytes.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').replace(/^[ \t]+/gm, indent => indent.replaceAll('\t', '  ')).trimEnd() + '\n';
  if (Buffer.byteLength(bytes) >= 25 * 1024 * 1024) throw new Error('Over the hosting limit: ' + path);
  const dest = join(out, path);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, bytes);
};

// Reuse only byte-identical survey and ground textures. The two relief
// maps, for example, serve different shaders despite having the same name.
const shared = new Map();
for (const dir of ['', 'sky/', 'woodland/']) {
  for (const name of readdirSync(join(base, dir)).sort()) {
    if (name.endsWith('.webp')) shared.set(digest(readFileSync(join(base, dir, name))), '../' + dir + name);
  }
}
const lookup = {};
const manifest = [];
let total = 0;
for (const path of paths) {
  if (path.endsWith('.txt')) continue; // bundled with the other license notices
  const bytes = readFileSync(join(source, path));
  const sha256 = digest(bytes);
  const key = basename(path, extname(path));
  total += bytes.length;
  let url = shared.get(sha256);
  if (!url && key === 'earthdem') {
    // Keep the original gzip byte stream. Three ordinary binary downloads
    // fit the host's per-file limit and are decoded together by loadEarth.
    url = [];
    const limit = 16 * 1024 * 1024;
    for (let offset = 0; offset < bytes.length; offset += limit) {
      const part = 'assets/earthdem-' + url.length + '.bin';
      store(part, bytes.subarray(offset, offset + limit));
      url.push(part);
    }
  } else if (!url) {
    // Binary catalogs are decompressed by the viewer, never the HTTP stack.
    url = path.replace(/\.gz$/, '.bin');
    store(url, bytes);
  }
  lookup[key] = url;
  manifest.push({ path, url, bytes: bytes.length, sha256 });
}

const credits = ['CREDITS.md', 'assets/Copernicus-Licence.txt', 'OFL.txt'].map(text);
credits.push(readFileSync(join(root, 'node_modules/three/LICENSE'), 'utf8'));
store('credits.txt', credits.join('\n\n'));
store('manifest.json', JSON.stringify({ rev, assets: manifest }, null, 2) + '\n');
store('explorer.css', css.map(text).join('\n') + '\n#siteReturn{color:var(--gold);display:inline-flex;align-items:center;min-height:44px;text-decoration:none}\n');

// A separate module keeps the site's consent policy available before loading
// the renderer. Both modules use the versions locked in the site's package.
async function bundle(name, entry, transform) {
  const { output } = await build({
    root, configFile: false, publicDir: false, envFile: false, logLevel: 'error',
    resolve: { dedupe: ['three'] },
    plugins: [{ name: 'astra-entry', transform }],
    build: { target: 'es2022', write: false, minify: true, rolldownOptions: {
      input: entry, preserveEntrySignatures: 'strict', output: { format: 'es', codeSplitting: false },
    } },
  });
  if (output.length !== 1 || !output[0].code || output[0].imports.length) throw new Error('Expected standalone ' + name);
  store(name, output[0].code);
}

await bundle('device.mjs', join(root, 'src/lib/device.js'));
await bundle('explorer.mjs', join(source, 'src/main.js'), (code, id) => {
  if (id.endsWith('/src/render.js')) {
    return code.replace('window.ASSETS||{}', JSON.stringify(lookup))
      .replace('loadEarth(assets,gl.capabilities.maxTextureSize)', 'loadEarth(assets, Math.min(window.astraGrid, gl.capabilities.maxTextureSize))');
  }
  if (id.endsWith('/src/earthrelief.js')) {
    return code.replace('async function decode(url){', `async function decode(url){
      if(Array.isArray(url)){
        const parts=await Promise.all(url.map(async path=>{
          const response=await fetch(path)
          if(!response.ok)throw Error('Missing elevation grid')
          return response.blob()
        }))
        return new Blob(parts).stream()
      }`);
  }
  if (id.endsWith('/src/panels.js')) {
    return code.replace('<h3>Graphics</h3>', '<a id="siteReturn" href="/#/universe">← Return to Universe</a><h3>Graphics</h3>');
  }
});

const mb = Math.ceil(total / 1048576) + 2;
const page = text('index.html').replace(/<link rel="stylesheet"[^>]+>\n/g, '')
  .replace(/<script type="importmap">[^]*?<\/script>\n<script type="module"[^>]+><\/script>/, '')
  .replace(',maximum-scale=1,user-scalable=no', '')
  .replace('</head>\n<body>', `<style>
    body{margin:0;background:#05080d;color:#f5f6f8;font:16px/1.6 system-ui}
    #entry{position:absolute;inset:0;display:grid;place-content:center;padding:24px;text-align:center}
    #entry h1{letter-spacing:.25em;font-size:22px}#entry p{max-width:40ch}
    #entry button,#entry a{padding:12px 18px;font:inherit;border:0;cursor:pointer}
    #entry button{background:#e9c28d;color:#090d12;border-radius:24px}#entry a{color:#e9c28d}
    #leave{display:none}
    #load:not([hidden]) + #leave{display:inline-flex;position:fixed;bottom:7%;left:50%;transform:translateX(-50%);z-index:21;
      align-items:center;min-height:44px;color:#e9c28d;padding:0 1em;background:#05080de0;border-radius:24px}
  </style>
</head>
<body>
<section id="entry">
  <h1>ASTRA</h1>
  <p>Preparing the explorer…</p>
  <button hidden>Continue</button>
  <a href="/#/universe">Return to Universe</a>
</section>
<template id="viewer">`)
  .replace('</body>', `<a id="leave" href="/#/universe">← Return to Universe</a>
</template>
<script type="module">
  import { handheld } from '/phone.js';
  const entry = document.getElementById('entry');
  const message = entry.querySelector('p');
  async function start() {
    entry.querySelector('button').hidden = true;
    message.textContent = 'Preparing the explorer…';
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = './explorer.css';
    const styled = new Promise((ok, fail) => { style.onload = ok; style.onerror = fail; });
    document.head.append(style);
    const licenses = document.createElement('pre');
    licenses.hidden = true;
    licenses.id = 'licenses';
    const [, credits] = await Promise.all([styled, fetch('./credits.txt')]);
    if (!credits.ok) throw Error('Missing credits');
    licenses.textContent = await credits.text();
    document.body.append(licenses, document.getElementById('viewer').content);
    await import('./explorer.mjs');
    entry.remove();
  }
  function failed() {
    document.getElementById('load')?.remove();
    message.textContent = 'Astra could not load. Refresh to try again.';
  }
  if (handheld()) {
    location.replace('/#/universe');
  } else {
    try {
      const { device, storageFree, worldCheck } = await import('./device.mjs');
      const dev = device();
      window.astraGrid = dev.tier === 'high' ? 16384 : dev.tier === 'mid' ? 8192 : 4096;
      if (worldCheck(${mb}, dev, await storageFree()).ask) {
        message.textContent = 'The explorer can download up to ${mb} MB of maps, star catalogues and terrain.';
        const proceed = entry.querySelector('button');
        proceed.hidden = false;
        proceed.onclick = () => start().catch(failed);
      } else await start();
    } catch { failed(); }
  }
</script>
</body>`);
if (!page.includes('if (handheld())') || page.includes('src/main.js')) throw new Error('Unexpected viewer shell');
store('index.html', page);
verify();
console.log('Built Astra', rev, manifest.length, 'runtime assets,', manifest.filter(a => String(a.url).startsWith('../')).length, 'shared.');
