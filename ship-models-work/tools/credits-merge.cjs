// credits-merge.cjs: resolve public/games/credits.json in a merge as main's file plus this branch's entries main lacks (or main's entry where both have it)
const { execSync } = require('child_process'); const fs = require('fs');
const f = 'public/games/credits.json';
const theirs = JSON.parse(execSync(`git show MERGE_HEAD:${f}`, { maxBuffer: 1 << 28 }).toString());
const mine = JSON.parse(execSync(`git show HEAD:${f}`, { maxBuffer: 1 << 28 }).toString());
const out = { ...theirs }; let added = 0;
for (const [k, v] of Object.entries(mine)) if (!(k in out)) { out[k] = v; added++; }
fs.writeFileSync(f, `${JSON.stringify(out, null, 2)}\n`); console.log(`credits: main ${Object.keys(theirs).length} + ${added} from this branch`);
