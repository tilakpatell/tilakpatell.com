#!/usr/bin/env bash
# The ground patches on a land version, made and published in one job (Git Bash):
#   bash run_ground_v2.sh mouth-v2 ground-v2 v002 ground walk wall
# 1. the rippled sand tile again (its height from the recipe; the ripple model is cached),
# 2. ground.py into surfaces/<patches>/<shot>/<version>/ (no contact maps: they were made on another land),
# 3. ground_usd.py on each (the 0.25 m mesh and true displacement),
# 4. publish_ground.py: the pointers swapped.
set -euo pipefail
cd "$(dirname "$0")"
TILE=$1; PATCHES=$2; VER=$3; shift 3
PY=/c/Users/tilak/houdini-terrain/venv/Scripts/python.exe
HY="/c/Program Files/Side Effects Software/Houdini 22.0.508/bin/hython.exe"
M=/c/Users/tilak/tatooine-master
export OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4 MKL_NUM_THREADS=4 NUMBA_NUM_THREADS=4 HOUDINI_MAXTHREADS=4
for s in "$@"; do
  if [ -e "$M/surfaces/$PATCHES/$s/$VER" ]; then echo "$M/surfaces/$PATCHES/$s/$VER is there already: a published version is never changed"; exit 1; fi
done
echo "$(date -u +%H:%M:%S) ripples"
nice -n 10 "$PY" ripples.py
for s in "$@"; do
  echo "$(date -u +%H:%M:%S) ground.py $s"
  nice -n 10 "$PY" ground.py "$s" --tile "$TILE" --no-contact --out "$M/surfaces/$PATCHES/{shot}/$VER"
  echo "$(date -u +%H:%M:%S) ground_usd.py $s"
  nice -n 10 "$HY" ground_usd.py "$M/surfaces/$PATCHES/$s/$VER"
done
echo "$(date -u +%H:%M:%S) proof_repeat"
for s in "$@"; do nice -n 10 "$PY" proof_repeat.py "$M/surfaces/$PATCHES/$s/$VER" || echo "proof_repeat $s failed"; done
echo "$(date -u +%H:%M:%S) publish"
nice -n 10 "$HY" publish_ground.py "surfaces/$PATCHES" "$VER" "$@"
echo "$(date -u +%H:%M:%S) done"
