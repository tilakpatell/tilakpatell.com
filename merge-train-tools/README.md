# Merge-train tools (not for merging)

The merge captain's helpers from 15 to 16 December 2026. A record and a toolbox, on a branch of its own: never merged into `main`.

- `gtest.sh N…`: the owner's replace rule, as a first pass. It flags a PR that removes, renames or modifies a model or texture under `public/`, or deletes a `src/` file. A flagged PR is then read by hand. It lands when its reason is a genuine quality gain or a better version, and goes back when the reason is a pretext such as licensing.
- `drive.sh PR [KNOWN_PR…]`: waits for every check on the PR's head, then merges it with a merge commit, unless a check is red or a PR merged into `main` since touches its files (the KNOWN ones, already carried, excepted).
- `hunk3.py FILE THEIRSREF`: settles docs conflicts line by line, with a word-level three-way merge against the merge base, so every lane's edits stay. Run it, check it reports `problems: []`, then commit.
- `union.py`, `line3.py`: older, narrower versions (union keeps HEAD on a replace: check its output).
- `land.sh`: the one-PR lander used before trains.

How a train runs is on issue #2900, in the merge captain's comment.
