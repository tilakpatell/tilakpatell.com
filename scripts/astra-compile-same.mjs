// Whether two shots of scripts/astra-compile-times.mjs are one picture: the mean and the greatest difference
// of their bytes, and the share of bytes more than 8 levels apart. The flight's clock runs between two loads,
// so clouds and the HUD move: zero is not expected, a different ground would be tens of levels.
//
//   node scripts/astra-compile-same.mjs <a.png> <b.png> [--box x,y,w,h]   (a box clear of the HUD)

import sharp from 'sharp';
const argv=process.argv.slice(2),at=argv.indexOf('--box');
const box=at<0?null:argv.splice(at,2)[1].split(',').map(Number);
const [a,b]=argv;
const read=f=>(box?sharp(f).extract({left:box[0],top:box[1],width:box[2],height:box[3]}):sharp(f)).raw().toBuffer({resolveWithObject:true});
const A=await read(a),B=await read(b);
let sum=0,max=0,over=0;const n=A.data.length;
for(let i=0;i<n;i++){const d=Math.abs(A.data[i]-B.data[i]);sum+=d;if(d>max)max=d;if(d>8)over++}
console.log(a.split('/').pop(),'vs',b.split('/').pop(),{size:[A.info.width,A.info.height],meanAbs:+(sum/n).toFixed(3),max,shareOver8:+(over/n*100).toFixed(2)+'%'});
