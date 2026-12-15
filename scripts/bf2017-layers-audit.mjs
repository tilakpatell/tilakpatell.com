// Check every primitive's texture coordinates and compare the material
// layers when source metadata is available. Reads GLB headers only.
//   node scripts/bf2017-layers-audit.mjs public/models/galaxy
//   node scripts/bf2017-layers-audit.mjs <served.glb> <source.glb>
// For a directory, a second directory should mirror the served file names.
// The JSON report separates unavailable evidence from missing layers.
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { glbFile } from './lib/glb-file.mjs';
import { auditLayers } from './lib/model-faults-layers.mjs';

function read(file) {
  const model = glbFile(file);
  if (!model) throw new Error(`Invalid GLB header: ${file}`);
  return model.json;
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
