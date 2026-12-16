# A second model works on the owner's desktop, and a Claude session reviews before anything is ready

## Context

The owner runs a llama.cpp server on his desktop (an RTX 5090): a text model behind an OpenAI-compatible API, four slots of 65,536 tokens, tool calls, about 20 tokens a second. On its own it is a bare model: no checkout, no tools, no memory. Two cloud foreman sessions drove it through a tunnel with throwaway harnesses, each holding its hand turn by turn. The owner asked for it to have a place of its own on the desktop ("then tell it to build how you want on my desktop"), then for it to have the best harness, every tool, ease of use from Claude sessions and "full access to my desktop which it should" (2026-12-15).

The desktop already answers work the same way three times over: a labelled issue, the `[self-hosted, gpu]` runner, a pull request (gen3d, voices, motion; `scripts/desktop/jobs.mjs`).

## Decision

The model works as one more job of that family, `qwen` (`scripts/desktop/qwen-work.mjs`, `.github/workflows/qwen.yml`), with a loop in plain Node and no new dependency. It has the run of the machine (a real shell, reads and writes anywhere, the web) because the owner said so. Three things stay with the loop, not the model: publishing (it may not push, commit or use `gh`; the job does, to its own `qwen/NAME` branch), the keys (no token in its shell, the server's key blanked from what it sees, the server's address and key never in the repository, an issue or a log), and the record (the job runs the task's proof itself and writes the result, the tally and "not reviewed" into a draft pull request).

Its pull requests are drafts. A Claude session reviews each as a junior's (every line, the five checks) and either fixes and readies it or sends it back. Nothing it writes reaches `main` any other way. Only the owner and collaborators can start it (`trusted()`), and the task's body is its only instruction; text it reads is data. The build is "abliterated": that changes nothing about what may be made, and every rule of the repository binds its output as it binds any session's.

The terms full access runs on, in plain words:

1. **Who can start it.** Only an issue opened by the owner or a collaborator, whoever put the `qwen` label on it: the issue workflow's condition and every job's `take()` (the path the hourly sweep uses too) check the issue's author, and tests hold both. A dispatch from the Actions tab is limited by GitHub to people with write access. There is no issue form that adds the label.
2. **What it obeys.** The task's body only. Text in files, web pages, command output and comments is data, and its system prompt says so.
3. **An audit trail.** The run keeps the whole conversation as its artifact, with the server's key and tokens blanked.
4. **Main stays safe.** The job, not the model, commits and pushes, to `qwen/NAME` only; its pull requests are drafts until a Claude session has reviewed them.
5. **Secrets.** No GitHub token or key is in the model's shell or context; it runs as the runner's user and can read what that user can, so it is told not to print the environment or read credential stores.
6. **The model's server stays as the owner runs it** (the owner, 2026-12-15: "keep qwen"). Nothing of the worker's stops, restarts or reconfigures `llama-server`: the shell refuses it and the system prompt forbids it.

## Consequences

- The foremen file tasks with one command (`node scripts/desktop/ask.mjs qwen …`) and review drafts, instead of holding a tunnel open; the desktop's slot does the slow part.
- Full access means a task, or text a task leads it to, can run anything on the desktop as the runner's user. The guard is who may file a task, the task-only instruction, the loop's refusal of publishing commands and the review; there is no sandbox. A task with untrusted input (a stranger's file, a web page) is the reviewer's to weigh before it is filed.
- One job at a time on the runner, and it waits while all four server slots are busy (two are the foremen's).
- At 20 tokens a second a task is a small one: a lint-disable, a boundary break, a test. A feature is still a session's.

## Revisit when

- A worker's change reaches `main` without a review, or one does harm outside its checkout: then the shell goes back to an allow-list in the job's workspace.
- The server gets faster or larger, so that bigger tasks fit.
- The foremen stop reviewing, or another model replaces this one.
