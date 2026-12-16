// tan.mjs <in.glb> <out.glb>: MikkTSpace tangents on every textured primitive (unwelded then re-welded), re-quantized and meshopt'd
import fs from 'node:fs';
import { io } from '/home/user/tilakpatell.com/scripts/gen3d/web.mjs';
import { dequantize, tangents, unweld, weld, quantize, meshopt, reorder } from '/home/user/tilakpatell.com/node_modules/@gltf-transform/functions/dist/index.js';
import { createRequire } from 'node:module';
import * as mikk from 'mikktspace';
const { MeshoptEncoder } = createRequire('/home/user/tilakpatell.com/')('meshoptimizer');
const [inF, outF] = process.argv.slice(2);
const nio = await io(); const doc = await nio.read(inF);
await doc.transform(dequantize(), unweld(), tangents({ generateTangents: mikk.generateTangents, overwrite: true }), weld(), reorder({ encoder: MeshoptEncoder }), quantize(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
fs.writeFileSync(outF, await nio.writeBinary(doc));
console.log(outF, (fs.statSync(outF).size / 1e6).toFixed(2), 'MB');
