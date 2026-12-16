#!/bin/bash
# usage: land.sh [--prio] [--wait] PR [PR...]
#  Lands PRs in order, one merge at a time across all land.sh processes (flock on merge.lock).
#  --prio : this job has priority; while it holds prio.wanted, non-prio jobs wait before merging.
#  --wait : a red/draft/conflicting PR is waited on (new pushes re-checked) instead of skipped.
R=tilakpatell/tilakpatell.com; S=/tmp/claude-0/s/285482853597/scratchpad
PRIO=0; WAIT=0
while [[ "$1" == --* ]]; do [ "$1" = --prio ] && PRIO=1; [ "$1" = --wait ] && WAIT=1; shift; done
latest() { gh api "repos/$R/commits/$1/check-runs?per_page=100" --jq '[.check_runs | group_by(.name)[] | max_by(.id)]'; }
head_of() { gh api repos/$R/pulls/$1 --jq .head.sha; }

HOLD=" 2698 2731 2743 2747 "
# guard N -> prints reasons and returns 1 if the PR replaces/deletes made things (the owner's rule)
guard() {
  local n=$1 why=""
  case "$HOLD" in *" $n "*) echo "on the orchestrator's hold list"; return 1;; esac
  case " ${ALLOW:-} " in *" $n "*) return 0;; esac
  while IFS=$'\t' read -r st f a d prev; do
    [ -z "$f" ] && continue
    if [[ "$f" =~ ^public/.*\.(glb|gltf|bin|fbx|obj|ktx2|png|jpe?g|webp|avif|hdr|exr|basis|dds|tga|usdz|blend|json)$ ]] && [ "$st" != added ]; then
      [[ "$f" =~ \.json$ ]] && [ "$st" = modified ] || why="$why; $st $f"
    fi
    [[ "$prev" =~ ^public/ ]] && why="$why; renamed $prev -> $f"
    if [[ "$f" =~ ^src/ ]] && ! [[ "$f" =~ \.test\. ]]; then
      [ "$st" = removed ] && why="$why; deleted $f"
      [ "$st" = renamed ] && [ "$d" -gt 20 ] && why="$why; renamed+rewrote $prev -> $f"
      if [ "$st" = modified ] && [ "$d" -ge 80 ]; then
        lines=$(gh api "repos/$R/contents/$f?ref=main" --jq .content 2>/dev/null | base64 -d 2>/dev/null | wc -l)
        [ "$lines" -gt 0 ] && [ $((d*100)) -ge $((lines*60)) ] && why="$why; rewrote $f (-$d of $lines lines)"
      fi
    fi
  done < <(gh api "repos/$R/pulls/$n/files?per_page=100" --paginate --jq '.[] | [.status,.filename,(.additions|tostring),(.deletions|tostring),(.previous_filename//"")] | @tsv')
  [ -n "$why" ] && { echo "${why#; }"; return 1; }
  return 0
}
log() { echo "$(date -u +%H:%M) $*"; }
for n in "$@"; do
  lastmsg=""; deadline=$(( $(date +%s) + 3*3600 ))
  while [ $(date +%s) -lt $deadline ]; do
    p=$(gh api repos/$R/pulls/$n) || { sleep 30; continue; }
    [ "$(echo "$p"|jq .merged)" = "true" ] && { log "#$n ALREADY-MERGED"; break; }
    [ "$(echo "$p"|jq -r .state)" != "open" ] && { log "#$n CLOSED"; break; }
    sha=$(echo "$p"|jq -r .head.sha)
    if [ "$(echo "$p"|jq .draft)" = "true" ]; then
      [ $WAIT = 1 ] && { m="#$n draft, waiting"; [ "$m" != "$lastmsg" ] && log "$m"; lastmsg="$m"; sleep 60; continue; }
      log "#$n SKIP draft"; break
    fi
    l=$(latest $sha); pend=$(echo "$l"|jq '[.[]|select(.status!="completed")]|length'); tot=$(echo "$l"|jq length)
    if [ "$pend" != "0" ] || [ "$tot" -le 3 ]; then sleep 30; continue; fi
    bad=$(echo "$l"|jq -r '[.[]|select(.conclusion!="success" and .conclusion!="skipped" and .conclusion!="neutral")|"\(.name)=\(.conclusion) \(.html_url)"]|join("; ")')
    [ "$(head_of $n)" != "$sha" ] && continue
    if [ -n "$bad" ]; then
      m="#$n RED at ${sha:0:8}: $bad"
      if [ $WAIT = 1 ]; then [ "$m" != "$lastmsg" ] && log "$m (waiting for a new push)"; lastmsg="$m"; sleep 60; continue; fi
      log "$m"; break
    fi
    st=$(gh api repos/$R/pulls/$n --jq .mergeable_state); [ "$st" = "unknown" ] && { sleep 5; st=$(gh api repos/$R/pulls/$n --jq .mergeable_state); }
    if [ "$st" = "dirty" ]; then
      m="#$n CONFLICT with main"
      if [ $WAIT = 1 ]; then [ "$m" != "$lastmsg" ] && log "$m (waiting)"; lastmsg="$m"; sleep 60; continue; fi
      log "$m"; break
    fi
    # green: take the merge slot
    if ! g=$(guard $n); then log "#$n HOLD (owner's rule: made things replaced or deleted): $g"; break; fi
    [ $PRIO = 1 ] && touch $S/prio.wanted.$n
    [ $PRIO = 0 ] && while compgen -G "$S/prio.wanted.*" >/dev/null; do sleep 10; done
    exec 9>$S/merge.lock; flock 9
    [ $PRIO = 0 ] && compgen -G "$S/prio.wanted.*" >/dev/null && { flock -u 9; continue; }
    beh=$(gh api repos/$R/compare/$sha...main --jq .ahead_by)
    gh api repos/$R/compare/$sha...main --jq '.files[].filename' | sort > $S/l_mf.$$
    gh api "repos/$R/pulls/$n/files?per_page=100" --paginate --jq '.[].filename' | sort > $S/l_pf.$$
    ov=$(comm -12 $S/l_mf.$$ $S/l_pf.$$ | tr '\n' ' ')
    if [ -n "$ov" ] || [ "$beh" -gt 60 ]; then
      log "#$n behind=$beh overlap=[$ov] -> updating branch"
      gh api -X PUT repos/$R/pulls/$n/update-branch -f expected_head_sha=$sha >/dev/null || log "#$n UPDATE-FAILED"
      flock -u 9; sleep 20; continue
    fi
    m=$(gh api -X PUT repos/$R/pulls/$n/merge -f merge_method=merge -f sha=$sha --jq '.sha' 2>&1)
    if [[ "$m" =~ ^[0-9a-f]{40}$ ]]; then
      log "#$n MERGED ${m:0:8} (green at ${sha:0:8}, behind=$beh, no overlap)"
      for i in $(seq 1 12); do r=$(gh api "repos/$R/actions/runs?head_sha=$m" --jq '.total_count'); [ "$r" -gt 0 ] && break; sleep 10; done
    else log "#$n MERGE-FAILED: $m"; fi
    [ $PRIO = 1 ] && rm -f $S/prio.wanted.$n
    flock -u 9; break
  done
  [ $PRIO = 1 ] && rm -f $S/prio.wanted.$n
done
log TRAIN-DONE
