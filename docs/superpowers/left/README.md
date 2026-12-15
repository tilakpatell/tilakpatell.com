# What is left

What is left in an area, a file a line: `<area>/<slug>.md`, the area named as its hand-off is (`../HANDOFF-<area>.md`). A new line of a hand-off’s “Left” is added here (`node scripts/docs-entries.mjs new left <area> "<what is left>"`), with a `#` title that says what is left and enough under it for a session to start; a line done is deleted, and its entry added to the area’s record (`../landed/<area>/`). The lines already in a hand-off stay there until they are done.

Read an area’s folder with its hand-off: `cat docs/superpowers/left/<area>/*.md`.
