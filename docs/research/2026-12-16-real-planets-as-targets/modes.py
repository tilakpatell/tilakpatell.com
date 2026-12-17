import numpy as np
exec(open('tools/globe.py').read().split('res=[]')[0])
A=earth_grid(6); he=earth_sampler(A)
hm=pds_sampler(D+'megt90n000eb.img',True); hl=pds_sampler(D+'ldem_16.img',False,0.5)
v=randdir(1000000); la,lo=ll(v)
for name,h,m in (('earth 60S-60N',he,np.abs(la)<60),('mars',hm,la>-100),('moon',hl,la>-100),('mars N of 0',hm,la>0),('mars S of 0',hm,la<0),('moon nearside',hl,np.abs(lo)<90),('moon farside',hl,np.abs(lo)>=90)):
    z=h(la[m],lo[m]); c,e=np.histogram(z,bins=np.arange(-11000,12001,250)); c=c/c.sum()
    idx=[i for i in range(1,len(c)-1) if c[i]>=c[i-1] and c[i]>=c[i+1] and c[i]>0.02]
    print(name,'modes(m,share/250m):',[(int(e[i]+125),round(float(c[i])*100,1)) for i in idx],'std',round(float(z.std())),'iqr',np.percentile(z,[25,75]).round())
