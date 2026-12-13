// A .cpuprofile's functions by their own time: node prof.mjs <file> [path filter] [rows]
import { readFileSync } from 'node:fs';

const [file, filter, rows = 25] = process.argv.slice(2);
const p = JSON.parse(readFileSync(file, 'utf8'));
const re = filter ? new RegExp(filter) : null;
const nodes = new Map(p.nodes.map((n) => [n.id, n]));
const own = new Map();
let total = 0;
p.samples.forEach((id, i) => {
  const { functionName, url, lineNumber } = nodes.get(id).callFrame;
  const at = url.replace(/^.*?(src|node_modules)\//, '$1/');
  if (re && !re.test(at)) return;
  const key = `${functionName || '(anonymous)'}  ${at}:${lineNumber + 1}`;
  own.set(key, (own.get(key) ?? 0) + (p.timeDeltas[i] ?? 0));
  total += p.timeDeltas[i] ?? 0;
});
console.log(`${(total / 1000).toFixed(0)} ms in all`);
for (const [key, us] of [...own].sort((a, b) => b[1] - a[1]).slice(0, +rows)) console.log(`${(us / 1000).toFixed(0).padStart(6)} ms ${((100 * us) / total).toFixed(1).padStart(5)} %  ${key}`);
