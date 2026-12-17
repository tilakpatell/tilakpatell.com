# Houdini on the owner's machines

Houdini (SideFX, Education licence) runs on two self-hosted runners, both
labelled `houdini`. GitHub's own runners can't: Houdini needs an install
and a signed-in licence.

| Machine | Runner | Labels | Role |
|---|---|---|---|
| The desktop (Windows, RTX 5090) | `tilak-gpu` | `gpu`, `houdini` | default |
| The MacBook (M3 Pro) | `tilak-mac` | `houdini`, `mac` | the other one |

A job names its machine (`machine: windows` or `mac`). GitHub does not
move a queued job to another runner: while the chosen machine is off, the
job waits.

The licence is **Houdini Education**: non-commercial work only, and it
includes one Engine licence, which is what lets `hython` run without the
Houdini window. Apprentice can't do that.

## Is a machine ready?

Actions → *houdini doctor* → *Run workflow*, or:

```
gh workflow run houdini-doctor.yml -f machine=mac
node scripts/houdini/doctor.mjs --mcp     # on the machine itself
```

It checks, in order: `hython` is installed, it starts under a licence,
houdini-mcp is there, `uv` is there, and houdini-mcp's tool tests pass
against a headless Houdini.

## Setting up a machine

1. **Houdini.** Install Houdini Launcher from sidefx.com, sign in, install
   the newest Production Build, and open Houdini once as the user the
   runner runs as. Pick the Education licence. Skip the Maya, Unity and
   Unreal Engine plug-ins. The doctor finds the newest install under
   `/Applications/Houdini` (Mac) or `C:\Program Files\Side Effects Software`
   (Windows); set `HFS` to use another.
2. **houdini-mcp** ([capoomgit/houdini-mcp](https://github.com/capoomgit/houdini-mcp), MIT).
   The folder must be named `houdinimcp` (Houdini imports it by that name):

   ```
   git clone https://github.com/capoomgit/houdini-mcp ~/tools/houdinimcp
   cd ~/tools/houdinimcp && uv sync
   ```

   On Windows, `%USERPROFILE%\tools\houdinimcp`. Set `HOUDINI_MCP_DIR` to
   use another folder. To use it from the Houdini window too, add a
   package file `houdinimcp.json` to Houdini's user `packages` folder
   (`~/Library/Preferences/houdini/22.0/packages` on Mac,
   `%USERPROFILE%\Documents\houdini22.0\packages` on Windows):

   ```json
   { "load_package_once": true,
     "env": [ { "PYTHONPATH": { "value": "$HOME/tools", "method": "prepend" } } ] }
   ```

   (On Windows Houdini's `$HOME` is the Documents folder, so put the full
   path, like `C:/Users/<you>/tools`, in `value`.) Then register the bridge
   with Claude Code:
   `claude mcp add houdini -s user -- uv run --project ~/tools/houdinimcp python ~/tools/houdinimcp/houdini_mcp_server.py`.
3. **The runner.** The desktop already has one (`scripts/desktop/setup-runner.ps1`);
   add the `houdini` label to it once Houdini is installed there:
   `gh api -X POST repos/{owner}/{repo}/actions/runners/<id>/labels -f "labels[]=houdini"`.
   On the Mac, the runner lives in `~/actions-runner-houdini` and runs as a
   login service (`./svc.sh status`). The runner must run as the user who
   is signed in to Houdini, or `hython` finds no licence.

Self-hosted runners here only take jobs from `workflow_dispatch`, issues
and schedules, never from pull requests: the repo is public, and a pull
request must not run code on the owner's machines.
