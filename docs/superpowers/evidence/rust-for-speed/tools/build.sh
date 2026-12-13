#!/bin/sh
# Builds the two benchmark crates to WebAssembly under lab/rust-for-speed/
# (ignored by git), plain and with SIMD. Run from the repository's root.
# Needs: rustup target add wasm32-unknown-unknown
set -e
here=docs/superpowers/evidence/rust-for-speed/tools
out=lab/rust-for-speed
mkdir -p "$out"
for crate in mclight fnl; do
  (cd "$here/$crate" && cargo build --release --target wasm32-unknown-unknown --target-dir "../../../../../../$out/target")
  cp "$out/target/wasm32-unknown-unknown/release/$( [ $crate = fnl ] && echo fnlbench || echo mclight ).wasm" "$out/$crate-scalar.wasm"
  (cd "$here/$crate" && RUSTFLAGS="-C target-feature=+simd128" cargo build --release --target wasm32-unknown-unknown --target-dir "../../../../../../$out/target-simd")
  cp "$out/target-simd/wasm32-unknown-unknown/release/$( [ $crate = fnl ] && echo fnlbench || echo mclight ).wasm" "$out/$crate-simd.wasm"
done
ls -la "$out"/*.wasm
