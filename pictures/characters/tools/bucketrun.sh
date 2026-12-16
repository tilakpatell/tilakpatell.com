#!/bin/bash
# stream the bucket's game bodies: download, draw, delete
cd /tmp/claude-0/s/213840790994/scratchpad/census
mkdir -p ../dl/b
node -e '
const a=require("./bucket.json"); const out=[];
for (const o of a) { if(!o.body) continue; const f=(u)=>u.startsWith("/")?u:"/dl/b/"+u.split("/").pop();
 out.push({name:"game-"+o.kind, url:o.body, packUrls:o.packs, body:f(o.body), clips:o.packs.map(f), idle:"/^idle$|stand.?idle|idle/", walk:"/^walk$|walk/", run:"/^run$|run/", action: o.rig==="own"?"/attack|melee|fire|shoot|roar|bite/":"/sword.light.a$|aim.rifle|melee/", nWalk:2, nAct:2});}
require("fs").writeFileSync("bucketspecs.json", JSON.stringify(out));'
for i in $(node -e 'console.log(require("./bucketspecs.json").map((_, i) => i).join(" "))'); do
  node -e '
  const s=require("./bucketspecs.json")['$i']; const {execSync}=require("child_process");
  for (const u of [s.url,...s.packUrls]) { if (u.startsWith("/")) continue; const f="../dl/b/"+u.split("/").pop(); if(!require("fs").existsSync(f)) execSync(`curl -sf --retry 3 -o ${f} "${u}"`); }
  require("fs").writeFileSync("one.json", JSON.stringify([s]));' && timeout 300 node shoot.mjs one.json all 2>&1 | tail -1
  rm -f ../dl/b/*[!s].glb 2>/dev/null; find ../dl/b -name '*.glb' ! -name 'clips-*' -delete
done
echo DONE
