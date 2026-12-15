// The picture sheet of the way into a planet's air: the shots scripts/entry-volume-shots.mjs took, grouped
// (the reference first, then the new, never side by side), each labelled with its moment, its level, its
// frame, its lens and its angle, under a title. Laid out as a page and photographed by Chromium.
//   node scripts/entry-volume-sheet.mjs <shots folder> <out.jpg> [--title "…"] [--groups before:Reference,after:New]
//     [--width 1600] [--quality 82] [--reference <picture>,<picture>] [--reference-label "…"]
// Each group holds the shots whose name starts with its tag, a row a level and frame, in the order of the
// moments (burn, peak, cloud, white, held). Fails when a group has no shot.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const [dir, out] = args;
if (!dir || !out) {
  console.error('usage: node scripts/entry-volume-sheet.mjs <shots folder> <out.jpg> [--title …] [--groups tag:Label,…]');
  process.exit(2);
}
const title = flag('--title', 'The way into a planet’s air');
const width = Number(flag('--width', '1600'));
const quality = Number(flag('--quality', '82'));
const groups = flag('--groups', 'before:Reference: the entry as it was,after:New: the plasma and the cloud as volumes')
  .split(/,(?=[a-z0-9-]+:)/)
  .map((g) => {
    const [tag, ...label] = g.split(':');
    return { tag, label: label.join(':') };
  });
const ORDER = ['burn', 'peak', 'deck', 'cloud', 'white', 'held'];
// (the look the owner held up, first and apart: pictures by path, each captioned by its file's name)
const reference = flag('--reference', '').split(',').filter(Boolean).map((f) => resolve(f));
const referenceLabel = flag('--reference-label', 'Reference: the home hangar');
const LEVELS = ['ultra', 'high', 'mid', 'low'];

const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
const shots = files.map((f) => ({ file: f, ...JSON.parse(readFileSync(join(dir, f), 'utf8')) })).map((s) => ({ ...s, png: resolve(dir, s.file.replace('.json', '.png')) }));
const aspect = (s) => {
  const [w, h] = s.size;
  const r = w / h;
  return Math.abs(r - 16 / 9) < 0.02 ? '16:9' : Math.abs(r - 4 / 3) < 0.02 ? '4:3' : Math.abs(r - 16 / 10) < 0.02 ? '16:10' : Math.abs(r - 21 / 9) < 0.03 ? '21:9' : `${w}×${h}`;
};
// (each picture carried in the page itself: a page set from a string reads no file of the disk)
const inline = (f) => `data:image/${f.endsWith('.png') ? 'png' : 'jpeg'};base64,${readFileSync(f).toString('base64')}`;
const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
let failed = false;
const sections = groups.map(({ tag, label }) => {
  const mine = shots.filter((s) => s.tag === tag);
  if (!mine.length) {
    console.error(`no shots for ${tag}`);
    failed = true;
  }
  const rows = new Map();
  for (const s of mine) {
    const key = `${s.quality} · ${aspect(s)}`;
    if (!rows.has(key)) rows.set(key, { key, level: s.quality, list: [] });
    rows.get(key).list.push(s);
  }
  const sorted = [...rows.values()].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.key.localeCompare(b.key));
  const html = sorted
    .map((r) => {
      const tiles = r.list
        .sort((a, b) => ORDER.indexOf(a.moment) - ORDER.indexOf(b.moment))
        .map((s) => {
          const fx = s.fx ? `burn ${s.fx.burn.toFixed(2)} · cloud ${s.fx.cloud.toFixed(2)} · white ${s.fx.white.toFixed(2)}${s.fx.murk != null ? ` · murk ${s.fx.murk.toFixed(2)}` : ''}` : '';
          return `<figure><img src="${inline(s.png)}"><figcaption><b>${esc(s.moment)}</b> · ${s.lens} mm · ${s.pitch}° pitch · t ${s.tau.toFixed(2)} s<br><span>${esc(fx)}</span></figcaption></figure>`;
        })
        .join('');
      return `<div class="row"><h3>${esc(r.key)}</h3><div class="tiles">${tiles}</div></div>`;
    })
    .join('');
  return `<section><h2>${esc(label)}</h2>${html}</section>`;
});
if (failed) process.exit(1);
if (reference.length) {
  const tiles = reference.map((f) => `<figure><img src="${inline(f)}"><figcaption><b>${esc(f.split('/').pop())}</b></figcaption></figure>`).join('');
  sections.unshift(`<section><h2>${esc(referenceLabel)}</h2><div class="row"><div class="tiles">${tiles}</div></div></section>`);
}
const ship = shots[0]?.ship ?? '';
const body = shots[0]?.body ?? '';
const page = `<!doctype html><meta charset="utf-8"><style>
body { margin: 0; padding: 28px 32px; background: #0d1014; color: #e8ecf1; font: 14px/1.35 system-ui, sans-serif; width: ${width - 64}px; }
h1 { font-size: 26px; margin: 0 0 4px; } p.sub { margin: 0 0 18px; color: #a7b0bb; }
h2 { font-size: 19px; margin: 22px 0 8px; border-bottom: 1px solid #2a313a; padding-bottom: 4px; }
h3 { font-size: 13px; margin: 10px 0 6px; color: #b9c3cf; text-transform: uppercase; letter-spacing: 0.06em; }
.tiles { display: flex; flex-wrap: wrap; gap: 10px; } figure { margin: 0; width: calc((100% - 30px) / 4); }
img { width: 100%; display: block; border-radius: 3px; } figcaption { font-size: 12px; margin-top: 4px; } figcaption span { color: #8f9aa6; }
</style><h1>${esc(title)}</h1><p class="sub">The map’s dive into ${esc(body)}, the ${esc(ship)} flown, shot by scripts/entry-volume-shots.mjs on a paused clock in software GL. The reference first, the new after it; each picture’s lens is on a 24 mm-high frame, its pitch against the ground’s level.</p>${sections.join('')}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/opt/pw-browsers/chromium' });
const tab = await browser.newPage({ viewport: { width, height: 800 } });
await tab.setContent(page, { waitUntil: 'load' });
await tab.screenshot({ path: out, type: 'jpeg', quality, fullPage: true });
await browser.close();
console.log('wrote', out);
