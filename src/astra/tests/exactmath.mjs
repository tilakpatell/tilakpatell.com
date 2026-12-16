// The ground's own maths (exactmath.js): the same bits in every engine (docs/decisions/2026-12-16-one-world-per-seed.md,
// rule 4). Four things are held here, in Node:
//   - each function stays within 1 ulp of the engine's Math, over every range the ground reaches and beyond;
//   - ±0, ±∞ and NaN come out as Math's;
//   - the module takes nothing from Math that differs between engines;
//   - each function's results on a fixed set of inputs hash to a pinned value: the contract every engine meets.
//     scripts/astra-exactmath-engines.mjs checks the same hashes in Chromium.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const X=await import('../exactmath.js')
const {inputs,printOf,PRINTS}=await import('./exactmath-prints.mjs')

const f64=new Float64Array(1),i64=new BigInt64Array(f64.buffer)
const ulps=(a,b)=>{if(Object.is(a,b)||(a!==a&&b!==b))return 0;f64[0]=a;const p=i64[0];f64[0]=b;const d=p-i64[0];return Number(d<0n?-d:d)}

test('Each function is within 1 ulp of Math, from the smallest to the largest argument',()=>{
 for(const name of Object.keys(PRINTS)){
  let worst=0,at=null
  for(const args of inputs(name,20000)){const u=ulps(X[name](...args),Math[name](...args));if(u>worst){worst=u;at=args}}
  assert.ok(worst<=1,`${name} is ${worst} ulps from Math at ${at}`)
 }
})

test('±0, ±∞ and NaN come out as Math\'s',()=>{
 const special=[0,-0,Infinity,-Infinity,NaN,1,-1,5e-324,-5e-324,2.2250738585072014e-308]
 for(const name of Object.keys(PRINTS)){
  if(name==='atan2'||name==='hypot'){for(const a of special)for(const b of special){const x=X[name](a,b),m=Math[name](a,b);assert.ok(ulps(x,m)<=1&&Object.is(x===0?x:0,m===0?m:0),`${name}(${a}, ${b}): ${x} against ${m}`)}}
  else for(const a of special){const x=X[name](a),m=Math[name](a);assert.ok(ulps(x,m)<=1&&Object.is(x===0?x:0,m===0?m:0),`${name}(${a}): ${x} against ${m}`)}
 }
})

test('Takes from Math only what is exact in every engine',()=>{
 const src=readFileSync(new URL('../exactmath.js',import.meta.url),'utf8').split('\n').map(l=>l.replace(/\/\/.*$/,'')).join('\n')
 const used=[...new Set([...src.matchAll(/Math\.(\w+)/g)].map(m=>m[1]))].sort()
 assert.deepEqual(used.filter(n=>!['abs','max','min','sqrt','trunc','floor','round'].includes(n)),[])
 assert.ok(!/\*\*/.test(src),'no ** (its fractional powers differ between engines)')
})

test('Each function\'s results on the fixed inputs are the pinned ones',()=>{
 for(const [name,print] of Object.entries(PRINTS))assert.equal(printOf(X,name),print,`${name}'s results moved: a change to exactmath.js moves every world (TERRAIN_VERSION)`)
})
