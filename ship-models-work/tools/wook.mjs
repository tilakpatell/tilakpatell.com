// wook.mjs <ship> "<page title>" [max]  → refs/<ship>/NN.<ext> + refs/<ship>/sources.json (every image on that Wookieepedia page, biggest first)
import fs from 'node:fs';
const [ship, title, max = 14] = process.argv.slice(2);
const A = 'https://starwars.fandom.com/api.php?format=json&action=query';
const j = async (u) => (await fetch(u, { headers: { 'User-Agent': 'refs-fetch/1.0' } })).json();
const pg = Object.values((await j(`${A}&redirects=1&prop=images&imlimit=100&titles=${encodeURIComponent(title)}`)).query.pages)[0];
const files = (pg.images ?? []).map((i) => i.title).filter((t) => /\.(png|jpe?g|webp)$/i.test(t) && !/logo|icon|symbol|Insignia|Canon|Legends|Premium|OneWiki|Tab-|Starwars-|DisneyPlus|Sw_|Hide|Wikipedia/i.test(t));
const out = []; fs.mkdirSync(`refs/${ship}`, { recursive: true });
for (let i = 0; i < files.length; i += 40) {
  const q = await j(`${A}&prop=imageinfo&iiprop=url|size&titles=${encodeURIComponent(files.slice(i, i + 40).join('|'))}`);
  for (const p of Object.values(q.query.pages)) { const ii = p.imageinfo?.[0]; if (ii && ii.width >= 500) out.push({ title: p.title, url: ii.url, w: ii.width, h: ii.height, page: `https://starwars.fandom.com/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}` }); }
}
out.sort((a, b) => b.w * b.h - a.w * a.h);
const keep = out.slice(0, +max);
for (const [k, e] of keep.entries()) {
  const ext = e.url.match(/\.(png|jpe?g|webp)/i)[1].toLowerCase(); e.file = `${String(k).padStart(2, '0')}.${ext}`;
  fs.writeFileSync(`refs/${ship}/${e.file}`, Buffer.from(await (await fetch(e.url, { headers: { 'User-Agent': 'refs-fetch/1.0' } })).arrayBuffer()));
}
fs.writeFileSync(`refs/${ship}/sources.json`, JSON.stringify(keep, null, 1));
console.log(ship, pg.title, `${files.length} images on the page, kept ${keep.length}`);
