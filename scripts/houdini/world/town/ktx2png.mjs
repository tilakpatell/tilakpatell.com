// One KTX2 (basis) file to PNG, RGBA.   node ktx2png.mjs IN.ktx2 OUT.png
// The models lane's decode.mjs does this inside GLBs; this is for a map a GLB lost (the game's poster atlas 01).
import { createRequire } from 'node:module';
import fs from 'node:fs';
const req = createRequire('C:/Users/tilak/src/tilakpatell.com/package.json');
const sharp = req('sharp');
const _m = { exports: {} };
new Function('module', 'exports', '__filename', '__dirname', 'require', fs.readFileSync('C:/Users/tilak/src/tilakpatell.com/node_modules/three/examples/jsm/libs/basis/basis_transcoder.js', 'utf8'))(_m, _m.exports, 'basis_transcoder.js', 'C:/tmp/', req);
const basis = await _m.exports({ wasmBinary: fs.readFileSync('C:/Users/tilak/src/tilakpatell.com/node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm') });
basis.initializeBasis();
const [src, dst] = process.argv.slice(2);
const k = new basis.KTX2File(new Uint8Array(fs.readFileSync(src)));
if (!k.isValid() || !k.startTranscoding()) throw new Error('bad ktx2 ' + src);
const w = k.getWidth(), h = k.getHeight();
const buf = new Uint8Array(k.getImageTranscodedSizeInBytes(0, 0, 0, 13));
if (!k.transcodeImage(buf, 0, 0, 0, 13, 0, -1, -1)) throw new Error('transcode ' + src);
await sharp(Buffer.from(buf), { raw: { width: w, height: h, channels: 4 } }).png().toFile(dst);
console.log('ok', dst, w, h);
