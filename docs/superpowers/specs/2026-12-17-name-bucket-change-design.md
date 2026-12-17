# Name bucket change

**Asked.** The owner, 17 December, to the cloud session `session_01HwRixThPvHU5y6B2kA2DTw`: “rename the bucket names and folders to assets files etc and generic names”; “Rename the folder to assets and get rid of bf2 and 2017 in file names and folder”; “Make sure u don't break the site or asset calls etc really audit it after u change it”.

**Today, measured** (17 December, listed with `scripts/lib/bucket.mjs`'s signed `list`):

| bucket | reach | files | size | names with `bf2` or `2017` |
| --- | --- | --- | --- | --- |
| `tilak-assets` | public, `assets.tilakpatell.com` | 50,380 hash folders and 10 named (`astra/`, `astra-plants/`, `astra-rocks/`, `audit/`, `bake-input/`, `evidence/`, `packs/`, `station-kit/`, `tatooine-master/`, `tatooine-people/`) | about 13.5 GB | none |
| `bf2017-assets` | private; the Worker's `PLAY` binding (`wrangler.jsonc`) and the scripts | 2,629,163 | 1,603.6 GB | 141,404 keys |

The private bucket's top folders: `sites/` 1,699,696 files (1,140.9 GB), `library/` 144,154 (252.5 GB), `cooked/` 247,089 (55.7 GB), `extract/` 229,630 (89.4 GB), `web/` 138,144 (50.8 GB), `site/` 86,383 (13.9 GB), `data/` 83,983, `characters/` 37, `test/` 41, `reports/` 4, and `BUCKET.md` and `data.tsv` at the root.

**What reads the private bucket.**
- **The live site, only through the Worker:** `cloudflare/play.js` (the play site, `sites/<build>/…`, the build named in `src/data/bf2web/play.json`) and `cloudflare/bakeAsk.js` (`/bake/ask`). Pages, models and pictures come from the public bucket, which this change leaves alone.
- **Scripts:** about 40 name the bucket (`'bf2017-assets'` as a constant or in `objectUrl`), most in `scripts/bf2017-*.mjs`, `scripts/lib/bf2017-*.mjs`, `scripts/lib/bf2web-r2.mjs`, `scripts/troopers/library.mjs`, `scripts/tatooine/moseisley.mjs`, `scripts/bake-asks.mjs` and `scripts/bucket-put.mjs`. Also `.github/workflows/assets-to-r2.yml`, and the `_from` notes of `src/data/bf2017/light/*.picture.json`.

**Where the 141,404 names come from.** Most are not names to change:

| count | what | renamed? |
| --- | --- | --- |
| 50,379 | `sites/r1078-54bf2eaa/…`: the live build's id, where `bf2` is chance in its hash | **no**: the Worker serves that build by its id |
| about 2,500 | files inside a build (`hud-bf2.js`, `bf2export.exe`, `scene-t-2017.dbx`, hashed `.sps`/`.glb` whose hash holds `2017`) | **no**: the engine asks for them by these names |
| 86,420 | a folder named `bf2017` (e.g. `characters/library/v1/bf2017/crew/…`, `library/…/bf2017/…`) | yes → `game` |
| 937 | `cooked/bf2-web/…` | yes → `cooked/engine/…` |

## The change

1. **The bucket:** `bf2017-assets` → `assets` (private). The public bucket keeps its name and domain: nothing on it names `bf2` or `2017`, and renaming it would move the site's every asset URL.
2. **Folders:** a path segment that is exactly `bf2017` becomes `game`, and `bf2-web` becomes `engine`. Hashes and the build's own files keep their names.
3. **How:** R2 cannot rename a bucket or a key. The new bucket is made, and every object is copied server-side (`CopyObject`, no bytes downloaded) to its new key, then verified by count and size per folder. 2.63 million copies: about $12 of class A operations, and the 1.6 TB stored twice until the old bucket is deleted. At about 100 copies a second that is 7 to 8 hours, run by a workflow (`assets-to-r2.yml`'s rclone) or on the owner's PC, not a cloud session.
4. **The code, in one pull request after the copy:** every `'bf2017-assets'` → `'assets'`; `wrangler.jsonc`'s `PLAY` binding to `assets`; the scripts' keys under a `bf2017/` segment → `game/`, and `cooked/bf2-web/` → `cooked/engine/`; the docs that name the bucket.
5. **The switch:** deploy. Then audit:
   - `/battlefront/engine/` plays and every file it asks for answers 200;
   - `/bake/ask` writes to the new bucket;
   - `node scripts/assets-check.mjs` passes;
   - the scripts' `--dry` lists resolve.
6. **The old bucket** is kept, untouched, for 7 days after the switch, then deleted on the owner's yes.

## Asked of the owner

- **Scope:** the bucket's name and the two folder names, as above? Renaming the files whose names the engine uses would break the play site, so they stay.
- **Where the copy runs:** the workflow, or the PC (OpenCode).
- **The repository's own names** (`scripts/bf2017-*.mjs`, `src/data/bf2017/`, `bf2-web`): renamed too, or the bucket alone?
