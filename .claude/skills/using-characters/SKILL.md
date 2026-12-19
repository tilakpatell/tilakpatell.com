---
name: using-characters
description: Use when a scene needs a soldier or another character from the 2017 game (a stormtrooper, a clone, any trooper, a droid, a rebel, a pilot, an officer), when asked which soldiers the site has, where their files are, how tall they stand or how to bring one in, or when tempted to model, generate or fetch a soldier from elsewhere.
---

# Using the characters

## Overview

The soldiers come from the 2017 game’s own files, mended and never modelled new. The ones the site already draws are rows of `src/lib/cast/bodies.js`, on the public address. Everything else, and the mended stormtrooper and clone, is in the **private** bucket `bf2017-assets` under `characters/library/v1/`, never on the public address. **The one page for all of it is `docs/assets/characters.md`: read it first.**

## Quick reference

| want | do |
| --- | --- |
| a soldier the site already draws | its row in `src/lib/cast/bodies.js` |
| one the site lacks (shadow, ARC, commando, the clone ranks, officers…) | its kind in `scripts/troopers/library.json`, its file from the private bucket |
| the mended stormtrooper or clone | `characters/library/v1/mended/<kind>.glb`, with `.lod1`–`.lod4` for distance |
| its height | `node scripts/scale-check.mjs characters/library/v1/<file>`, after copying the file into that ignored folder |
| proof that it bends right | `node scripts/troopers/proof.mjs <file>` (plates within 1%, tear under 4) |
| proof that it holds its gun | `node scripts/troopers/grip.mjs <file> <gun>` |
| a sheet to judge it by | `node scripts/troopers/sheet.mjs <kind> <file> <out.png> --gun <gun>`, through the PC’s queue |

## Rules

- **Never commit a soldier’s file** and never put one on the public address. Copy from the bucket into your own checkout. The bucket keys are read from the main checkout’s `.env.local` for one command only (`node --env-file=…`), never printed.
- **Nothing modelled new and nothing generated** (no Meshy, no Tripo): mend the game’s own files.
- **Heavy jobs go through the PC’s one queue:** `python -I C:\houdini-space\tools\take_place.py models "…" <minutes> solve|pictures -- <command>`.
- **On phones:** the Classic renderer and the lightest cut (`.lod4`).
- **Rows:** leave a row of `bodies.js` as it is unless bringing that body in is your task. If you do, say which row changes.
