import numpy as np, glob, math, json
from PIL import Image
D='data/'
def earth_grid(z=6):
    n=2**z; A=np.zeros((n*256,n*256),np.float32)
    for x in range(n):
        for y in range(n):
            a=np.asarray(Image.open(f'{D}terrarium/{z}_{x}_{y}.png').convert('RGB')).astype(np.float32)
            A[y*256:(y+1)*256,x*256:(x+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
    return A
def earth_sampler(A):
    N=A.shape[0]
    def h(lat,lon):
        x=(lon+180)/360*N; s=np.sin(np.radians(np.clip(lat,-85.05,85.05)))
        y=(0.5-np.log((1+s)/(1-s))/(4*np.pi))*N
        return A[np.clip(y.astype(int),0,N-1),np.clip(x.astype(int),0,N-1)]
    return h
def pds_sampler(path,big,scale=1.0):
    a=np.fromfile(path,dtype='>i2' if big else '<i2').reshape(2880,5760).astype(np.float32)*scale
    def h(lat,lon):
        y=((90-lat)*16).astype(int).clip(0,2879); x=((lon%360)*16).astype(int).clip(0,5759)
        return a[y,x]
    return h
rng=np.random.default_rng(4242)
def randdir(n):
    v=rng.normal(size=(n,3)); v/=np.linalg.norm(v,axis=1)[:,None]; return v
def ll(v): return np.degrees(np.arcsin(np.clip(v[:,2],-1,1))), np.degrees(np.arctan2(v[:,1],v[:,0]))
def offset(v,dist_rad):
    t=randdir(len(v)); t-= (t*v).sum(1)[:,None]*v; t/=np.linalg.norm(t,axis=1)[:,None]
    return v*np.cos(dist_rad)+t*np.sin(dist_rad)
def stats(name,h,R,landonly=False,latmax=None,n=400000):
    v=randdir(n); lat,lon=ll(v)
    keep=np.ones(n,bool)
    if latmax: keep&=np.abs(lat)<latmax
    v,lat,lon=v[keep],lat[keep],lon[keep]
    z=h(lat,lon)
    out={'name':name}
    sel=z>0 if landonly else np.ones(len(z),bool)
    zz=z[sel]
    out['n']=int(sel.sum())
    out['share']=float(sel.mean())
    out['pct']={str(p):round(float(np.percentile(zz,p))) for p in (1,5,10,25,50,75,90,95,99,99.9)}
    out['mean']=round(float(zz.mean())); out['min']=round(float(z.min())); out['max']=round(float(z.max()))
    if landonly:
        out['above']={str(t):round(float((zz>t).mean())*100,1) for t in (200,500,1000,2000,3000,4000,5000)}
        oz=z[z<=0]; out['ocean_pct']={str(p):round(float(np.percentile(oz,p))) for p in (1,5,10,25,50,75,90,95,99)}; out['ocean_mean']=round(float(oz.mean()))
    # structure function and slope
    sf={}; sl={}
    for Lkm in (4,8,16,32,65,130,260,520,1040):
        v2=offset(v[sel][:200000],Lkm/R)
        la2,lo2=ll(v2); z2=h(la2,lo2); z1=zz[:200000]
        ok=(z2>0) if landonly else np.ones(len(z2),bool)
        d=np.abs(z2[ok]-z1[ok])
        sf[str(Lkm)]=round(float(np.sqrt((d**2).mean())))
        if Lkm in (4,8,16):
            s=np.degrees(np.arctan(d/(Lkm*1000)))
            sl[str(Lkm)]=[round(float(np.percentile(s,p)),2) for p in (50,90,99)]
    out['rms_dh_km']=sf; out['slope_1dir_p50_p90_p99']=sl
    return out
res=[]
A=earth_grid(6); he=earth_sampler(A)
res.append(stats('earth_land',he,6371,landonly=True,latmax=85))
res.append(stats('earth_all',he,6371,latmax=85))
hm=pds_sampler(D+'megt90n000eb.img',True); res.append(stats('mars',hm,3389.5))
hl=pds_sampler(D+'ldem_16.img',False,0.5); res.append(stats('moon',hl,1737.4))
json.dump(res,open('globe.json','w'),indent=1); print(json.dumps(res,indent=1))
