import numpy as np, math, os, json, urllib.request, concurrent.futures as cf
from PIL import Image
exec(open('tools/globe.py').read().split('res=[]')[0])
A=earth_grid(6); h6=earth_sampler(A)
Z=12
def tile_of(lat,lon,z=Z):
    n=2**z; x=int((lon+180)/360*n); s=math.sin(math.radians(lat))
    y=int((0.5-math.log((1+s)/(1-s))/(4*math.pi))*n); return x,y
def get(z,x,y):
    p=f'data/z12/{z}_{x}_{y}.png'
    if not os.path.exists(p):
        for i in range(4):
            try: urllib.request.urlretrieve(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',p); break
            except Exception: pass
    a=np.asarray(Image.open(p).convert('RGB')).astype(np.float64)
    return a[...,0]*256+a[...,1]+a[...,2]/256-32768
def measure(lat,lon):
    x,y=tile_of(lat,lon); H=get(Z,x,y)
    px=40075016.686*math.cos(math.radians(lat))/2**(Z+8)
    r={'lat':lat,'lon':lon,'px':px,'relief':float(H.max()-H.min()),'mean':float(H.mean())}
    sf={}
    for k in (1,2,4,8,16,32,64,128):
        d=np.concatenate([(H[:,k:]-H[:,:-k]).ravel(),(H[k:,:]-H[:-k,:]).ravel()])
        sf[k*px]=float(np.sqrt((d**2).mean()))
    r['sf']=sf
    sl={}
    for k in (1,3,26):  # ~30 m, ~90 m, ~1 km
        dx=(H[:-k,k:]-H[:-k,:-k])/(k*px); dy=(H[k:,:-k]-H[:-k,:-k])/(k*px)
        s=np.degrees(np.arctan(np.hypot(dx,dy))).ravel(); sl[k]=s
    r['sl']=sl
    return r
rng=np.random.default_rng(4242)
def randland(n,box=None):
    pts=[]
    while len(pts)<n:
        v=randdir(20000); la,lo=ll(v)
        m=np.abs(la)<(60 if box is None else 90)
        if box: m&=(la>box[0])&(la<box[1])&(lo>box[2])&(lo<box[3])
        z=h6(la,lo); m&=z>5
        pts+=list(zip(la[m],lo[m]))
    return pts[:n]
SETS={
 'earth_land_60S_60N':(None,400),
 'dry_sahara_arabia':((15,32,-15,55),80),
 'dry_namib_kalahari':((-28,-17,11,22),40),
 'dry_australia_interior':((-30,-20,120,145),40),
 'mountain_himalaya_tibet':((27,36,75,95),60),
 'mountain_alps':((44,48,5.5,16),50),
 'mountain_andes_central':((-25,-12,-72,-64),50),
 'old_belt_appalachians':((34,42,-84,-75),50),
 'volcanic_iceland':((63.4,66.4,-24,-13.5),40),
 'volcanic_hawaii_big_island':((18.9,20.3,-156.1,-154.8),30),
 'volcanic_cascades':((42,49,-122.5,-120.8),40),
}
out={}
for name,(box,n) in SETS.items():
    pts=randland(n,box)
    with cf.ThreadPoolExecutor(16) as ex: rs=list(ex.map(lambda p:measure(*p),pts))
    lags=sorted(rs[0]['sf'].keys())
    # sf vs nominal lag (px differs with lat); report median px
    sfm={}
    for i,k in enumerate((1,2,4,8,16,32,64,128)):
        vals=[list(r['sf'].values())[i] for r in rs]; L=[list(r['sf'].keys())[i] for r in rs]
        sfm[f'{np.median(L):.0f} m']=round(float(np.sqrt(np.mean(np.square(vals)))),1)
    slo={}
    for k,lab in ((1,'~30 m'),(3,'~90 m'),(26,'~1 km')):
        s=np.concatenate([r['sl'][k] for r in rs])
        slo[lab]={'p10':round(float(np.percentile(s,10)),1),'p50':round(float(np.percentile(s,50)),1),'p90':round(float(np.percentile(s,90)),1),'p99':round(float(np.percentile(s,99)),1),'mean':round(float(s.mean()),1),'<5deg%':round(float((s<5).mean()*100),1),'>30deg%':round(float((s>30).mean()*100),1)}
    out[name]={'n':len(rs),'px_median_m':round(float(np.median([r['px'] for r in rs])),1),'rms_dh':sfm,'slope':slo,'tile_relief_p50':round(float(np.median([r['relief'] for r in rs])))}
    print(name,json.dumps(out[name]))
json.dump(out,open('fine.json','w'),indent=1)
