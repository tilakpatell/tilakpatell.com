// Planting loops visit their cells nearest first with the 'plants' elevation,
// so a stand cut short by its pool's size ends at a circle, never a straight line.
import test from 'node:test'
import assert from 'node:assert/strict'
import {nearFirst,eachCell} from '../cells.js'
import {setElevations} from '../elevate.js'

test('nearFirst visits the whole square once, nearest first',()=>{
 const R=7,o=nearFirst(R),seen=new Set()
 let last=-1
 for(let i=0;i<o.length;i+=2){
  const d=o[i]*o[i]+o[i+1]*o[i+1]
  assert.ok(d>=last);last=d
  seen.add(o[i]+','+o[i+1])
 }
 assert.equal(seen.size,(2*R+1)**2)
 assert.equal(nearFirst(R),o)
})

// Plant a full square into a pool too small for it, and find the longest
// straight run, in metres, of the stand's edge along a row or a column.
function longestEdge(plants,R=40,step=.5){
 setElevations(plants?['plants']:[])
 const pool=Math.round(.6*(2*R+1)**2),kept=new Set()
 eachCell(0,0,R,(a,b)=>{if(kept.size<pool)kept.add(a+','+b)})
 setElevations([])
 const edge=([a,b])=>kept.has(a+','+b)&&!(kept.has(a+1+','+b)&&kept.has(a-1+','+b)&&kept.has(a+','+(b+1))&&kept.has(a+','+(b-1)))
 let best=0
 for(const axis of [0,1])for(let line=-R;line<=R;line++){
  let run=0
  for(let k=-R;k<=R;k++){
   const cell=axis?[line,k]:[k,line]
   // An edge cell whose outward neighbour across the line is empty.
   const out=axis?[line+1,k]:[k,line+1],back=axis?[line-1,k]:[k,line-1]
   const open=!kept.has(out.join(','))||!kept.has(back.join(','))
   run=edge(cell)&&open&&Math.abs(line)<R?run+1:0
   best=Math.max(best,run)
  }
 }
 return best*step
}

test('A stand cut short by its pool ends at a circle: no straight edge past a few metres',()=>{
 // A circle of radius r drawn in cells of side c has a flat of about
 // 2 sqrt(r c) where it crosses an axis: 6 m for this stand's 17.7 m and 0.5 m.
 const r=Math.sqrt(.6*81*81/Math.PI)*.5,flat=2*Math.sqrt(r*.5)
 assert.ok(longestEdge(true)<=flat,'nearest first: '+longestEdge(true)+' m against '+flat.toFixed(1))
 assert.ok(longestEdge(false)>=20,'column by column (the baseline) runs straight for '+longestEdge(false)+' m')
})
