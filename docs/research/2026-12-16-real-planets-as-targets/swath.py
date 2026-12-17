import numpy as np, math, json
exec(open('tools/globe.py').read().split('res=[]')[0])
A=earth_grid(6); h=earth_sampler(A)
R=6371.0
def profile(lat0,lon0,lat1,lon1,half_km=50,n=600):
    # great circle points, swath of +-half_km perpendicular, mean and max
    p0=np.array([math.cos(math.radians(lat0))*math.cos(math.radians(lon0)),math.cos(math.radians(lat0))*math.sin(math.radians(lon0)),math.sin(math.radians(lat0))])
    p1=np.array([math.cos(math.radians(lat1))*math.cos(math.radians(lon1)),math.cos(math.radians(lat1))*math.sin(math.radians(lon1)),math.sin(math.radians(lat1))])
    ang=math.acos(np.clip(p0@p1,-1,1)); ax=np.cross(p0,p1); ax/=np.linalg.norm(ax)
    ts=np.linspace(0,ang,n); means=[];maxs=[]
    for t in ts:
        p=p0*math.cos(t)+np.cross(ax,p0)*math.sin(t)
        offs=np.linspace(-half_km,half_km,41)/R
        q=p[None,:]*np.cos(offs)[:,None]+ax[None,:]*np.sin(offs)[:,None]
        la=np.degrees(np.arcsin(q[:,2])); lo=np.degrees(np.arctan2(q[:,1],q[:,0]))
        z=h(la,lo); means.append(z.mean()); maxs.append(z.max())
    d=ts*R; return d,np.array(means),np.array(maxs)
def width(d,m,thr):
    above=m>thr
    if not above.any(): return 0
    i=np.where(above)[0]; return float(d[i[-1]]-d[i[0]])
P={
 'Himalaya+Tibet (85E, 22N->40N)':(22,85,40,85),
 'Central Andes + Altiplano (20S, 75W->60W)':(-20,-75,-20,-60),
 'Alps (Po plain -> Bavaria, 10E 44.5N->48.5N)':(44.5,10,48.5,10),
 'Appalachians (37N, 84W->78W)':(37.5,-85,36,-76),
 'Zagros (Persian Gulf -> plateau, 50E 29N->34N)':(28.5,50.5,34,47.5),
 'Southern Alps NZ (43.5S, 170E->172E)':(-42.6,169.5,-44.2,172.5),
 'Rockies (Front Range, 40N, 109W->104W)':(40,-112,40,-102),
}
out={}
for k,(a,b,c,e) in P.items():
    d,m,mx=profile(a,b,c,e)
    out[k]={'swath_mean_max_m':round(float(m.max())),'peak_m':round(float(mx.max())),
      'width_mean>1km_km':round(width(d,m,1000)),'width_mean>2km_km':round(width(d,m,2000)),'width_mean>3km_km':round(width(d,m,3000)),'width_mean>4km_km':round(width(d,m,4000)),
      'profile_len_km':round(float(d[-1]))}
    print(k,out[k])
json.dump(out,open('swath.json','w'),indent=1)
