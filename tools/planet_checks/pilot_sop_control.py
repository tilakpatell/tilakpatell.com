"""Rectangular Houdini heightfield transport control. Run only via take_place.py."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np


VOLUME_PROGRAM = """
import hou

geo = hou.pwd().geometry()
height = next(prim for prim in geo.prims() if prim.attribValue('name') == 'height')
shape, step, origin, payload = hou.session.p0b_volume
ny, nx = shape
if tuple(height.resolution()) != (ny, nx, 1):
    raise ValueError('Unexpected rectangular heightfield resolution: ' + str(height.resolution()))
p00 = height.indexToPos((0, 0, 0))
north_step = height.indexToPos((1, 0, 0)) - p00
east_step = height.indexToPos((0, 1, 0)) - p00
if (east_step - hou.Vector3((step, 0, 0))).length() > 1e-4:
    raise ValueError('Unexpected Houdini east stride: ' + str(east_step))
if (north_step - hou.Vector3((0, 0, step))).length() > 1e-4:
    raise ValueError('Unexpected Houdini north stride: ' + str(north_step))
target = hou.Vector3((origin[0], 0, origin[1]))
geo.transform(hou.hmath.buildTranslate(target - p00))
for name, raw in payload.items():
    layer = next(prim for prim in geo.prims() if prim.attribValue('name') == name)
    layer.setAllVoxelsFromString(raw)
"""


def make_nodes(hou, fields, step, origin):
    """Adapt the legacy transposed [north,east] storage to unequal dimensions."""
    shape = fields["height"].shape
    if len(shape) != 2 or min(shape) < 2 or not all(
        layer.shape == shape and np.isfinite(layer).all() for layer in fields.values()
    ):
        raise ValueError("Expected co-registered finite rectangular layers")
    ny, nx = shape
    geo = hou.node("/obj").createNode("geo")
    field = geo.createNode("heightfield")
    field.parm("sizex").set(nx * step)
    field.parm("sizey").set(ny * step)
    field.parm("gridspacing").set(step)
    payload = {k: np.ascontiguousarray(v.T, dtype=np.float32).tobytes() for k, v in fields.items()}
    hou.session.p0b_volume = (shape, step, origin, payload)
    writer = geo.createNode("python")
    writer.setInput(0, field)
    writer.parm("python").set(VOLUME_PROGRAM)
    result = writer.geometry()
    return geo, writer, result


def read_layers(geometry, shape):
    ny, nx = shape
    layers = {}
    for prim in geometry.prims():
        key = prim.attribValue("name")
        if key in layers or tuple(prim.resolution()) != (ny, nx, 1):
            raise ValueError(f"Duplicate or unregistered Houdini volume: {key}")
        layer = np.frombuffer(prim.allVoxelsAsString(), np.float32).reshape(nx, ny).T.copy()
        if not np.isfinite(layer).all():
            raise ValueError(f"Nonfinite Houdini volume {key}")
        layers[key] = layer
    return layers


def control_case(hou, shape, start_ij):
    ny, nx = shape
    step = 175.0
    start_i, start_j = start_ij
    east = (np.arange(start_i, start_i + nx) + 0.5) * step
    north = (np.arange(start_j, start_j + ny) + 0.5) * step
    x, z = np.meshgrid(east, north)
    expected = (517.25 + x * 0.02 - z * 0.006).astype(np.float32)
    expected[4, 7] += 9.5
    mask = np.full(shape, 0.75, dtype=np.float32)
    geo, writer, geometry = make_nodes(hou, {"height": expected, "mask": mask}, step, (east[0], north[0]))
    try:
        layers = read_layers(geometry, shape)
        if not np.array_equal(layers["height"], expected) or not np.array_equal(layers["mask"], mask):
            raise ValueError("Houdini no-op changed heights or mask")
        volume = next(prim for prim in geometry.prims() if prim.attribValue("name") == "height")
        probes = []
        for i, j in ((0, 0), (nx-1, 0), (0, ny-1), (nx-1, ny-1), (7, 4), (nx//2, ny//2)):
            index = (j, i, 0)
            position = volume.indexToPos(index)
            expected_position = hou.Vector3((east[i], 0, north[j]))
            position_error = (position - expected_position).length()
            inverse = tuple(volume.posToIndex(expected_position))
            value = volume.voxel(index)
            if position_error > 1e-3 or inverse != index or value != expected[j, i]:
                raise ValueError(f"Voxel axis, inverse coordinate or height mismatch at {index}")
            probes.append({"relative_ji": [j, i], "houdini_xyz_m": list(position),
                           "position_error_m": position_error, "height_m": value})
        return {"chart_origin_ij": start_ij, "shape_ji": shape, "probes": probes,
                "zero_height_delta": True, "zero_mask_delta": True,
                "height_sha256": hashlib.sha256(expected.tobytes()).hexdigest()}
    finally:
        geo.destroy()
        del hou.session.p0b_volume


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.output.exists():
        raise FileExistsError(args.output)
    import hou
    result = {"houdini_build": hou.applicationVersionString(), "cell_m": 175,
              "axis": "positive X east, positive Z north, Y vertical, volume [north,east,1]",
              "cases": [control_case(hou, (29, 37), (-24, -12)),
                        control_case(hou, (31, 33), (-9, -13))]}
    with args.output.open("x", encoding="utf-8", newline="\n") as stream:
        json.dump(result, stream, indent=2)
        stream.write("\n")


if __name__ == "__main__":
    main()
