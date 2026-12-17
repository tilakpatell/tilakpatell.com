"""Build hda/tat_physics_stamp.hda: SOP type 'tat_physics::stamp::1.0'.

Run with hython:  hython make_hda.py
Copies the HDA to $TAT_SHARED/physics/hda/ (default C:/Users/tilak/tatooine-master).

Input 0: a heightfield (needs a 'height' layer).
Input 1: points with s@load, s@material (else the 'material' parm), f@heading (radians
about +Y, 0 = facing +Z), optional s@side ('R' default, 'L' mirrors), optional f@weight.
A Python SOP inside adds the stamps into 'height' and max-combines wet, disturbed,
contact and crack into heightfield layers (created matching 'height' if missing).
"""
import os
import shutil

import hou

HERE = os.path.dirname(os.path.abspath(__file__))
HDA_DIR = os.path.join(HERE, "hda")
HDA_FILE = os.path.join(HDA_DIR, "tat_physics_stamp.hda")
SHARED = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")

CODE = r'''
import os, sys
import numpy as np
import hou

node = hou.pwd()
hda = node.parent()
geo = node.geometry()

code_dir = hda.evalParm("code_dir")
if code_dir not in sys.path:
    sys.path.insert(0, code_dir)
import bake

shared = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")
# (a literal dollar-sign name in this code would be expanded by Houdini itself, so build it)
_var = chr(36) + "TAT_SHARED"
stamps_root = hda.parm("stamps_root").unexpandedString().replace(_var, shared).replace(chr(36) + "{TAT_SHARED}", shared)
default_mat = hda.evalParm("material") or "sand"

LAYERS = ("wet", "disturbed", "contact", "crack")

def vol(name):
    for p in geo.prims():
        if p.type() == hou.primType.Volume and p.attribValue("name") == name:
            return p
    return None

hv = vol("height")
if hv is None:
    raise hou.NodeError("input 0 has no 'height' layer")

def info_of(v):
    p00 = v.indexToPos((0, 0, 0))
    p10 = v.indexToPos((1, 0, 0))
    p01 = v.indexToPos((0, 1, 0))
    return bake.volume_grid_info(v.resolution(), p00, p10, p01)

info = info_of(hv)
base = bake.volume_to_grid(hv.allVoxelsAsString(), info)

pts_geo = node.inputGeometry(1) if hasattr(node, "inputGeometry") else node.inputs()[1].geometry()
steps = []
if pts_geo is not None:
    pts = pts_geo.points()
    n = len(pts)
    if n:
        P = np.array(pts_geo.pointFloatAttribValues("P")).reshape(n, 3)
        load = pts_geo.pointStringAttribValues("load") if pts_geo.findPointAttrib("load") else None
        if load is None:
            raise hou.NodeError("input 1 needs a string point attribute 'load'")
        mat = pts_geo.pointStringAttribValues("material") if pts_geo.findPointAttrib("material") else [""] * n
        head = pts_geo.pointFloatAttribValues("heading") if pts_geo.findPointAttrib("heading") else [0.0] * n
        wt = pts_geo.pointFloatAttribValues("weight") if pts_geo.findPointAttrib("weight") else [1.0] * n
        side = pts_geo.pointStringAttribValues("side") if pts_geo.findPointAttrib("side") else [""] * n
        for i in range(n):
            steps.append({"p": [float(P[i, 0]), float(P[i, 1]), float(P[i, 2])],
                          "headingRad": float(head[i]), "load": load[i],
                          "material": mat[i] or default_mat, "weight": float(wt[i]),
                          "side": side[i] or "R", "t": i})

res = bake.apply_stamps(base, info["origin"], info["px"], steps, stamps_root)

def put(v, grid):
    v.setAllVoxelsFromString(bake.grid_to_volume(grid, info))

put(hv, res["height"])
for name in LAYERS:
    v = vol(name)
    grid = res[name]
    if v is None:
        v = geo.createVolume(*hv.resolution())
        v.setTransform(hou.Matrix4(hv.transform()))
        v.vertex(0).point().setPosition(hv.vertex(0).point().position())
        v.setAttribValue("name", name)
    else:
        grid = np.maximum(grid, bake.volume_to_grid(v.allVoxelsAsString(), info_of(v)))
    put(v, grid)
'''


def build():
    os.makedirs(HDA_DIR, exist_ok=True)
    geo = hou.node("/obj").createNode("geo", "mk")
    sub = geo.createNode("subnet", "stamp")
    ins = sub.indirectInputs()
    py = sub.createNode("python", "stamp_py")
    py.setInput(0, ins[0])
    py.setInput(1, ins[1]) if len(ins) > 1 else None
    py.parm("python").set(CODE)
    py.setDisplayFlag(True)
    py.setRenderFlag(True)

    hda = sub.createDigitalAsset(
        name="tat_physics::stamp::1.0", hda_file_name=HDA_FILE,
        description="Tat Physics Stamp", min_num_inputs=2, max_num_inputs=2)
    d = hda.type().definition()
    d.setComment("Footprint and track stamps by load and material: adds stamps (Bekker sinkage, "
                 "push-up rim, slump to repose) into a heightfield's height layer and max-combines "
                 "wet, disturbed, contact, crack layers. Input 1: points with s@load, s@material, "
                 "f@heading (rad about Y, 0 = +Z), optional s@side (R default, L mirrors), optional f@weight.")
    ptg = d.parmTemplateGroup()
    ptg.append(hou.StringParmTemplate("material", "Default Material", 1, default_value=("sand",),
                                      help="Used for points without s@material"))
    ptg.append(hou.StringParmTemplate("code_dir", "Code Dir", 1, default_value=(HERE.replace("\\", "/"),),
                                      string_type=hou.stringParmType.FileReference,
                                      file_type=hou.fileType.Directory,
                                      help="Folder holding bake.py and stamps_core.py"))
    ptg.append(hou.StringParmTemplate("stamps_root", "Stamps Root", 1,
                                      default_value=("$TAT_SHARED/physics/stamps/v001",),
                                      string_type=hou.stringParmType.FileReference,
                                      file_type=hou.fileType.Directory,
                                      help="Folder with <load>/<material>/ stamps (TAT_SHARED defaults to C:/Users/tilak/tatooine-master)"))
    d.setParmTemplateGroup(ptg)
    d.save(HDA_FILE)
    hou.hda.installFile(HDA_FILE)
    geo.destroy()
    out = os.path.join(SHARED, "physics", "hda")
    os.makedirs(out, exist_ok=True)
    shutil.copy2(HDA_FILE, os.path.join(out, os.path.basename(HDA_FILE)))
    print("wrote", HDA_FILE, "and", out)


if __name__ == "__main__":
    build()
