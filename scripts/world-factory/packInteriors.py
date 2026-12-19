"""Write lossless, indexed TC01 collision files from the Tatooine unified NPZ."""
import argparse
import gzip
import json
from pathlib import Path
import struct

import numpy as np


def pack_sites(collision_path, portals_path, output):
    meta_bytes = portals_path.read_bytes()
    meta = json.loads(meta_bytes)
    if meta["schema"] != "tatooine.interiors-unified.v1":
        raise ValueError("Expected the unified Tatooine interior export")
    output.mkdir(parents=True, exist_ok=True)
    with np.load(collision_path, allow_pickle=False) as collision:
        for site in meta["siteOrder"]:
            if not site.isascii() or not site.isalnum():
                raise ValueError(f"Invalid site identifier {site!r}")
            soups = [collision[f"{site}__{name}_tris"] for name in ("walkable", "ceiling", "wall")]
            flat = np.concatenate([soup.reshape(-1, 3) for soup in soups]).astype("<f4", copy=False)
            if not np.isfinite(flat).all():
                raise ValueError(f"Non-finite vertex in {site}")
            vertices, indices = np.unique(flat, axis=0, return_inverse=True)
            header = struct.pack("<4s4I", b"TC01", len(vertices), *(len(soup) for soup in soups))
            payload = header + vertices.astype("<f4", copy=False).tobytes() + indices.astype("<u4", copy=False).tobytes()
            packed = gzip.compress(payload, compresslevel=9, mtime=0)
            (output / f"{site}.colbin.gz").write_bytes(packed)
            print(f"{site} {sum(map(len, soups)):,} triangles {len(packed):,} bytes")
    (output / "tatooine_interiors_portals.json").write_bytes(meta_bytes)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("collision", type=Path)
    parser.add_argument("portals", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    pack_sites(args.collision, args.portals, args.output)
