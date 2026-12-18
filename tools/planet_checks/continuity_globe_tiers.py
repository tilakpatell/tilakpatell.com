"""Compare existing W001 orbit shell and local terrain at common radial rays."""

import argparse
import json
from pathlib import Path

import numpy as np
from pxr import Sdf, Usd, UsdGeom

from continuity_globe import ARCHIVED_BEND, BACKDROP, DIAGNOSTIC, RADIUS, SHELL, digest, read_coordinates, unit, verify_pins
from continuity_region import metadata, values
from continuity_registration import FRAMES, index_of


CENTER = np.array([0, -RADIUS, 0])
SITES = ("mos_eisley", "canyon_mouth", "great_mesra_plateau", "jabba_palace",
         "pit_of_carkoon", "jundland_wastes", "western_dune_sea")
LAND = {
    "anchor": ("t_5_2", "mesh"),
    "mos_eisley": ("t_5_3", "raster-only"),
    "canyon_mouth": ("t_5_3", "raster-only"),
    "great_mesra_plateau": ("t_3_5", "raster-only"),
    "jabba_palace": ("t_0_9", "mesh"),
    "pit_of_carkoon": ("t_4_7", "raster-only"),
}
REGION_PINS = {
    "tiles/t_5_2": ("38c6d024373ab48e2eed40d97363a7a5531e15cb410e78a9499d4765fecc4af5",
                    "a6aad566e5acd66e8bc8eac8db63dce7f1d3084a1136cb2de89916a84eff29d6",
                    "59c55b767e71a05d010bf825e9feb1a9d3ca137f3efc765a84a825eddbe29fcb"),
    "tiles/t_5_3": ("da5c4fdc2463bfb8c00df6201bf0eff2500ab13cc1c0a9c4261505aa16ff2931",
                    "33300d31b2f3fd0d21d4e96eaba2352f110504b99c338576c5dc2856cbee7f1c",
                    "60007120129867a022b1b17a771de8032e885d5d0a734b4f995e5962ce4a7c1a"),
    "tiles/t_3_5": ("7c9ce4ec9db7100b7b0c29b9079047cc492550d7835209827a9a1421c28425bd",
                    "04ffb28272edc93209ceac7fee54e6e175efada98d29295ffe949c3f91f95d93",
                    "fc4bc7e4e7a914b58c3bc28dd82ed1bac2ac52dba3afaa99dc1201dc1d40301f"),
    "tiles/t_0_9": ("4239339a08271cd0c21fe31a4d6e4bbd6bb91de0491dd7b0618a6da9ba5037db",
                    "59527fbca435be74d7018faaa8201930c74346cdb7d5c6aba9123c2314fecaba",
                    "3b731d07f0355b0a13df11ddad92f6f2003c178900af6c2fc4d3ad8a9a192bd5"),
    "tiles/t_4_7": ("c69ccc922264b1f77afd07f61544a75124b8c770beba8e50167c9b03ea2f5628",
                    "2852082f7b121bd030b81307578c3006c4ae224079d0aee1465fe49595badb1e",
                    "607dbb3122a743a578cd0a4821c156940f8ebec0485ce6e49ecaf8c0cd906a19"),
    "places/mos_eisley": ("c13b244110ffacb52fbb62695328134c41e8a978bcf68937b1912038300d4801",
                           "272b2a5fe1450053051aa0db38e595c3cac54e76ab287a66e02e90563146a724",
                           "d0b08444dfebc4607dd7d2e6281af9f033504b8602201280fbf317eeccb45604"),
}
SHARED_PINS = {
    f"{BACKDROP}/backdrop.usdc": "e6288ae7731ca3ac9f4c11ade52c937c118f34ad8e8f68ed2676fe09d7ecc37b",
    ARCHIVED_BEND: "016a530961616014959343f4548b21ae73c6e5d6264654aba5567b68f6da8e43",
    "planet/places.json": "0a1b64663ffb497e5d111e1dcb8ccf3920b59a3efe51c96db3d87f80b5546b56",
    "placement/work/mgr-land-v4/reseat-v4-v002.json": "16bc029b2d83cad077adec68fa72c2fce295c8c448a7346c34957457ae245984",
}


def verified_sources(root):
    verify_pins(root)
    pins = dict(SHARED_PINS)
    for directory, hashes in REGION_PINS.items():
        for name, identity in zip(("land.usd", "height.npy", "meta.json"), hashes, strict=True):
            pins[f"land/region/v002/{directory}/{name}"] = identity
    for path, identity in pins.items():
        if digest(root / path) != identity:
            raise ValueError(f"Unexpected local source SHA-256: {path}")
    return pins


def geographic_ray(xz):
    angle = np.linalg.norm(xz) / RADIUS
    factor = np.sinc(angle / np.pi) / RADIUS
    return np.array([xz[0] * factor, np.cos(angle), xz[1] * factor])


def exact_bend(points):
    arc = np.hypot(points[:, 0], points[:, 2]) / RADIUS
    factor = (1 + points[:, 1] / RADIUS) * np.sinc(arc / np.pi)
    return np.column_stack((points[:, 0] * factor,
                            (RADIUS + points[:, 1]) * np.cos(arc) - RADIUS,
                            points[:, 2] * factor))


def ray_height(ray, quads):
    if not np.isfinite(ray).all() or not np.isfinite(quads).all():
        raise ValueError("Nonfinite radial comparison")
    hits = []
    for quad in quads:
        for triangle in (quad[[0, 1, 2]], quad[[0, 2, 3]]):
            edges = triangle[1:] - triangle[0]
            matrix = np.column_stack((ray, -edges.T))
            if abs(np.linalg.det(matrix)) < 1e-8:
                continue
            distance, u, v = np.linalg.solve(matrix, triangle[0] - CENTER)
            if distance > 0 and min(u, v, 1-u-v) >= -1e-7:
                hits.append(float(distance - RADIUS))
    if not hits:
        return None
    if max(hits) - min(hits) > 0.01:
        raise ValueError("Conflicting heights on one radial ray")
    return max(hits)


def radial_pair(ray, quads):
    height = ray_height(ray, quads)
    if height is None:
        return None
    datum = ray_height(ray, RADIUS * unit(quads - CENTER) + CENTER)
    if datum is None:
        raise ValueError("Faceted zero-relief datum misses radial ray")
    return dict(actualRadialHeightM=height, sameMeshZeroReliefRadialHeightM=datum,
                reliefAboveFacetedDatumM=height - datum)


def mesh_arrays(stage, path):
    mesh = UsdGeom.Mesh.Get(stage, path)
    if not mesh:
        raise ValueError(f"Unavailable authored mesh {path}")
    transform = np.array(mesh.ComputeLocalToWorldTransform(Usd.TimeCode(1)))
    if not np.allclose(transform, np.eye(4), atol=1e-12, rtol=0):
        raise ValueError("Unexpected nonidentity mesh transform")
    points = np.asarray(mesh.GetPointsAttr().Get())
    indices = np.asarray(mesh.GetFaceVertexIndicesAttr().Get())
    counts = np.asarray(mesh.GetFaceVertexCountsAttr().Get())
    if (points.ndim != 2 or points.shape[1] != 3 or not np.isfinite(points).all()
            or not len(counts) or not np.all(counts == 4) or len(indices) != 4 * len(counts)
            or indices.min() < 0 or indices.max() >= len(points)):
        raise ValueError(f"Invalid points or quad indices at {path}")
    return points, indices.reshape(-1, 4)


def local_tile_data(directory, east_north, ray, prim, expected):
    origin, cell, side = metadata(directory)
    ij = (east_north-origin) / cell
    if np.any(ij < 0) or np.any(ij > side-1):
        raise ValueError(f"Required probe outside registered source: {directory}")
    path = directory / "land.usd"
    stage = Usd.Stage.Open(str(path), load=Usd.Stage.LoadNone)
    points, quads = mesh_arrays(stage, prim)
    x, z = np.minimum(np.floor([ij[0], side-1-ij[1]]).astype(int), side-2)
    first = z*side+x
    matches = quads[quads[:,0] == first]
    raster = float(values(directory, "height", east_north[None])[0])
    if not np.isfinite(raster):
        raise ValueError(f"Nonfinite required raster probe: {directory}")
    if len(matches) == 0:
        if expected != "raster-only":
            raise ValueError(f"Expected cell absent from {directory}")
        return dict(status=expected, sourceGridCellM=cell, rasterHeightM=raster,
                    actualBentLocation="authored mesh has a cut or omission at this raster sample")
    if len(matches) != 1 or expected != "mesh":
        raise ValueError(f"Unexpected land mesh face count for {directory}")
    indices = matches[0]
    quad = points[indices].astype(np.float64)
    xz = east_north * [1,-1]
    if np.any(xz < quad[:, [0,2]].min(axis=0)) or np.any(xz > quad[:, [0,2]].max(axis=0)):
        raise ValueError(f"Incorrect land mesh grid cell at {path}: {xz.tolist()} vs {quad.tolist()}")
    result = radial_pair(ray, exact_bend(quad)[None])
    if result is None:
        raise ValueError("Bent land mesh does not intersect the registered ray")
    return dict(**result, status=expected, sourceGridCellM=cell, rasterHeightM=raster,
                actualBentLocation="local authored USD points bent once analytically")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    root = args.master.resolve()
    pins = verified_sources(root)
    region = root / "land/region/v002"
    coords = read_coordinates(root)
    rotation = np.array(coords["globalToUsdRotationRows"])
    sources = {"anchor": [0,0], **{key: coords["places"][key]["usdXZ_M"] for key in SITES}}
    shell_stage = Usd.Stage.Open(str(root / DIAGNOSTIC), load=Usd.Stage.LoadNone)
    shell_points, globe_quads = mesh_arrays(shell_stage, "/World/W001Globe/terrain")
    if len(globe_quads) != 6 * 256**2:
        raise ValueError("Unexpected fixed globe subdivision count")
    backdrop = Usd.Stage.Open(str(root / BACKDROP / "backdrop.usdc"), load=Usd.Stage.LoadNone)
    archived = Sdf.Layer.FindOrOpen(str(root / ARCHIVED_BEND))
    backdrop_meshes = {}
    for level in ("inner", "outer"):
        path = "/World/Planet/backdrop/" + level
        flat, quads = mesh_arrays(backdrop, path)
        bent = np.asarray(archived.GetAttributeAtPath(path + ".points").default)
        if bent.shape != flat.shape or not np.isfinite(bent).all():
            raise ValueError(f"Invalid archived bent points at {path}")
        backdrop_meshes[level] = (flat[:, [0,2]], quads, bent)
    result = {}
    for key, position in sources.items():
        xz = np.array(position)
        ray = geographic_ray(xz)
        geographic = rotation.T @ ray
        latitude = np.degrees(np.arcsin(geographic[1]))
        longitude = np.degrees(np.arctan2(-geographic[2], geographic[0]))
        face, j, i = index_of(geographic, 256)
        qid = (face*256+j)*256+i
        globe_sample = radial_pair(ray, shell_points[globe_quads[qid:qid+1]].astype(np.float64))
        if globe_sample is None:
            raise ValueError("Missing globe witness")
        row = dict(latLonDeg=[latitude, longitude], usdXZM=xz.tolist(), globeFaceJI=[face,j,i],
                   globe256=globe_sample, backdrop={},
                   land4m=dict(status="outside published regional footprint"),
                   place1m=dict(status="no registered place raster at this catalogue coordinate"))
        for level, (flat, quads, bent) in backdrop_meshes.items():
            spacing = 125 if level == "inner" else 1000
            close = np.all(np.abs(flat - xz) <= spacing * 1.1, axis=1)
            selected = quads[np.all(close[quads], axis=1)]
            sample = radial_pair(ray, bent[selected].astype(np.float64))
            expected = (level, key) in {("inner", "jundland_wastes"), ("outer", "western_dune_sea")}
            if (sample is not None) != expected:
                raise ValueError(f"Unexpected archived backdrop ray result for {key}/{level}")
            row["backdrop"][level] = dict(sample, status="mesh") if expected else dict(status="outside authored mesh coverage")
        en = xz * [1,-1]
        if key in LAND:
            tile_id, status = LAND[key]
            row["land4m"] = local_tile_data(region / "tiles" / tile_id, en, ray, "/tile/land", status)
        if key == "mos_eisley":
            row["place1m"] = local_tile_data(region / "places" / key, en, ray, "/place/land", "mesh")
        for sample in [*row["backdrop"].values(), row["land4m"], row["place1m"]]:
            if sample is not None and "actualRadialHeightM" in sample:
                sample["radialDifferenceVsShellM"] = sample["actualRadialHeightM"] - globe_sample["actualRadialHeightM"]
                sample["reliefDifferenceVsShellM"] = sample["reliefAboveFacetedDatumM"] - globe_sample["reliefAboveFacetedDatumM"]
        result[key] = row
    summary = dict(radiusM=RADIUS, datumM=0, geometryTriangleSplit="quad diagonal 0–2",
                   scope="diagnostic comparison across independently composed tiers",
                   diagnosticMeshPrims=[str(p.GetPath()) for p in shell_stage.Traverse() if p.IsA(UsdGeom.Mesh)],
                   diagnosticSha256=digest(root / DIAGNOSTIC), shellSha256=digest(root / SHELL), localSourceSha256=pins,
                   samples=result)
    document = json.dumps(summary, indent=2, allow_nan=False) + "\n"
    with args.output.open("x", encoding="utf-8") as stream:
        stream.write(document)


if __name__ == "__main__":
    main()
