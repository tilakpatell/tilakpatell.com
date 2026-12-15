// Check every primitive's texture coordinates and compare the material
// layers when source metadata is available. Reads GLB headers only.
//   node scripts/bf2017-layers-audit.mjs public/models/galaxy
//   node scripts/bf2017-layers-audit.mjs <served.glb> <source.glb>
// For a directory, a second directory should mirror the served file names.
// The JSON report separates unavailable evidence from missing layers.
import { closeSync, openSync, readSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { glbJson, jsonLength } from './lib/glb-head.mjs';
import { auditLayers } from './lib/model-faults-layers.mjs';

function read(file) {
  const fd = openSync(file, 'r');
  try {
    const head = Buffer.alloc(20);
    const length = jsonLength(head.subarray(0, readSync(fd, head)));
    if (!length || length + 20 > statSync(file).size) throw new Error(`Invalid GLB header: ${file}`);
    const chunk = Buffer.alloc(length);
    if (readSync(fd, chunk) !== length) throw new Error(`Short GLB header: ${file}`);
    return glbJson(Buffer.concat([head, chunk])).json;
  } finally {
    closeSync(fd);
  }
}

const [input = 'public/models/galaxy', source] = process.argv.slice(2);
const directory = statSync(input).isDirectory();
const files = directory ? readdirSync(input, { recursive: true }).filter((p) => /\.glb$/i.test(p)).sort().map((p) => join(input, p)) : [input];
const report = { files: files.length, primitives: 0, matches: {}, gaps: [] };
for (const file of files) {
  const original = source && (directory ? join(source, relative(input, file)) : source);
  for (const row of auditLayers(read(file), original ? read(original) : undefined)) {
    report.primitives++;
    report.matches[row.match] = (report.matches[row.match] ?? 0) + 1;
    if (row.faults.length) report.gaps.push({ file, ...row });
  }
}
console.log(JSON.stringify(report, null, 2));
