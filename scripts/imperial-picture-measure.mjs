// The tour's pictures in numbers: for each shot of scripts/imperial-tour-check.mjs, what a look at it
// should not be trusted to say. Read below the HUD's rows and above its foot (the middle band of the
// frame), on the 8-bit picture as the visitor's screen shows it.
//
//   node scripts/imperial-picture-measure.mjs <a folder of shots> [--match bridge] [--json out.json]
//
//   mean      the mean luma, 0 … 255
//   crushed   the share of pixels under 6 (nothing can be read in them)
//   clipped   the share over 249 (a lamp's face may clip; a wall may not)
//   spread    the 95th percentile less the 5th: a washed picture has a low one with a high floor
//   floor     the 5th percentile: haze laid over a room lifts it
//   cast      the mean of blue less red over the mean luma: 0 is grey, over 0.15 reads as a blue room
//   detail    the mean absolute second difference of luma in the mid-tones (20 … 200): flat,
//             untextured walls give a low one
import { readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

export async function measure(file) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const y0 = Math.round(h * 0.27), y1 = Math.round(h * 0.89);
  const hist = new Uint32Array(256);
  const luma = new Float32Array(w * h);
  let n = 0, sum = 0, cast = 0, detail = 0, mids = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      luma[y * w + x] = l;
      hist[Math.round(l)]++;
      sum += l;
      cast += data[i + 2] - data[i];
      n++;
    }
  }
  for (let y = y0 + 1; y < y1 - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const l = luma[y * w + x];
      if (l < 20 || l > 200) continue;
      detail += Math.abs(4 * l - luma[y * w + x - 1] - luma[y * w + x + 1] - luma[(y - 1) * w + x] - luma[(y + 1) * w + x]);
      mids++;
    }
  }
  const at = (share) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) if ((acc += hist[v]) >= share * n) return v;
    return 255;
  };
  const share = (lo, hi) => {
    let acc = 0;
    for (let v = lo; v <= hi; v++) acc += hist[v];
    return acc / n;
  };
  const r = (x, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
  return { mean: r(sum / n), crushed: r(share(0, 5), 3), clipped: r(share(250, 255), 3), floor: at(0.05), spread: at(0.95) - at(0.05), cast: r(cast / Math.max(1, sum), 3), detail: r(detail / Math.max(1, mids), 2) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const dir = resolve(argv[0] ?? 'lab/imperial');
  const opt = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
  const match = opt('--match');
  const files = (await readdir(dir)).filter((f) => f.endsWith('.jpg') && (!match || f.includes(match))).sort();
  const rows = [];
  for (const f of files) rows.push({ shot: f, ...(await measure(join(dir, f))) });
  console.log('| shot | mean | crushed | clipped | floor | spread | cast | detail |\n| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const r of rows) console.log(`| ${r.shot.replace('.jpg', '')} | ${r.mean} | ${(r.crushed * 100).toFixed(1)}% | ${(r.clipped * 100).toFixed(1)}% | ${r.floor} | ${r.spread} | ${r.cast} | ${r.detail} |`);
  if (opt('--json')) await writeFile(resolve(opt('--json')), JSON.stringify(rows, null, 2));
}
