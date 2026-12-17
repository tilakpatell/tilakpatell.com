# Large work is run by managers that write no code and builders that are sessions of their own

## Context

On 2026-12-17 the owner asked for several large lanes at once: lightsaber combat and rigging, Houdini’s space, Tatooine and the world pipeline, ships and effects, then destruction, capital ships and the combat interface. One session cannot hold one of these, and a capable model spent on typing code is usage spent where a cheaper one does as well. The owner’s words: “4 max fable sessions they dot write any code and then they manage opus”, “dont make subagents … make it a seperate sessions”, and later “I really like the current split with managers and builders for Claude and usage write this in coordination and repo”.

Two things were tried and taken back on the day. Builders as subagents of a manager could not be watched or steered by the owner and died with the manager’s turn. A cap of three builders a lane, which the orchestrator added on its own, was withdrawn: “No they can have more builders I never said that”, “Just keep the builders we need that working”, “What we don't need is to max usage out on everything”.

## Decision

Work too large for one session has three roles ([the page](../ORCHESTRATING.md)): an orchestrator the owner talks to; a manager a lane, on the most capable model at the highest effort, that plans, briefs and reviews and writes no code; and builders, each a session of its own on the coding model at normal effort, with its own branch, worktree and claim. Sessions run on the owner’s desktop when the work touches Houdini, Blender or the GPU, and in the cloud otherwise. Everything is said on the coordination issue; nobody in a lane merges, the merge train does.

## Consequences

- The capable model’s context holds a lane’s whole picture and its bar; the code is written at the cheaper rate, in parallel.
- Every builder can be opened by the owner, and survives its manager.
- A lane has the builders it needs and no quota: idle ones are stopped, and nothing waits by polling.
- A brief has to be whole, and a manager’s review real, or the saving is lost in redone work.
- More sessions means more to coordinate: the issue grows fast, and a session id or a rule passed on wrongly reaches many sessions before it is corrected.
- The roles are held by briefs and by the issue, not by a script.

## Revisit when

- One model does both jobs at one price, or a manager’s review stops catching what the bar asks.
- Subagents can be opened, steered and outlive their parent.
- The coordination issue is too long to be the lanes’ memory.
