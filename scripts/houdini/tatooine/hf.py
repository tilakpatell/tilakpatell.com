"""Arrays into Houdini heightfields and back. Arrays run rows south first, x east; a layer a name."""
import time

import numpy as np

import hou

_count = [0]

_FILL = '''
import hou
g = hou.pwd().geometry()
have = {p.attribValue('name'): p for p in g.prims()}
src = have['mask']
for name, buf in hou.session.hf_layers[%r].items():
    v = have.get(name)
    if v is None:
        v = g.createVolume(*src.resolution(), bounding_box=src.boundingBox())
        m = hou.Matrix4(src.transform())
        at = src.vertex(0).point().position()
        for k in range(3):
            m.setAt(3, k, at[k])
        v.setTransform(m)
        v.setAttribValue('name', name)
        v.setIntrinsicValue('volumevisualmode', 'heightfield') if name == 'height' else None
    v.setAllVoxelsFromString(buf)
'''


def field(layers, cell):
    """A heightfield node holding the layers ({ name: n x n array }, 'height' among them)."""
    n = layers['height'].shape[0]
    geo = hou.node('/obj').createNode('geo')
    hf = geo.createNode('heightfield')
    hf.parm('sizex').set(n * cell)
    hf.parm('sizey').set(n * cell)
    hf.parm('gridspacing').set(cell)
    _count[0] += 1
    key = _count[0]
    hou.session.__dict__.setdefault('hf_layers', {})[key] = {k: np.ascontiguousarray(v.T, np.float32).tobytes() for k, v in layers.items()}
    py = geo.createNode('python')
    py.setInput(0, hf)
    py.parm('python').set(_FILL % key)
    return py


def then(node, kind, masks=None, **parms):
    """The next node after this one; a parm named `<name>_by` takes a layer as that control's mask.

    The erosion nodes read their masks from their SECOND input only: a mask
    layer in the first is passed through and ignored without a word. `masks`
    is the node holding them (this one, when not given).
    """
    n = node.parent().createNode(kind)
    n.setInput(0, node)
    if any(k.endswith('_by') for k in parms):
        n.setInput(1, masks or node)
    for k, v in parms.items():
        if k.endswith('_by'):
            n.parm(k[:-3] + 'maskmode').set('maskon')
            n.parm(k[:-3] + 'masklayer').set(v)
        else:
            n.parm(k).set(v)
    return n


def cook(node, what=''):
    """Cook it and read every layer back: { name: array }."""
    t = time.time()
    g = node.geometry()
    if node.errors():
        raise SystemExit(f'{node.type().name()}: {node.errors()}')
    out = {}
    for p in g.prims():
        r = p.resolution()
        out[p.attribValue('name')] = np.frombuffer(p.allVoxelsAsString(), np.float32).reshape(r[1], r[0]).T.copy()
    print(f"[{time.strftime('%H:%M:%S')}] {what or node.type().name()} in {time.time() - t:.1f}s", flush=True)
    return out


def clear():
    """Let go of every field made so far: a region's layers run to gigabytes."""
    for n in hou.node('/obj').children():
        n.destroy()
    hou.session.__dict__.get('hf_layers', {}).clear()
