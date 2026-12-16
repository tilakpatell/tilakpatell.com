# Everything is posted to one issue, and work is pushed at least every 30 minutes

## Context

The owner, 2026-12-16: “Make a rule and open issue that everything must be posted in there so all Claude's and stuff have context and we can easily account switch if needed and understand what to do and that regular PRs and commits have to be made”.

What stood that day:

- Many sessions work at once, on more than one account. Sessions on different accounts cannot message each other, and messages sent from lanes to an orchestrator were refused, so a lane’s state reached the others only when the owner carried it.
- A session can stop at any moment: on a usage limit, or because the owner moves the work to another account. What it holds only in its container goes with it. On 16 Dec the Destroyer’s hopping fix was written and tested, then lost, never pushed.
- The owner switches accounts when one runs out, and the sessions on the new one start with none of the old ones’ history (`docs/PICKUP-PROMPT.md`).

## Decision

One GitHub issue, the coordination issue ([#3001](https://github.com/tilakpatell/tilakpatell.com/issues/3001), labelled `coordination`), is the record every session reads before it starts and posts to as it works, on every account and in every tool: a claim, every pull request, the owner’s words as received, decisions, blockers, desktop runs and a hand-over, each a new comment opening with its word; one state comment a lane and one index comment an account’s orchestrator, edited in place. The issue’s body holds the words and the shapes; the repository states the rule and points at it (`docs/health/RULES.md`, “Everything is posted to the coordination issue”; `docs/SESSION.md`, steps 2, 3 and 8; the brief at a session’s start, `scripts/hooks/claude.mjs`).

With it, work is committed and pushed at every green step and at least every 30 minutes, its pull request opened at the first push, so nothing lives only in a container.

Not chosen:

- **A page in the repository.** Every post would be a commit, a pull request and the gates, minutes for a line; and many sessions writing one page is what [an entry is a file](2026-12-14-an-entry-is-a-file.md) ended.
- **Messages between sessions.** They do not cross accounts, they were refused between lanes and the orchestrator, and they leave no record a new session can read.
- **The 16 Dec hand-over issue, #2900.** It is a dated record of one day, every lane mixed in one thread and too long to restart from. It stays as that day’s record.

## Consequences

- A session on any account restarts a lane from its state comment and its pushed branch, without the old session’s memory or the owner carrying it.
- At most 30 minutes of work is lost when a session stops, and an open pull request shows which files are taken.
- The issue is public, as the repository is: no key, token, password, tunnel or private address, and not the owner’s email, is posted. A missing secret is named by its variable only.
- Posting costs each session a little time, and the thread grows long; the index and state comments, edited in place, are what is read whole, and the rest is searched.
- No script can tell whether a session posted. The brief says it at every start; the rest is each session’s care.
- More draft pull requests are open at a time, some of them unfinished: a draft is not merged until it is whole (`docs/SESSION.md`, step 7).
- The five checks hold the pull request, not each push: they are green before it is marked ready or merged (`docs/SESSION.md`, step 5), and a push before then says WIP and what was checked. The docs gate still runs on every push, so a change’s page goes up with its first code.

## Revisit when

The thread grows too long to find the newest index in: then a new coordination issue, linked from the old, and the number changed in the pages that name it. Or sessions on different accounts can message each other with a record a new session can read. Or a tool records each session’s state and pushes for it.
