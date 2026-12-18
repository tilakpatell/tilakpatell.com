# Standard stormtrooper USD

Desktop W001 asset repair using the owner-supplied Battlefront II (2017) source. Project permission is recorded in [the asset notes](../../../docs/assets/battlefront-2017.md).

Run the commands from the repository root. Use a fresh local output folder with `source-r2.glb` copied in. The source object key is `2fe419352123/models/galaxy/bf2017/crew/stormtrooper.glb`. Its SHA-256 is `2fe419352123f2e4ab90b642269e9acf95db78c1759dd161a56e39b0cc143f3c`.

Use the installed repository Node dependencies and KTX Tools. Tested with Blender 5.2.2 LTS, OpenUSD 26.11 (`pxr`), and CPython 3.12.10 with `numpy` and `Pillow`. Use normal CPython mode so audit assertions run. Leave `-O`, `-OO` and `PYTHONOPTIMIZE` unset.

```powershell
node scripts/desktop/stormtrooper/prepare.cjs "$output/source-r2.glb" $output $ktx
& $blender --background --factory-startup --threads 3 --python-exit-code 1 --python scripts/desktop/stormtrooper/export.py -- $output
python scripts/desktop/stormtrooper/finish.py $output
python scripts/desktop/stormtrooper/audit.py $output
```

`$output` is the package folder. `$ktx` and `$blender` are the installed executable paths. The two USDCs require only the nine PNGs under `source/`. The audit relocates the package and checks every face, material assignment and UV against the decoded GLTF. It also checks the skin, shader connections and a nested USD instance.

Reference `/Stormtrooper` at unit scale using +Y up. Published v001 geometry faces -Z despite its authored `frontAxis` value of +Z. V002 changes that value to -Z on both USDs and preserves the geometry and rig. Keep an already-correct v001 placement heading when switching to v002. The current audit expects -Z metadata and evaluates both rigged foot-to-toe directions in stage space at rest. Use `trooper-standing.usdc` for static placement and `trooper-rigged.usdc` for retargeting. Recompute extents for animation clips. The sandtrooper checkpoint costume uses a different source asset.

The audit does not render. Judge the Karma appearance when the shared W001 render can include it.
