// A photograph of a nebula read by the measures the check reads a frame by,
// so a limit in scripts/lib/nebula-shots.mjs's `round` is a photograph's
// number and not a guess:
//
//   node scripts/nebula-photo.mjs <picture>… [--width 640] [--floor 30] [--median 0]
//
// Each picture is brought to --width across (never up), its stars taken out by
// a median of --median pixels where asked (a whole remnant against a field of
// stars: 7), and what is brighter than --floor of 255 is the gas. Printed for
// each: how much of the frame is gas, the share of the gas with a channel at
// 250 or over, its hue's spread and the share with colour at all
// (lib/nebula-colour.mjs's colourOf), and its figure, fill and rim spread
// (figureOf, over its light above the floor), which mean something only for
// a picture that holds the whole of the thing.
import sharp from 'sharp';
import { colourOf, figureOf } from './lib/nebula-colour.mjs';

const files = [];
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) args[argv[i].slice(2)] = argv[++i];
  else files.push(argv[i]);
}
const width = Number(args.width ?? 640);
const floor = Number(args.floor ?? 30);
const median = Number(args.median ?? 0);
if (!files.length) throw new Error('no picture named');
for (const file of files) {
  let picture = sharp(file, { limitInputPixels: false }).resize({ width, withoutEnlargement: true });
  if (median > 0) picture = picture.median(median);
  const { data, info } = await picture.removeAlpha().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = new Uint8Array(info.width * info.height);
  const light = new Float64Array(mask.length);
  for (let p = 0; p < mask.length; p++) {
    const l = 0.2126 * data[p * 4] + 0.7152 * data[p * 4 + 1] + 0.0722 * data[p * 4 + 2];
    if (l > floor) {
      mask[p] = 1;
      light[p] = l - floor;
    }
  }
  const colour = colourOf(data, mask);
  const figure = figureOf(light, info.width);
  const put = (v) => (v === null || v === undefined ? 'none' : v.toFixed(3));
  console.log(`${file}\n  ${info.width} × ${info.height}, gas ${put(colour.n / mask.length)} of the frame; clipped ${put(colour.white)}, hue spread ${put(colour.hue)}, coloured ${put(colour.coloured)}; fill ${put(figure?.fill)}, rim spread ${put(figure?.rimSpread)}`);
}
