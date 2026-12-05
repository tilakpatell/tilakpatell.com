# The docs gate runs on the machine, on the pull request and before the deploy, the docs are sorted, and Battlefront is left out

## Context

[Every change leaves its page](2026-12-05-every-change-leaves-its-page.md) put the rule in place with one gate, the `Docs` check on a pull request. In the hour after it landed, 36 pull requests merged: 32 with a green `Docs` run, and 4, opened before the check existed, with none at all. Nothing stopped a push from a session’s machine, a push straight to `main`, or a merge round the check: `main` has no required checks (the desktop runner’s pull requests, opened with the workflow’s token, get no checks to require, and the autopilot pushes its backlog to `main`). The check also read only the last commit of a pull request, so a `Docs: none` line in an earlier commit went unseen. The architecture map listed its 95 parts in the order they were written, and the docs’ index was one table of seventeen rows.

## Decision

The same gate, `scripts/docs-check.mjs`, runs everywhere a change passes. On the machine: git’s `pre-push` hook (`.githooks/`, put in place by `npm ci`) for every tool, and in Claude Code the session’s hooks (`.claude/settings.json`): the brief at the start, the gate before a `git push`, which refuses `--no-verify`, and one reminder as a turn ends. On the pull request: the `Docs` check, reading the body and every commit from the API, and a docs step in the `CI` job. Before the deploy: what each push to `main` brought, from the API’s compare. The waiver’s home is a commit message, which every gate reads. The tree’s rules move from the test into `scripts/docs-tree.mjs`, Node alone, so the gates need no install. And the docs are sorted: the architecture map in seven groups, each in path order; the docs’ index in five sections; the decisions’ index oldest first; the tree check holds all three.

Battlefront is left out of all of it, on the owner’s word (“Except for battlefront stuff”): `bf2-web`’s engine and the 2017 game’s data, as one rule (`scripts/docs-scope.mjs`). Its code passes every gate without a page, its pages are held to no shape and counted by neither measure, and its three entries in the architecture map stand in a group of their own, word for word and in the order they were written.

## Consequences

- A session cannot push undocumented code from its machine without taking a hook out, and a push to `main` that gets past everything else fails its deploy before the build.
- A failed deploy leaves the site as it was until the next push that passes; that next push deploys whatever came before it.
- A push now costs a `git diff` and a few file reads; a turn that ends with code and no page is sent back once.
- No required check is set on GitHub, for the runner’s pull requests and the autopilot’s pushes; “every check is green” stays a rule the sessions keep, held at the deploy.
- A new architecture entry goes where its path sorts; the tree check fails one out of place.
- Battlefront’s docs can fall behind its code with nothing to say so; eight of its decisions came off the list of entries kept as they are, and `doc-paths` fell from 10 to 5 with its pages out of the count.

## Revisit when

- The owner wants Battlefront held to the rules again: take it out of `scripts/docs-scope.mjs`.

- The runner opens its pull requests with a token that runs workflows, and the autopilot stops pushing to `main`: then a ruleset can make `Docs` a required check.
- The reminder as a turn ends interrupts more than it helps (a session sent back while it waits on the owner).
- The compare API’s 300-file limit hides code in a push large enough to pass it.
