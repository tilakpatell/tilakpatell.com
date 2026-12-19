"""Source identity for the placement tile producer and its USD writer."""

import hashlib
import json
from pathlib import Path


# Exact LF Git blob and CRLF checkout digests, in that order.
CHECKOUT_SHA256 = {
    "placement/frames.py": (
        "b00ece2516c8cada1bcead566a9bfc501588ad2af93a0e14c6dde429e0fac486",
        "eb37087bfe995dd6d8549435cee7977519f98188fff18be86b69c61abf6ca4af",
    ),
    "placement/ground.py": (
        "764d196fa1d12056b90e09188a421349585c7d735fc5d9c7bf7ecb8fa30ce637",
        "1415f6a8dcbdb937f1d9ce3036b739cfd7c730e7306ce123270709f06accfd60",
    ),
    "placement/plants.py": (
        "c264cbb3cfacfd20affbd2081ebd321c3fb50a48f95236abf09a57f8836ac352",
        "1f77d49cf0b7c9a37cf386f521d330ccbd997b8f32a658a63f47d3a192d23168",
    ),
    "placement/region_usd.py": (
        "cb271e4ba9fed40bca5e037482487a50156c970e3f6548b10e12a9f871dbce74",
        "9c3573898bd8ae503f0be1014366e519b1bda8d526c6fe42a78389989e298a73",
    ),
    "placement/rockfall.py": (
        "8da76314a73c766646d00c89f498c552b837e471b165cffc8db34cd3ccda48f0",
        "418f95b7943e74eb7a06e4f0a799bd6b371ffa3beeb8601c07c48ec47431c299",
    ),
    "placement/rocks_region.py": (
        "383b0b228f7a1e084f06e372ec0ab76e21e4fb868974d7b05ea54cb65051aa8b",
        "cbf33a15cfcd35081848f9fed38201605baea28b265610d7d2935097151eb3be",
    ),
    "placement/scatter.py": (
        "3bc1cfbfd4c96fa49a8555aec9e1a066316ae384e56b09f67dfc2ba7e0f9a777",
        "d01ea255e1c44988b0befe120d12027cd9076b907b1209a9e539b8370a628cc0",
    ),
    "placement/sizes.py": (
        "c951a59614d8c4509ca094f506fdbaadb1de7a3bcbe87ad8085a316f97dacea8",
        "e677453bf767955337e7463248271e6a42bf79cc11464e87d0af2f88524dc846",
    ),
    "placement/tile.py": (
        "a91d7cd86e3386bbe9cc80f07bcec813c065264ee59c926fd7ebb7ca2d31f2c7",
        "b4bb2e1c6204ed894d8da28105eb761ee9bf10890675dd93baebe9ded39a4a67",
    ),
    "placement/tile_layer.py": (
        "5cab291ac994266fe33480db8e03ea5277214076d7c4cee76b048bf764c1f544",
        "d254c41ef6eef7fb40dfe30ad3dd1a5fb604feca9c5d8ff0c08db76f53bf1d31",
    ),
    "placement/tile_usd.py": (
        "33c9690709b33f8fd7a4c8d8c443e2be63a5d9294010867e8d0340c98a02a34a",
        "573f8be88bf4e017e0858f0f7c83b2f8c370801b65e49ccf82b93158c380096d",
    ),
    "placement/usdlib.py": (
        "a1a997bd22d07e5a3ab0b9af99551dc4ca98dda39ef0a5b05a00114379410099",
        "7eb96e26cc7ec48048502d4d1ccd484e5f4dc770a32cc1687360a1aaac32c058",
    ),
    "recipes/tatooine/placement.json": (
        "889c0f735d32fc3f24cca1fa57c01a3ba1c2b554a9da6fc70112f310e8493476",
        "47f61193b2c017150892d3ca0629ad4023a697f684250ff744fba617d30fc6d2",
    ),
}


def verify_source():
    """Return the checked source hashes, raising before use if any differ."""
    root = Path(__file__).resolve().parent.parent
    canonical = {}
    actual = {}
    for name, allowed in CHECKOUT_SHA256.items():
        path = root / name
        if path.resolve() != path:
            raise RuntimeError(f"placement source path differs from its pinned path: {path}")
        try:
            data = path.read_bytes()
        except OSError as exc:
            raise RuntimeError(f"cannot read pinned placement source: {path}") from exc
        digest = hashlib.sha256(data).hexdigest()
        if digest not in allowed:
            raise RuntimeError(f"placement source hash mismatch: {path} ({digest})")
        canonical[name] = allowed[0]
        actual[name] = digest
    encoded = json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode("ascii")
    return {"sha256": hashlib.sha256(encoded).hexdigest(), "files": canonical, "checkoutFiles": actual}
