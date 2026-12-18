# Tatooine v002 coverage replay

Run from the verification worktree in PowerShell. Python requires NumPy and Pillow. The shared publication root must include the desktop packages and the staged web mirror. Regional provenance also reads the absolute legacy Houdini source from the published metadata and the dated R2 inventory.

```powershell
$publication = 'C:/Users/tilak/tatooine-master'
$proof = Join-Path $publication 'notes/planet-checks/coverage'
python -B tools/planet_checks/coverage_map_v002.py $publication --output "$proof/map-v002.json"
python -B tools/planet_checks/coverage_region_v002.py $publication --output "$proof/region-and-provenance-v002.json"
```

The map command requires the current v002 desktop and web pointers and checks both packages against the recorded v002 metadata SHA-256 values. It derives every expected tile from the source grids and from cube-face geometry, then reconciles tile sets, byte totals and the web index. It decodes every layer, compares the quantized payload to source data and compares the mirror byte for byte. It integrates cell boundaries in solid angle and cross-checks each tile against spherical triangles. The readback height tolerance is 0.051 m for the 0.1 m quantization step, and packed material bytes must agree exactly. Temporary controls cover an absent file, an unreadable PNG, an altered uint16 payload of the right length and a healthy layer. An invalid baseline raises an error before writing new evidence. Tile errors, inconsistent totals and native-field range errors produce a failing exit code with details in the JSON.

The grouped `verified_triples` and `verified_native_km2` fields measure desktop readback. Mirror integrity is tracked by `web_identical_layers`, the web index and all corresponding errors. Either package can fail the command.

The regional command scans the manifest-backed raw Float32 grids and checks declared staged-web files by size, SHA-256 prefix and format. Its report records data faults separately from the version and coverage observations. It integrates true sphere area for the region and the union of its finer place windows using the azimuthal equidistant projection Jacobian. It records input fingerprints, mouth pointer and payloads, backdrop envelopes, catalog coordinates, native near mask defaults and R2 inventory matches. The legacy source path in the map manifest is required to reproduce the provenance check. The region scan reads tens of GB of local grids.

Review JSON details with the baseline note at `notes/planet-checks/coverage/README.md` in the publication root. This replay verifies the staged local packages. For a newly published tier, record its independent version pointers and input hashes, confirm its field semantics and verify the packaging rules before adapting the checks. The v002 commands have no version override. A future tier with a different schema needs its own baseline.
