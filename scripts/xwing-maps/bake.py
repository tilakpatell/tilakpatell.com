# The X-wing's hull maps, baked onto a cut of it (scripts/xwing-maps.mjs packs them; docs/assets/hero-ships.md).
#
# Normal: from the original (charles.woods's High Poly X-Wing Fighter, 1,003,732 faces, CC BY 4.0), rays from the
# cut's hull to the original's surface. Occlusion: on the cut's own geometry, the original hidden. Both on the cut's
# own colour UV, an image a material (the fuselage and the wings each have their own colour map over the whole UV
# square).
#
# The cut's colour UV gives one texel to more than one face: a plate's outer and inner faces share theirs, and the
# mirrored wings theirs. Each face is scored by how many of 64 rays from it leave the ship; the faces bake least
# exposed first, so a shared texel ends with its most exposed face, the one that is seen. The enclosed faces (no
# ray leaves) are out of the occlusion's rays once they are baked: a face's coplanar twin would black it out.
# Faces wound against their own normals (13% of the fuselage's) are rewound first: the bake follows the winding,
# three the normals.
#
# With Blender as a Python module (pip install bpy; 5.3), the cut and the original decoded to plain glTF first
# (no meshopt, no quantization):
#   python bake.py -- <cut.glb> <original.glb> <out prefix> <normal size> <samples> 'fuselage|wings' [occlusion size]
#   python bake.py -- xwing.glb    src.glb hi 4096 64 'fuselage|wings' 2048
#   python bake.py -- xwing.lo.glb src.glb lo 1024 64 'fuselage|wings' 1024
# It writes <out prefix>-xwing_<material>-{normal,ao}.png; with --expo, only <out prefix>-xwing_<material>-emit.png,
# each face's share of the rays that leave the ship (the occlusion's floor).
import bpy,sys,re,time
a=[x for x in sys.argv[sys.argv.index('--')+1:] if not x.startswith('--')]
low_f,high_f,out,res,samples,mats=a[0],a[1],a[2],int(a[3]),int(a[4]),a[5]
res_ao=int(a[6]) if len(a)>6 else res
HULL=re.compile(r'^xwing_(%s)(\.\d+)?$'%mats)
bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(f):
  before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f); objs=[o for o in set(bpy.data.objects)-before if o.type=='MESH']
  # (each part's place into its vertices: the rays below are cast in the world)
  bpy.ops.object.select_all(action='DESELECT')
  for o in objs: o.select_set(True)
  bpy.context.view_layer.objects.active=objs[0]
  for o in objs:
    if o.parent: o.matrix_parent_inverse.identity()
  bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
  bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
  return objs
high=imp(high_f); low=imp(low_f)
bpy.ops.object.select_all(action='DESELECT')
for o in low: o.select_set(True)
bpy.context.view_layer.objects.active=low[0]
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.separate(type='MATERIAL');bpy.ops.object.mode_set(mode='OBJECT')
low=[o for o in bpy.context.scene.objects if o.type=='MESH' and o not in high]
hull=[o for o in low if o.data.materials and HULL.match(o.data.materials[0].name) and len(o.data.uv_layers)]

import numpy as np, bmesh
def unflip(o):
  # wind each face the way its own normals face (the bake follows the winding; three, the normals)
  me=o.data
  fn=np.zeros(len(me.polygons)*3);me.polygons.foreach_get('normal',fn);fn=fn.reshape(-1,3)
  cn=np.array([tuple(c.vector) for c in me.corner_normals])
  ls=np.zeros(len(me.polygons),int);me.polygons.foreach_get('loop_start',ls)
  lt=np.zeros(len(me.polygons),int);me.polygons.foreach_get('loop_total',lt)
  lv=np.zeros(len(me.loops),int);me.loops.foreach_get('vertex_index',lv)
  avg=np.add.reduceat(cn,ls)
  bad=(fn*avg).sum(1)<0
  keep={(p,lv[l]):cn[l] for p in np.nonzero(bad)[0] for l in range(ls[p],ls[p]+lt[p])}
  bm=bmesh.new();bm.from_mesh(me);bm.faces.ensure_lookup_table()
  bmesh.ops.reverse_faces(bm,faces=[bm.faces[i] for i in np.nonzero(bad)[0]],flip_multires=False)
  bm.to_mesh(me);bm.free()
  me.polygons.foreach_get('loop_start',ls);me.loops.foreach_get('vertex_index',lv)
  new=cn.copy()
  for p in np.nonzero(bad)[0]:
    for l in range(ls[p],ls[p]+lt[p]): new[l]=keep[(p,lv[l])]
  # (unflipped faces kept their loops in place)
  me.normals_split_custom_set([tuple(v) for v in new])
  print('UNFLIP',o.name,int(bad.sum()))
for o in hull: unflip(o)

from mathutils.bvhtree import BVHTree
from mathutils import Vector
import random
def joined(every):
  vs=[];ps=[];own=[]
  for o in every:
    mw=o.matrix_world; base=len(vs); vs+=[mw@v.co for v in o.data.vertices]
    for p in o.data.polygons: ps.append([base+i for i in p.vertices]); own.append((o.name,p.index))
  return BVHTree.FromPolygons(vs,ps,all_triangles=False),own
def cull(objs, every):
  # each face's exposure: how many of 64 rays from it, about its own normal, leave the ship. A texel shared by
  # faces (the cut's colour UV maps a plate's outer and inner faces to the same place) goes to the most exposed:
  # the faces are baked in bins, least exposed first. The enclosed (none leave) are out of the rays for the rest.
  tree,own=joined(every)
  rnd=random.Random(2); dirs=[]
  while len(dirs)<64:
    v=Vector((rnd.gauss(0,1),rnd.gauss(0,1),rnd.gauss(0,1))).normalized(); dirs.append(v)
  bins=[(0,0),(1,6),(7,20),(21,64)]
  out=[[] for _ in bins]
  for o in objs:
    me=o.data; cn=[c.vector.copy() for c in me.corner_normals]; score={}
    for p in me.polygons:
      n=sum((cn[l] for l in p.loop_indices),Vector()).normalized(); c=p.center+n*0.002; k=0
      for d in dirs:
        if d.dot(n)<=0: d=-d
        if tree.ray_cast(c,d,60)[0] is None: k+=1
      score[p.index]=k
    print('EXPOSURE',o.name,[sum(1 for v in score.values() if lo<=v<=hi) for lo,hi in bins])
    at=me.attributes.new('exposure','INT','FACE'); at.data.foreach_set('value',[score[i] for i in range(len(me.polygons))])
    fl=me.attributes.new('expo','FLOAT_COLOR','FACE'); fl.data.foreach_set('color',[c for i in range(len(me.polygons)) for c in (score[i]/64,)*3+(1,)])
    for bi,(lo,hi) in enumerate(bins[:-1]):
      ex=[d.value for d in o.data.attributes['exposure'].data]
      sel=[i for i,v in enumerate(ex) if lo<=v<=hi]
      if not sel or len(sel)==len(ex): continue
      bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
      bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
      o.data.polygons.foreach_set('select',[lo<=v<=hi for v in ex])
      bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
      out[bi]+=[x for x in bpy.context.selected_objects if x!=o]
  return out[0],out[1]+out[2]
_under,_low=cull(hull,[o for o in low]); hull[:0]=_under+_low
low+=[o for o in _under+_low if o not in low]
first_seen=hull[len(_under)]
print('HULL',[(o.data.materials[0].name,len(o.data.polygons)) for o in hull])
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.render.bake.margin=8; sc.render.bake.margin_type='EXTEND'
sc.render.bake.use_clear=True
def target(name,r=None):
  # one image per material: the fuselage and the wings each have their own colour map over the whole UV square
  r=r or res; imgs={}
  for o in hull:
    o.data.uv_layers.active=o.data.uv_layers[0]
    for m in o.data.materials:
      key=re.sub(r'\.\d+$','',m.name)
      if key not in imgs:
        imgs[key]=bpy.data.images.new(name+'-'+key,r,r,alpha=False); imgs[key].colorspace_settings.name='Non-Color'
      m.use_nodes=True
      for n in [n for n in m.node_tree.nodes if n.type=='TEX_IMAGE']: m.node_tree.nodes.remove(n)
      n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=imgs[key]; m.node_tree.nodes.active=n
  return imgs
def bakeall(kind,img,**kw):
  # one object at a time, least exposed first, each image kept between (cleared only by the first)
  for i,o in enumerate(hull):
    sc.render.bake.use_clear=(i==0)
    if kind=='AO' and o is first_seen:
      for u in _under: u.hide_render=True
    bpy.ops.object.select_all(action='DESELECT')
    if kw.get('use_selected_to_active'):
      for h in src: h.select_set(True)
    o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.object.bake(type=kind,**kw)
  for key,im in img.items():
    im.filepath_raw=out+'-'+key+'-'+kind.lower()+'.png'; im.file_format='PNG'; im.save()
if '--expo' in sys.argv:
  # each face's share of the rays that leave the ship (cull's, from 2 mm off it, past a coplanar twin): no
  # occlusion within 0.8 is darker than that, so it is the occlusion's floor (xwing-maps.mjs takes the brighter)
  for o in hull: o.hide_render=False
  imgs=target('e',res_ao)
  for m in {m for o in hull for m in o.data.materials}:
    nt=m.node_tree; img=nt.nodes.active
    for n in [n for n in nt.nodes if n!=img]: nt.nodes.remove(n)
    at=nt.nodes.new('ShaderNodeAttribute'); at.attribute_name='expo'; at.attribute_type='GEOMETRY'
    em=nt.nodes.new('ShaderNodeEmission'); outn=nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(at.outputs['Color'],em.inputs['Color']); nt.links.new(em.outputs['Emission'],outn.inputs['Surface']); nt.nodes.active=img
  sc.cycles.samples=1
  bakeall('EMIT',imgs)
  sys.exit(0)
glassy=[o for o in high if o.data.materials and re.search('Glass|Glow',o.data.materials[0].name)]
src=[o for o in high if o not in glassy]
# normal: rays from the cut's hull to the original
for o in low:
  if o not in hull: o.hide_render=True
for o in glassy: o.hide_render=True
t=time.time(); bakeall('NORMAL',target('n'),use_selected_to_active=True,cage_extrusion=0.006,max_ray_distance=0.02,normal_space='TANGENT'); print('NORMAL',round(time.time()-t))
# occlusion: on the cut itself, the original hidden
for o in high: o.hide_render=True
for o in low: o.hide_render=False
w=bpy.data.worlds.new('w'); sc.world=w; w.light_settings.distance=0.8; sc.cycles.samples=samples
t=time.time(); bakeall('AO',target('a',res_ao)); print('AO',round(time.time()-t))
