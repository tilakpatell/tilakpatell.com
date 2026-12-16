// The fixed inputs exactmath.js is pinned on, and how its results are hashed. Pure, and made with exact
// arithmetic alone, so a page and Node read the same inputs (scripts/astra-exactmath-engines.mjs).
//   inputs(name, n) → n argument lists for the function, from every range it is asked on
//   printOf(module, name, n = 20000) → its results' FNV-1a hash (the doubles' bytes, little-endian), 8 hex digits
//   PRINTS → name → the pinned hash

export function inputs(name,n){
 let s=0x9e3779b9^name.length*7919
 const r=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
 // 2^k for a whole k, exactly
 const p2=k=>{let v=1;if(k>=0)for(let i=0;i<k;i++)v*=2;else for(let i=0;i<-k;i++)v/=2;return v}
 const out=[]
 for(let i=0;i<n;i++){
  const band=i%4,u=r()-.5
  let x
  if(name==='asin')x=2*u
  else if(name==='log'||name==='log2'||name==='log10')x=(r()+.5)*p2(Math.floor(r()*200)-100)
  else if(name==='exp')x=band===0?u*1500:u*(band*8)
  else x=band===0?u*16:band===1?u*4000:band===2?u*p2(Math.floor(r()*60)):u*p2(Math.floor(r()*1000))
  out.push(name==='atan2'||name==='hypot'?[x,(r()-.5)*p2(Math.floor(r()*80)-40)]:[x])
 }
 return out
}

export function printOf(mod,name,n=20000){
 const f=new Float64Array(1),b=new Uint8Array(f.buffer)
 let h=0x811c9dc5
 for(const args of inputs(name,n)){f[0]=mod[name](...args);for(let i=0;i<8;i++)h=Math.imul(h^b[i],0x01000193)}
 return (h>>>0).toString(16).padStart(8,'0')
}

// (recorded 16 Dec 2026 in Node 22; Chromium 158 gives the same, scripts/astra-exactmath-engines.mjs)
export const PRINTS={sin:'b1463ce0',cos:'283a1ae1',tan:'27fd7bd9',atan:'b388c1ec',atan2:'18f5231a',asin:'7ba0b838',exp:'46323ca5',log:'4abf55ba',log2:'2e0b0cc7',log10:'1b426dd4',hypot:'ed83b7eb'}
