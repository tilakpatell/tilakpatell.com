// A sheet of generated stations' insides, as floor plans: each family at
// each size (universe/places/interior.js's interiorOf), the rooms coloured by
// kind and named, the doors in yellow, your ship's pad a red dot, the bay's
// open side to space at the bottom. For looking at, not a check: the tests
// beside interior.js hold the rules.
//
//   node scripts/interior-plans.mjs [--seed 4242] [--out docs/superpowers/evidence/station-interiors/plans.svg]
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, '')] = argv[i + 1];
const seed = Number(args.seed ?? 4242);
const out = resolve(ROOT, args.out ?? 'docs/superpowers/evidence/station-interiors/plans.svg');

const { createServer } = await import('vite');
const server = await createServer({ root: ROOT, server: { middlewareMode: true, hmr: false, watch: null }, logLevel: 'error', appType: 'custom' });
const { interiorOf } = await server.ssrLoadModule('/src/components/universe/places/interior.js');
await server.close();

const COLOUR = { bay: '#4670a0', lobby: '#6e6e78', concourse: '#96825a', exchange: '#5a966e', bar: '#aa5a6e', workshop: '#966e46', observation: '#5096aa' };
const CELL = 420;
const sheet = [];
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
let i = 0;
for (const family of ['own', 'rm', 'sw'])
  for (const [size, type] of [
    ['small', 'frontier'],
    ['middle', 'mining'],
    ['big', 'research'],
  ]) {
    const s = interiorOf({ seed, type, family, size });
    const [cx, cy] = [(i % 3) * CELL, Math.floor(i / 3) * CELL];
    i++;
    const xs = s.rooms.flatMap((r) => [r.x - r.w / 2, r.x + r.w / 2]);
    const zs = s.rooms.flatMap((r) => [r.z - r.d / 2, r.z + r.d / 2]);
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const k = Math.min((CELL - 40) / (x1 - x0), (CELL - 70) / (z1 - z0));
    const ox = cx + (CELL - (x1 - x0) * k) / 2 - x0 * k;
    const oy = cy + 40 + (CELL - 70 - (z1 - z0) * k) / 2 - z0 * k;
    sheet.push(`<text x="${cx + 10}" y="${cy + 22}" fill="#ffdca0" font-size="14" font-weight="bold">${esc(`${family} · ${size} · ${type}`)}</text>`);
    for (const r of s.rooms) {
      const [rx, rz] = [ox + (r.x - r.w / 2) * k, oy + (r.z - r.d / 2) * k];
      sheet.push(`<rect x="${rx.toFixed(1)}" y="${rz.toFixed(1)}" width="${(r.w * k).toFixed(1)}" height="${(r.d * k).toFixed(1)}" fill="${COLOUR[r.kind] ?? '#785a96'}" stroke="#e6e6e6"/>`);
      sheet.push(`<text x="${(rx + 3).toFixed(1)}" y="${(rz + 13).toFixed(1)}" fill="#fff" font-size="11">${esc(r.name)}</text>`);
    }
    for (const d of s.doors) {
      const [x, z, h] = [ox + d.x * k, oy + d.z * k, (d.w / 2) * k];
      const [a, b] = d.axis === 'x' ? [`${x - h},${z}`, `${x + h},${z}`] : [`${x},${z - h}`, `${x},${z + h}`];
      sheet.push(`<polyline points="${a} ${b}" stroke="#ffe650" stroke-width="4"/>`);
    }
    const pad = s.spots.pad;
    sheet.push(`<circle cx="${(ox + pad.x * k).toFixed(1)}" cy="${(oy + pad.z * k).toFixed(1)}" r="5" fill="#ff5a3c"/>`);
    const bay = s.rooms.find((r) => r.id === 'bay');
    sheet.push(`<text x="${(ox + (bay.x - bay.w / 2) * k + 3).toFixed(1)}" y="${(oy + (bay.z + bay.d / 2) * k + 14).toFixed(1)}" fill="#a0c8ff" font-size="11">open to space ↓</text>`);
  }
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CELL * 3}" height="${CELL * 3}" font-family="sans-serif"><rect width="100%" height="100%" fill="#12141a"/>${sheet.join('')}</svg>\n`;
await mkdir(dirname(out), { recursive: true });
await writeFile(out, svg);
console.log(`wrote ${out}`);
