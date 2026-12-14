// Run node scripts/astra-assets.mjs from any directory. Review changes to
// the bake, packing and measurements before updating a master fingerprint.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { checkWoodland } from './astra-woodland-check.mjs';

const root = new URL('../public/astra/', import.meta.url);
// Width, height, encoded bytes, SHA-256. Use the original encoded samples:
// the material shader handles pigment, all other channels are raw data.
const masters = {
  'forestfloor.webp': [4096, 4096, 4207348, 'eec174d85a838410d1ca6fd42608a5824a38f9b7fb4742458e765dec28f0909c'],
  'forestnormal.webp': [4096, 4096, 7674090, 'afb452a2b70d37f3882a4c1e43f11e5d795061decb3c39d4e49a2dce80cc6246'],
  'galaxy-turbulence.webp': [512, 512, 561288, '117d716aca3639ed38571425aa78e9e6fc20778e620886ac655a9a6ddd66d7b3'],
  'galactic16.webp': [8192, 5504, 8789202, 'b9728d382782c4ee9f3852cd4bfff7e49eb94b6486d6adab75a1e86a4eabc305'],
  'melt.webp': [4096, 4096, 6331570, '567e11bb734e193b4d24ee05f5e8151cf9a197c45f7f7441d275b0d3dde16993'],
  'meltgrain.webp': [4096, 4096, 12676096, 'a862573fdca56c1a171896795f8da81af4d62ec0d83f24d8f5e40f5e61111d79'],
  'relief.webp': [4096, 4096, 25465182, '8b9b47a5966ad684392fa804c3f6fe98fb1e377edcc1d4f83840d1dd3a6fa865'],
  // (Mid's and Low's, halved from the master: scripts/astra-relief-tiers.mjs)
  'relief-sm.webp': [2048, 2048, 7991664, '7e56babfd7ac9ecd650beb2051f5b8cd185b1fd4ae22eb667eae78090101e78a'],
  'relief-xs.webp': [1024, 1024, 2176018, 'dec2bb120172a366aaf19216c31ee3ce9575ec9048d87189ee975372524b69e5'],
  'seadetail.webp': [4096, 4096, 5862004, '189d9d595247feb616fd4f6d4e4d82a0e1d63595cadfa1b9bcf40103f0d40209'],
  'strata.webp': [4096, 4096, 5105160, '87551c421c4ecb510678a2f9203f1e396e4f28aa1b208bc5a77f3ca7196b86a1'],
  'stratanormal.webp': [4096, 4096, 6824572, '27b1b86f85973ad8119acb75dbec35788a3b1e04d113e7216be62e9fda2c8dfc'],
  'weather-sm.webp': [2048, 1024, 2160364, '75383bae809fe9f9fbccfd224c69d6c7d3d5c855fe4f9a90f637b8ad3f9d1474'],
  'weather.webp': [4096, 2048, 4851764, '31dd73905c13521fb36c0b4f52e59dd0e7e24476e4fa2424bf02559530f8c797'],
  // The flight ground's scans as Mid and Low draw them: each master's own
  // mip at 1024 and 512 (scripts/astra-ground-copies.mjs makes them).
  'forestfloor-md.webp': [1024, 1024, 576610, '153db94d24fccc1bdbcfeb3f6e30293ab24d3ef25011ccda9ced3542827921f8'],
  'forestfloor-sm.webp': [512, 512, 138922, 'f0e759b2475cb908773f0853eee678f5b0f60423b491f25da33ea78fd7d053d1'],
  'forestnormal-md.webp': [1024, 1024, 731918, '139e3783c866bfc45f90ca96b85ae372b21c7470473cdbb2baefa7b73c3e1412'],
  'forestnormal-sm.webp': [512, 512, 166924, '4bdfa290dec41136b98f69ad0b39f69d91064a41262ad8a4af7f1757ced50f76'],
  'melt-md.webp': [1024, 1024, 415652, 'ffd9156bd4b6ec44cfc13553c99d0d2c77f5aa73f4f08905efcbeaf4005b497e'],
  'melt-sm.webp': [512, 512, 127400, '7b80d7c447fc14af424587ba100e74447c8d5e6064b3ce69e044559e0e312279'],
  'meltgrain-md.webp': [1024, 1024, 612704, 'cfe28d9c6432e4bc43f5b1c2606cedf2a739b4a8758b2c26cd8dd04c30fe0cb3'],
  'meltgrain-sm.webp': [512, 512, 146178, 'e6083b3bb7d76bb6f1e027fee2e16d07f0c71df599508bcaadf2112eaa7a8189'],
  'strata-md.webp': [1024, 1024, 515662, 'b3de1c3e92743d2b51db79f0c4acf6dea85c710678fe301bee0de239513e00d7'],
  'strata-sm.webp': [512, 512, 126414, 'a50b2e9d51a45dbf5d11bb578a3c6d7fefd3af60abcc4a8eacdc0da68ae434be'],
  'stratanormal-md.webp': [1024, 1024, 594078, '7d1a39034274d5f4374a917d8fb658f730292e3603b0a0265957b793f2155dc8'],
  'stratanormal-sm.webp': [512, 512, 143174, '40a1b90334b2a5e6766166da1e1740d18d09ae921b8a8c5b7db831b82ef13ee5'],
  // The scans' measured heights, for the relief the ground draws per pixel
  // (scripts/astra-scan-heights.mjs: Poly Haven's displacement, lossless).
  'forestheight.webp': [4096, 4096, 4991470, 'e1099bad1b60dba9b2244101e1b191d7ac2875aa8f8f60c3afd3596ee9c7bff9'],
  'forestheight-md.webp': [1024, 1024, 529720, 'a8b7a81865a7fffad6e6f42e3eae798e042dda9cc88a17caad8b1a0c3ec47d8a'],
  'forestheight-sm.webp': [512, 512, 148038, '45b8f574246b2c2c600f9caaacc977eeae376c5cc23d2c6e27a55d5b8554d39f'],
  'strataheight.webp': [4096, 4096, 2369400, '3e2e254f36c0ddffb881d6e136533e11cacd5c9c27e355d79cc38120ff498f37'],
  'strataheight-md.webp': [1024, 1024, 243958, '93e4cc79601a26c3e6b310660e5064a81768503da6b42aafc9a35512719c267a'],
  'strataheight-sm.webp': [512, 512, 77194, 'f44f6832ec6dfa2d33bc1bb64b39bbb386594942bc45fdba1dd0702f55f50487'],
};

function check(ok, message) {
  if (!ok) throw new Error(message);
}

// In file order the top strip's right edge overlaps the bottom strip's
// left edge. TextureLoader flips rows once for surveyLight().
function survey(data, w, h) {
  let error = 0;
  for (let y = 0; y < h / 2; y++) {
    const a = 3 * ((y + 1) * w - 16);
    const b = 3 * ((y + h / 2) * w);
    for (let i = 0; i < 48; i++) error += Math.abs(data[a + i] - data[b + i]);
  }
  // Lossy WebP encodes the two edges independently.
  const mae = error / (h / 2 * 48);
  check(mae < 3, 'survey tile order or 16-column overlap is wrong');
  return 'overlap MAE ' + mae.toFixed(2);
}

// The weather bake flips rows before encoding. Address the blue channel
// in GL coordinates. Both tiers must carry the exact same two volumes.
function weather(data, w, h) {
  const blue = (x, y) => data[3 * ((h - 1 - y) * w + x) + 2];
  const volume = Buffer.alloc(2 * 64 ** 3);
  let p = 0;
  for (const offset of [0, 1024]) {
    for (let z = 0; z < 64; z++) {
      const x = offset + 66 * (z % 15), y = 66 * Math.floor(z / 15);
      let lo = 255, hi = 0;
      for (let j = 0; j < 64; j++) {
        check(blue(x, y + j) === blue(x + 64, y + j) &&
          blue(x + j, y) === blue(x + j, y + 64), 'broken volume border at ' + [x, y]);
        for (let i = 0; i < 64; i++) {
          const v = blue(x + i, y + j);
          volume[p++] = v;
          lo = Math.min(v, lo);
          hi = Math.max(v, hi);
        }
      }
      check(hi - lo > 64 && blue(x, y) === blue(x + 64, y + 64), 'flat or flipped slice at ' + [x, y]);
    }
  }
  return volume;
}


// Compare the tile join to interior one-pixel steps. Elevation should
// continue across both edges. Weather only wraps in longitude.
function joinRatio(data, w, h, c, vertical = false) {
  const stride = vertical ? 3 * w : 3;
  const step = vertical ? 3 : 3 * w;
  const size = vertical ? h : w;
  const rows = vertical ? w : h;
  let join = 0, interior = 0;
  for (let i = 0; i < rows; i++) {
    const p = i * step + c;
    join += Math.abs(data[p] - data[p + (size - 1) * stride]);
    for (let j = 0; j < 128; j++) {
      const a = p + Math.floor((j + .5) * size / 128) * stride;
      interior += Math.abs(data[a] - data[a + stride]);
    }
  }
  return 128 * join / interior;
}

function channels(data) {
  const count = data.length / 3;
  return [0, 1, 2].map(c => {
    let sum = 0, squares = 0;
    for (let i = c; i < data.length; i += 3) {
      const v = data[i];
      sum += v;
      squares += v * v;
    }
    const mean = sum / count, sd = Math.sqrt(squares / count - mean * mean);
    check(sd > 4, 'flat channel ' + 'RGB'[c]);
    return mean.toFixed(2) + '±' + sd.toFixed(2);
  }).join(' ');
}

async function audit() {
  const files = (await readdir(root)).filter(n => /\.webp$/i.test(n));
  const unexpected = files.filter(n => !Object.hasOwn(masters, n));
  const errors = unexpected.map(n => 'unlisted WebP ' + n);
  let volume, total = 0;
  // Decode sequentially. The survey alone occupies 129 MiB as RGB8.
  for (const [name, [w, h, bytes, hash]] of Object.entries(masters)) {
    try {
      check(files.includes(name), 'missing file');
      const file = await readFile(new URL(name, root));
      total += file.length;
      check(file.length < 25 * 1024 * 1024, 'file must be smaller than 25 MiB');
      const image = sharp(file, { failOn: 'warning' });
      const m = await image.metadata();
      check(m.format === 'webp' && (m.pages ?? 1) === 1, 'expected still WebP');
      check(m.width === w && m.height === h, 'expected ' + w + 'x' + h + ', found ' + m.width + 'x' + m.height);
      check(m.channels === 3 && m.depth === 'uchar' && !m.hasProfile && (m.orientation ?? 1) === 1,
        'expected unprofiled, upright RGB8');
      if (name.startsWith('relief') || name.includes('height') || name === 'galaxy-turbulence.webp' || name.startsWith('weather')) {
        check(file.toString('ascii', 12, 16) === 'VP8L', 'expected lossless packed WebP');
      }
      const data = await image.raw().toBuffer();
      check(data.length === w * h * 3, 'incomplete decode');
      const stats = channels(data);
      let extra = '';
      if (name === 'galactic16.webp') extra = survey(data, w, h);
      if (name.startsWith('relief')) {
        const x = joinRatio(data, w, h, 0), y = joinRatio(data, w, h, 0, true);
        check(x < 2 && y < 2, 'discontinuous height at relief tile edge');
        extra = 'height seam X/Y ' + x.toFixed(2) + '/' + y.toFixed(2) + 'x';
      }
      if (name.startsWith('weather')) {
        const tiles = weather(data, w, h);
        check(!volume || tiles.equals(volume), 'volume differs between weather tiers');
        volume = tiles;
        const seam = [0, 1].map(c => joinRatio(data, w, h, c));
        extra = '128 slices, longitude seam R/G ' + seam.map(n => n.toFixed(2)).join('/') + 'x';
        check(Math.max(...seam) < 3, 'discontinuous weather at the longitude wrap');
      }
      console.log(name, w + 'x' + h, file.length, 'bytes, RGB mean±SD', stats, extra);
      const digest = createHash('sha256').update(file).digest('hex');
      check(file.length === bytes && digest === hash, 'master changed, got ' + file.length + ' bytes SHA-256 ' + digest);
    } catch (e) {
      errors.push(name + ' — ' + e.message);
    }
  }
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('Verified', files.length, 'Astra masters,', total, 'bytes');
  }
}

await audit();
await checkWoodland();
