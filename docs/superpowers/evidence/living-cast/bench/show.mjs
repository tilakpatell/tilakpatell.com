// prints selected columns of a sim's JSON lines as a compact table: node show.mjs file col1,col2,...
import fs from 'node:fs';
const [file, cols] = process.argv.slice(2);
const want = cols.split(',');
const short = (v) => String(v).replace(/ \[p10 ([\d.-]+), p50 ([\d.-]+), p90 ([\d.-]+)\]/, ' (p50 $2, p10–90 $1–$3)');
for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
  if (!line.startsWith('{')) { if (line.trim()) console.log(line.slice(0, 300)); continue; }
  const o = JSON.parse(line);
  console.log(want.map((k) => { const key = Object.keys(o).find((x) => x.startsWith(k)); return `${k}=${short(o[key])}`; }).join(' | '));
}
