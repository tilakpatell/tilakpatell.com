#!/bin/bash
# usage: meshy_gen.sh <name> <prompt> <texture prompt>   -> <name>_raw.glb
cd "$(dirname "$0")"; N=$1
poll() { for i in $(seq 1 150); do
    R=$(curl -sS -m 30 https://api.meshy.ai/openapi/v2/text-to-3d/$1)
    S=$(echo "$R" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d.get("status"),d.get("progress"))' 2>/dev/null)
    echo "$(date +%T) $1 $S"
    case "$S" in SUCCEEDED*) echo "$R" > "task_$1.json"; return 0;; FAILED*|CANCELED*|EXPIRED*) echo "$R" > "task_$1.json"; return 1;; esac
    sleep 10
  done; return 2; }
PID=$(python3 - "$2" <<'PY' | curl -sS -m 30 -X POST https://api.meshy.ai/openapi/v2/text-to-3d -H "Content-Type: application/json" -d @- | tee ${N}_start.json | python3 -c 'import sys,json;print(json.load(sys.stdin)["result"])'
import json,sys
print(json.dumps({"mode":"preview","prompt":sys.argv[1],"art_style":"realistic","should_remesh":True,"target_polycount":60000}))
PY
)
echo "preview id $PID"; [ -n "$PID" ] || exit 1
poll $PID || exit 1
RID=$(python3 - "$PID" "$3" <<'PY' | curl -sS -m 30 -X POST https://api.meshy.ai/openapi/v2/text-to-3d -H "Content-Type: application/json" -d @- | tee ${N}_refine.json | python3 -c 'import sys,json;print(json.load(sys.stdin)["result"])'
import json,sys
print(json.dumps({"mode":"refine","preview_task_id":sys.argv[1],"enable_pbr":True,"texture_prompt":sys.argv[2]}))
PY
)
echo "refine id $RID"; [ -n "$RID" ] || exit 1
poll $RID || exit 1
python3 - "$RID" "$N" <<'PY'
import json,sys,subprocess
d=json.load(open(f"task_{sys.argv[1]}.json")); u=d["model_urls"]["glb"]
r=subprocess.run(["curl","-sS","-m","300","-o",sys.argv[2]+"_raw.glb","-w","%{http_code} %{size_download}\n",u],capture_output=True,text=True); print("download:",r.stdout,r.stderr[-300:])
t=d.get("thumbnail_url")
if t: subprocess.run(["curl","-sS","-m","60","-o",sys.argv[2]+"_thumb.png",t])
PY
