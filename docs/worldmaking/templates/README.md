# Templates for running a world lane

Part of [running the sessions](../running-the-sessions.md). Files to copy and fill in when a new world starts. Each was taken from what Tatooine’s lane used on 17 December 2026, with what went wrong put right. Copy a file, fill every `<...>`, delete what does not apply, and keep the rest.

| file | what it is | who fills it in | where the copy lives |
| --- | --- | --- | --- |
| [manager-brief.md](manager-brief.md) | the first message to the world’s manager | the orchestrator | the manager’s session, and the issue |
| [builder-brief.md](builder-brief.md) | the first message to a builder, with a filled-in example for each of eleven parts | the manager | the builder’s session, and `M/notes/start-<builder>.md` |
| [plan.md](plan.md) | the one plan of the world | the manager alone | `M/PLAN.md`, and a `PLAN` comment on the issue |
| [state.md](state.md) | the lane’s state, edited in place | the manager | a `STATE` comment on the issue |
| [news.md](news.md) | one line for each thing others can use | everyone | `M/NEWS.md` |
| [judging-sheet.md](judging-sheet.md) | one round of pictures, and the manager’s answer | the scene builder, then the manager | `M/renders/<date>-round-<n>/sheet.md` |
| [workflow.js](workflow.js) | a workflow script that does one piece with several agents | the manager | run from the manager’s session |

`M` is the world’s shared folder for large files on the PC (Tatooine’s is `C:\Users\tilak\tatooine-master`). `<world>` is the world’s name in lower case, as in `scripts/houdini/world/recipes/<world>/`.
