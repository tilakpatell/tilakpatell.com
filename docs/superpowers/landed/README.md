# What landed

The record of what has landed, an area a folder, a file an entry: `<area>/<date>-<slug>.md`, named for the day it landed and what it is (`node scripts/docs-entries.mjs new landed <area> "<its name>"`). An entry opens with its name as a `#` title, then says the date, the branch, the files, the pull request’s number and the numbers measured. It is never rewritten: what is no longer so is said in a new entry, or in the area’s hand-off.

The pages beside the folders, `<area>.md`, hold the entries up to 2026-12-14 and take no more ([the decision](../../decisions/2026-12-14-an-entry-is-a-file.md)): every pull request added to their last lines, so each landing put every other open pull request in conflict.

Search, do not read whole: `grep -rn '<a file or a name>' docs/superpowers/landed/`.
