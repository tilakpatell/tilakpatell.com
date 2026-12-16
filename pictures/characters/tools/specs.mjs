import fs from 'node:fs'; import path from 'node:path';
const ROOT = '/home/user/tilakpatell.com/public';
const scan = JSON.parse(fs.readFileSync('scan.json', 'utf8'));
const specs = [];
const pick = (names, re) => names.find((n) => re.test(n));
for (const o of scan) {
  const dir = path.dirname(o.file), base = path.basename(o.file, '.glb');
  if (/-(idle|walk|run|sit)$/.test(base)) continue;
  const name = (dir.split('/').slice(-1)[0] + '-' + base).replace(/[^\w.-]/g, '_');
  const sib = (k) => (fs.existsSync(`${ROOT}${dir}/${base}-${k}.glb`) ? `${dir}/${base}-${k}.glb` : null);
  const clips = [], alias = {};
  for (const k of ['idle', 'walk', 'run']) { const u = sib(k); if (u) { clips.push(u); alias[u] = k; } }
  const own = o.clipNames;
  const idle = alias && Object.values(alias).includes('idle') ? 'idle' : pick(own, /idle|stand|breath/i) ?? own[0];
  const walk = Object.values(alias).includes('walk') ? 'walk' : pick(own, /walk/i);
  const run = Object.values(alias).includes('run') ? 'run' : pick(own, /run|jog/i);
  const action = pick(own, /attack|shoot|punch|swing|cast|fire|slash|kick|bite|roar/i);
  specs.push({ name, file: o.file, body: o.file, clips, alias, idle, walk, run, action });
}
fs.writeFileSync('all.json', JSON.stringify(specs, null, 1)); console.log(specs.length);
