#!/bin/bash
# packset.sh <worktree> <prefix> "name|what" …   packs raw Meshy GLBs (qwen/glb/<name>.glb) to the site's cuts, fixes lo and credits
set -e; tree=$1; prefix=$2; shift 2
cd "$tree"
for p in "$@"; do n=${p%%|*}; w=${p##*|}
  node scripts/gen3d/web.mjs ../qwen/glb/$n.glb $prefix$n --what "$w" --engine Meshy --ultra 2>&1 | grep -E "ultra:|Error" | sed 's/ → \/tmp.*//' || true
  [ -f public/models/gen3d/$prefix$n.lo.glb ] || node scripts/gen3d/web.mjs ../qwen/glb/$n.glb $prefix$n --what "$w" --engine Meshy --ultra --across-seams 2>&1 | grep -E "ultra:|Error" | sed 's/ → \/tmp.*//'
done
node -e '
const fs=require("fs");const f="public/games/credits.json";const c=JSON.parse(fs.readFileSync(f,"utf8"));const t=require("../qwen/meshy-tasks.json");const prefix=process.argv[1];
for(const k of Object.keys(c)){if(!k.startsWith("gen3d/"+prefix))continue;const n=k.slice(("gen3d/"+prefix).length);const e=t[n];if(!e||c[k].source==="https://www.meshy.ai")continue;const what=c[k].name.split(", made for")[0];
c[k]={source:"https://www.meshy.ai",id:e.task,name:`${what}, generated for this site with Meshy AI (text to 3D, ${e.model}, ${e.settings.geometry_resolution} geometry, ${e.settings.texture_resolution} PBR maps); cut for the site by scripts/gen3d`,authors:["Tilak Patel, with Meshy AI"],license:"Meshy paid-plan output, owned by the site owner",derived:"Cut to the site’s four detail levels by scripts/gen3d/web.mjs"}}
fs.writeFileSync(f,JSON.stringify(c,null,2)+"\n")' "$prefix"
node ../fixlo.mjs "$tree" "$prefix" "$(cd ../qwen/glb && pwd)" 2>&1 | grep -E "lo [0-9]|Error"
npx vitest run --config vitest.ai.config.js scripts/ai-e2e/assets/gen3d.test.mjs 2>&1 | grep -E "Tests |FAIL" | head -3
