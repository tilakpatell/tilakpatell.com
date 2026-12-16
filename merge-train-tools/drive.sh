#!/bin/bash
# drive.sh PR [KNOWN_SHA...]: wait for PR's checks; merge if all green and main's new commits (except KNOWN merge SHAs) touch none of its files.
R=tilakpatell/tilakpatell.com; S=/tmp/claude-0/s/285482853597/scratchpad; n=$1; shift; known=" $* "
log(){ echo "$(date -u +%H:%M) $*"; }
for i in $(seq 1 240); do
  sha=$(gh api repos/$R/pulls/$n --jq .head.sha)
  l=$(gh api "repos/$R/commits/$sha/check-runs?per_page=100" --jq '[.check_runs | group_by(.name)[] | max_by(.id)]')
  pend=$(echo "$l"|jq '[.[]|select(.status!="completed")]|length'); tot=$(echo "$l"|jq length)
  [ "$pend" = 0 ] && [ "$tot" -gt 3 ] && break; sleep 45
done
bad=$(echo "$l"|jq -r '[.[]|select(.conclusion!="success" and .conclusion!="skipped" and .conclusion!="neutral")|"\(.name)=\(.conclusion) \(.html_url)"]|join("; ")')
[ -n "$bad" ] && { log "#$n RED at ${sha:0:8}: $bad"; exit 2; }
gh api repos/$R/pulls/$n/files --paginate --jq '.[].filename' | sort > $S/d_pf
ov=""
for pr in $(gh api repos/$R/compare/$sha...main --jq '.commits[] | select(.commit.message|startswith("Merge pull request")) | .commit.message' | grep -oE '^Merge pull request #[0-9]+' | grep -oE '[0-9]+$'); do
  case "$known" in *" $pr "*) continue;; esac
  gh api "repos/$R/pulls/$pr/files?per_page=100" --paginate --jq '.[].filename' | sort > $S/d_cf
  o=$(comm -12 $S/d_cf $S/d_pf | tr '\n' ' '); [ -n "$o" ] && ov="$ov #$pr:[$o]"
done
[ -n "$ov" ] && { log "#$n OVERLAP with main since its base:$ov"; exit 3; }
m=$(gh api -X PUT repos/$R/pulls/$n/merge -f merge_method=merge -f sha=$sha --jq .sha 2>&1)
[[ "$m" =~ ^[0-9a-f]{40}$ ]] || { log "#$n MERGE-FAILED: $m"; exit 4; }
log "#$n MERGED ${m:0:8} (green at ${sha:0:8})"
