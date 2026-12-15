// The order a planting loop visits its square of cells. A plant's pool has a
// fixed size, and a loop that walks the square column by column drops the
// last columns when the pool fills: the stand then ends in a straight line.
// Visited nearest first, a full pool ends the stand at a circle round the
// eye instead, and the density and ecology rules draw its edge.
import {elevated} from './elevate.js'

const orders=new Map()
// Offsets (da, db) of a (2R+1)-square, nearest the centre first; ties keep a
// fixed order so a planting is the same every visit.
export function nearFirst(R){
 let order=orders.get(R)
 if(order)return order
 const list=[]
 for(let a=-R;a<=R;a++)for(let b=-R;b<=R;b++)list.push([a,b,a*a+b*b])
 list.sort((p,q)=>p[2]-q[2]||p[0]-q[0]||p[1]-q[1])
 order=new Int32Array(2*list.length)
 list.forEach(([a,b],i)=>{order[2*i]=a;order[2*i+1]=b})
 if(orders.size>64)orders.clear()
 orders.set(R,order)
 return order
}
// Visit every cell of the square round (x0, z0): nearest first with the
// 'plants' elevation, column by column (the baseline) without it.
export function eachCell(x0,z0,R,visit){
 if(elevated('plants')){
  const order=nearFirst(R)
  for(let i=0;i<order.length;i+=2)visit(x0+order[i],z0+order[i+1])
 }else for(let a=x0-R;a<=x0+R;a++)for(let b=z0-R;b<=z0+R;b++)visit(a,b)
}
