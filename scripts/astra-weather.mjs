// Run node scripts/astra-weather.mjs to rebuild the lossless 4K orbital weather field.
import sharp from "sharp";
import { writeFile } from 'node:fs/promises';
// A periodic weather map shares one sampler with a small volume of smooth
// turbulent noise (red) and cellular erosion (green). Each 64x64 slice has
// a wrapping border for hardware bilinear filtering across tile boundaries.
function airVolume(dst,byte,rand) {
  const grid = new Float32Array(32*32*32*3);
  for(let i=0;i<grid.length;i++) grid[i]=rand()/255;
  function value(x,y,z,period) {
    const m=period-1, a=Math.floor(x), b=Math.floor(y), c=Math.floor(z);
    x-=a; y-=b; z-=c;
    x=x*x*(3-2*x); y=y*y*(3-2*y); z=z*z*(3-2*z);
    const l=a&m, r=(a+1)&m, u=(b&m)*32, v=((b+1)&m)*32;
    const p=(c&m)*1024, q=((c+1)&m)*1024;
    return (1-z)*((1-y)*((1-x)*grid[p+u+l]+x*grid[p+u+r])+
                      y*((1-x)*grid[p+v+l]+x*grid[p+v+r]))+
           z*((1-y)*((1-x)*grid[q+u+l]+x*grid[q+u+r])+
                  y*((1-x)*grid[q+v+l]+x*grid[q+v+r]))-.5;
  }
  function cell(x,y,z,period) {
    let min=1;
    const m=period-1, a=Math.floor(x), b=Math.floor(y), c=Math.floor(z);
    for(let k=c-1;k<=c+1;k++) for(let j=b-1;j<=b+1;j++) {
      const base=((k&m)*32+(j&m))*32;
      for(let i=a-1;i<=a+1;i++) {
        const index=(base+(i&m))*3;
        const dx=x-i-grid[index], dy=y-j-grid[index+1], dz=z-k-grid[index+2];
        min=Math.min(min,dx*dx+dy*dy+dz*dz);
      }
    }
    return .538-Math.sqrt(min);
  }
  for(let k=0;k<64;++k) {
    const base=66*((k%15)+Math.floor(k/15)*1024);
    for(let j=0;j<=64;++j) for(let i=0;i<=64;++i) {
      const x=(i&63)/16, y=(j&63)/16, z=k/16;
      const a=value(x,y,z,4)+.66*value(2*x,2*y,2*z,8)+
        .41*value(4*x,4*y,4*z,16)+.24*value(8*x,8*y,8*z,32);
      const b=cell(x*2,y*2,z*2,8)+.59*cell(x*4,y*4,z*4,16)+
        .31*cell(x*8,y*8,z*8,32);
      const index=4*(base+j*1024+i);
      dst[index]=byte(.5+a*.88); dst[index+1]=byte(.5+b*.85);
    }
  }
}

function atlas(w) {
  const h = w/2, data = new Uint8Array(4 * w * h);
  let seed = 30789;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 24);
  const rnd = new Uint8Array(1024*512);
  for(let i=0;i<rnd.length;i++)rnd[i]=rand();
  function noise(x, y) {
    const a = Math.floor(x), b = Math.floor(y);
    x -= a; y -= b;
    x *= x * (3 - 2*x); y *= y * (3 - 2*y);
    const l = a & 1023, r = (a+1) & 1023;
    const u = (b & 511) * 1024, v = ((b+1) & 511) * 1024;
    return (((1-x) * rnd[u+l] + x * rnd[u+r]) * (1-y) +
      ((1-x) * rnd[v+l] + x * rnd[v+r]) * y) / 255 - .5;
  }
  const fronts = [
    [61,-17,10,-1], [-38,31,16,1], [2,55,14,1], [-8,-43,19,-1],
    [137,22,9,1], [-118,16,10,1], [-162,47,17,1], [155,-38,18,-1],
    [-105,-46,19,-1], [86,-46,13,-1], [-75,59,16,1]
  ].map(([x,y,r,d])=>[x,y,r,d,Math.cos(y*Math.PI/180)]);
  const byte = f => Math.max(0, Math.min(255, f*255));
  for (let j=0; j<h; ++j) {
    const lat = (j+.5) * 180 / h - 90;
    const zone = Math.abs(lat);
    const row = fronts.filter(f => Math.abs(f[1]-lat) < f[2]*1.6);
    const bands = .041*Math.cos(lat*.145) + .029*Math.cos(lat*.237)
      - .13*Math.exp(-.01*(zone-25)**2) - .11*Math.exp(-.006*(zone-80)**2);
    function sample(lon) {
      let phi = lat, core = 0;
      const jitter = noise(lon/5.625,lat/5.625);
      // Rotate air masses around the local pressure minima. The ring of
      // highest density surrounds a small, clear cyclone eye.
      for (let l=0; l<row.length; ++l) {
        const f=row[l], y=phi-f[1], x=((lon-f[0]+540)%360-180)*f[4];
        const r2 = (x*x+y*y)/(f[2]*f[2]);
        if (r2>2.56) continue;
        const tropical = Math.abs(f[1])<35;
        const theta = f[3]*((tropical?5.2:3.45)+2.5*jitter)*Math.exp(-2.4*r2);
        const c = Math.cos(theta), s = Math.sin(theta);
        lon += ((c-1)*x - s*y) / f[4]; phi += s*x + (c-1)*y;
        core += (tropical?.245:.09)*Math.exp(-9*r2) - (tropical?.78:.4)*Math.exp(-260*r2);
      }
      const x = lon/22.5, y = phi/13.5;
      const b = x + 1.3*noise(2*x,y+22) + .19*noise(8*x,4*y);
      const a = y + .87*noise(x+130,1.7*y) + .12*noise(8*x+64,6*y);
      const front = noise(b,a);
      const v = noise(b*2,a*2+14)*.26 + noise(4*b,4*a)*.18 +
        noise(8*b,8*a)*.14 + noise(16*b,16*a)*.11 + noise(28*b,26*a)*.095;
      const trade = Math.exp(-.008*lat*lat) * (.105+.27*noise(4*x,3*y+7));
      const streak = noise(b*2,17*a)+.6*noise(b*6,34*a);
      const r = .48 + bands + core + .39*front + v + .077*streak - trade;
      const g = .5 + noise(b*.5,a*.71)*.65 + .21*front + core + .45*v+.23*streak;
      return [r, g];
    }
    // Evaluate the same storm field on both sides of the date line.
    // Smoothstep over 22.5 degrees keeps the value and derivative periodic.
    // Blend before quantisation. No extra random values enter the volume.
    const margin = 360 / 32;
    for (let i=0; i<w; ++i) {
      const k = 4*(j*w+i);
      const lon = (i+.5)*360/w - 180;
      const edge = 180 - Math.abs(lon);
      let [r,g] = sample(lon);
      if (edge < margin) {
        const [otherR,otherG] = sample(lon < 0 ? lon+360 : lon-360);
        const t = .5 * (1 - edge/margin);
        const weight = t*t*(3-2*t);
        r += weight*(otherR-r);
        g += weight*(otherG-g);
      }
      data[k+2] = byte(r);
      data[k+3] = byte(g);
    }
  }

  // R/G are weather. A separate pair of tiles in blue holds the two
  // channels of volume noise with a repeat texel round every slice.
  const vol=new Uint8Array(1024*512*4)
  airVolume(vol,byte,rand)
  const rgb=Buffer.alloc(w*h*3)
  for(let p=0;p<w*h;p++){
    rgb[p*3]=data[p*4+2]
    rgb[p*3+1]=data[p*4+3]
  }
  for(let y=0;y<330;y++)for(let x=0;x<990;x++){
    const k=(y*w+x)*3+2
    rgb[k]=vol[(y*1024+x)*4]
    rgb[k+3*1024]=vol[(y*1024+x)*4+1]
  }
  return sharp(rgb,{raw:{width:w,height:h,channels:3}}).flip().webp({lossless:true,effort:4})
}
for(const w of [2048,4096]){
  const name = w===2048 ? 'weather-sm.webp' : 'weather.webp';
  const webp = await atlas(w).toBuffer();
  if (webp.length >= 25*1024*1024) throw Error(name+' exceeds 25 MiB');
  await writeFile(new URL('../public/astra/'+name, import.meta.url), webp);
  console.log(name, w, w/2, webp.length);
}
