"""The stones' shapes, measured once (hython).

For each model: its file, turned Y-up if it was written Z-up, set so its
origin is the centre of the bottom of its box; its a, b and c axes (longest,
middle, shortest, metres); and a light copy for the rigid-body solve (the
convex hull of a reduced mesh, which is what Bullet uses anyway).

    hython protos.py OUT_DIR MODEL_FILE [MODEL_FILE ...]

Writes OUT_DIR/protos.json and OUT_DIR/proxy.bgeo.sc (one primitive group a
model, named p0, p1, ...).
"""
import json
import os
import sys

import hou

PROXY_POLYS = 160


def measure(path, k, geo_node):
    u = geo_node.createNode('usdimport', f'u{k}')
    u.parm('filepath1').set(path.replace('\\', '/'))
    unpack = geo_node.createNode('unpack', f'un{k}')
    unpack.setInput(0, u)
    conv = geo_node.createNode('convert', f'cv{k}')
    conv.setInput(0, unpack)
    g = conv.geometry()
    bb = g.boundingBox()
    size = bb.sizevec()
    # a model written Z-up has its smallest extent on Z far more often than on Y: the rock scans are Z-up
    stage_up = 'Z'
    try:
        from pxr import Usd, UsdGeom
        st = Usd.Stage.Open(path)
        stage_up = UsdGeom.GetStageUpAxis(st)
    except Exception:
        pass
    xf = geo_node.createNode('xform', f'up{k}')
    xf.setInput(0, conv)
    if stage_up == 'Z':
        xf.parm('rx').set(-90)
    g = xf.geometry()
    bb = g.boundingBox()
    c = bb.center()
    mn = bb.minvec()
    # origin: centre of the bottom of the box
    xf2 = geo_node.createNode('xform', f'org{k}')
    xf2.setInput(0, xf)
    xf2.parmTuple('t').set((-c[0], -mn[1], -c[2]))
    meta = model_meta(path)
    own = bool(meta and meta.get('proxy'))
    if own:
        # the model's own light copy (tat-models writes one beside it): the same frame as the model, so the same turn and shift
        pu = geo_node.createNode('usdimport', f'pu{k}')
        pu.parm('filepath1').set(os.path.join(os.path.dirname(path), meta['proxy']['file']).replace('\\', '/'))
        pu.parm('primpattern').set(meta['proxy']['prim'])
        pun = geo_node.createNode('unpack', f'pun{k}')
        pun.setInput(0, pu)
        pcv = geo_node.createNode('convert', f'pcv{k}')
        pcv.setInput(0, pun)
        pxf = geo_node.createNode('xform', f'pup{k}')
        pxf.setInput(0, pcv)
        pxf.parm('rx').set(xf.parm('rx').eval())
        red = geo_node.createNode('xform', f'red{k}')
        red.setInput(0, pxf)
        red.parmTuple('t').set((-c[0], -mn[1], -c[2]))
        # the light copy is often marked purpose "proxy" or "guide", which an import leaves out unless asked
        for p in pu.parms():
            if 'purpose' in p.name() and p.parmTemplate().type() == hou.parmTemplateType.String:
                p.set('default proxy render guide')
        if not red.geometry().prims():
            print(f'  {os.path.basename(path)}: its light copy {meta["proxy"]["prim"]} came in empty',
                  [(p.name(), p.eval()) for p in pu.parms() if 'purpose' in p.name() or 'pattern' in p.name()])
            own = False
    if not own:
        red = geo_node.createNode('polyreduce::2.0', f'red{k}')
        red.setInput(0, xf2)
        red.parm('target').set('poly_count')  # reduce to a count of polygons
        red.parm('finalcount').set(PROXY_POLYS)
    nm = geo_node.createNode('name', f'nm{k}')
    nm.setInput(0, red)
    nm.parm('name1').set(f'p{k}')
    g2 = xf2.geometry()
    bb2 = g2.boundingBox().sizevec()
    ax = sorted([bb2[0], bb2[1], bb2[2]], reverse=True)
    return nm, dict(file=path.replace('\\', '/'), upAxis=stage_up, a=ax[0], b=ax[1], c=ax[2],
                    box=[bb2[0], bb2[1], bb2[2]], ownProxy=own, points=len(g2.points()), prims=len(g2.prims()),
                    origin=[-c[0], -mn[1], -c[2]], family=(meta or {}).get('family'),
                    bed=(meta or {}).get('bed'), sink=(meta or {}).get('sink'))


def model_meta(path):
    """tat-models' meta.json beside a model, if there is one."""
    p = os.path.join(os.path.dirname(path), 'meta.json')
    if not os.path.exists(p):
        return None
    try:
        return json.load(open(p))
    except ValueError:
        return None


def main():
    out = sys.argv[1]
    files = sys.argv[2:]
    os.makedirs(out, exist_ok=True)
    geo_node = hou.node('/obj').createNode('geo', 'protos')
    merge = geo_node.createNode('merge', 'all')
    info = []
    for k, f in enumerate(files):
        nm, d = measure(f, k, geo_node)
        d['name'] = os.path.splitext(os.path.basename(f))[0]
        d['proxyPrims'] = len(nm.geometry().prims())
        merge.setInput(k, nm)
        info.append(d)
        print(k, d['name'], 'abc', round(d['a'], 3), round(d['b'], 3), round(d['c'], 3), 'proxy', d['proxyPrims'])
    merge.geometry().saveToFile(os.path.join(out, 'proxy.bgeo.sc'))
    json.dump(dict(protos=info), open(os.path.join(out, 'protos.json'), 'w'), indent=1)


main()
