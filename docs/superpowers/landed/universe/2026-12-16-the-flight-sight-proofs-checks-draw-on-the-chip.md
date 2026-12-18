# The flight sight proof’s checks draw on the chip

On 2026-12-16, `claude/flight-sight-proof-hook` made `scripts/flight-sight-proof.mjs` hand each check it runs its own node flags.

The first desktop run of the wrapper (run 49880528400) reported “no renderer was recorded” and ran past the desktop’s 40-minute limit, cutting `scripts/flight-sight-shots.mjs` short. The desktop loads `scripts/desktop/proof-hook.mjs` into the script it runs (`node --import`), and the hook moves every browser that process launches onto the graphics chip and records its renderer. The wrapper ran each check as a child process without that flag, so the checks launched the software renderer they ask for by default: on the desktop they drew in software, slowly, and recorded nothing. The children now get `process.execArgv`, which carries the hook. So that run’s findings are behaviour, not GPU pictures: its probe, incoming and touch results stand as checks of the HUD and the rules, and its pictures are software ones.

Checked here: lint and the docs gate. The proof is for the desktop again on `main` once this is in.
