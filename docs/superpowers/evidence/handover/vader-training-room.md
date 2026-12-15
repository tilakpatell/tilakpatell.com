# Hand-off: Seven Forms in Vader’s training room aboard the Star Destroyer (2026-12-15)

You are working on `tilakpatell/tilakpatell.com`. Follow `CLAUDE.md` and `docs/SESSION.md`: today’s `main`, a branch of your own, `npm ci`. Then read:

- `docs/README.md`
- `docs/health/RULES.md` (Photoreal, device support, frame budgets)
- `docs/architecture/universe-fight.md`
- `docs/superpowers/landed/universe/2026-12-15-seven-forms-saber-rules.md`
- `docs/superpowers/left/universe/seven-forms-on-the-deck.md`
- the hand-offs `star-destroyer-inside-vader.md` and `star-destroyer-capital-combat.md`, beside this one

Make decisions yourself; don’t stop to ask.

## The owner’s words

> “Did you ever merge the 7 forms of lightsaber combat and make it part of Vader’s room in the Star Destroyer where he can train with a hologram?”

## Where it stands

The owner’s own lightsaber duel game, Seven Forms, is merged as **rules only**. Nothing draws it, and no world calls it.

- `src/lib/combat/sevenForms.js`: the seven forms, their chains, stamina, posture, parry, block, riposte, the push, bolt deflection, damage by zone, and `STYLES` (Vader fights Djem So).
- `src/lib/combat/sevenFormsAi.js`: the game’s opponent as a seeded brain at three levels: Initiate, Knight and Master.
- `src/lib/combat/sevenFormsFight.js`: the duel stepped headless. Call `createDuel({ a, b })`, then each frame `fightStep(duel, [ctlA, ctlB], dt)`. Draw `duel.f[i]` and play the events it returns.
- The game’s source, its Vader model and its duelist model: `docs/superpowers/evidence/seven-forms/` on branch `claude/wizardly-heisenberg-pmemhp` (`source/game.js.txt`, and the `assets/` pointers to the model files). The strike clips `MOVES[*].clip` names are the duelist’s, and the site doesn’t ship them yet.

## What to build

1. **Vader’s training room** on the Star Destroyer’s decks (`/deathstar/inside?ship=destroyer`, `src/components/deathstar/inside/`).
   - A room of our own design: a dark, high deck chamber with a polished floor and a holo-emitter ring in it.
   - Don’t copy any film’s or game’s set.
   - Reach it on foot from the corridors, or pick it as a spawn station.
2. **Vader** is the owner’s Seven Forms Vader model, rigged, with its own clips (“Mixamo animations (Adobe), from the owner’s Seven Forms duel game”).
   - Never use rifle arms.
   - Wire the duelist’s clips into the site from the owner’s files so `MOVES[*].clip` plays.
3. **The hologram sparring partner** is the Seven Forms game’s own duelist model, drawn as a hologram.
   - A blue-white light shader with scanlines and flicker over the real model, emissive.
   - It casts real light on the floor and on Vader, and it breaks up on a hit.
   - It’s driven by `sevenFormsAi.js`. Choose its level (Initiate, Knight, Master) and its form at the emitter’s console.
   - No likeness of any film character: it’s the game’s own duelist.
4. **The fight,** drawn on `sevenFormsFight.js`.
   - **The blade:** a lit emissive core with physically based bloom, lighting the room and the fighters, with sound and a hum that follows its swing.
   - **Combat:** lock-on, hit reactions, sparks where blades meet as lit particles, and the kill cam, with the hologram dissolving at the end.
   - **The Force push** from the rules.
   - **Training extras:** rounds, a score, a form-of-the-day drill, and a remote that fires bolts to deflect.
   - **Controls:** mouse and keys, gamepad, and tablet touch.
5. **The photoreal bar** (hard): the hangar interior, `docs/superpowers/evidence/home-landing-bays/14-the-hangar-lit.jpg`.
   - Baked light in the room, with the hologram and blades as moving light sources.
   - Real shadows and floor reflections.
   - Full PBR on Vader.
   - Nothing 2D, nothing basic, nothing in a 2010 style.
   - Every quality level draws Ultra’s picture, made cheaper. Phones stay on Classic.
6. **Load behind the loader.** Everything loads behind it, with no hitch after it.

## Tests

- A scripted duel in the room, seeded, on Low and on High.
- The hologram’s level choice reaching the brain.
- The clips playing for each `MOVES` entry.
- No rifle arms on Vader.
- Frame time within budget mid-fight.

Never loosen an existing test.

## Proof, and done

- **Picture sheets.** Titled and grouped: old / new, many angles, never side by side.
  - The room, Vader against the hologram, a blade lock, the push, and the hologram breaking up.
  - Show each at Ultra and at Low. Commit them under `docs/superpowers/evidence/`.
- Pages updated per `docs/DOCUMENTING.md`, and every check in `CLAUDE.md`’s “Before a change is done”.
- PRs to `main` in pieces: first the room, then Vader and the clips, then the hologram, then the fight. Merge each with a merge commit once every check is green.
