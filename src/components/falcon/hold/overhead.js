// Overhead: beams, clipped-on utilities and fluorescent lamp housings.
import {H} from './kit.js'

export function buildOverhead(k,m,{conduit}){
  const {box,soft,cyl,wire,halo}=k
  const {shell,skin,black,rubber,steel,graphite,bronze,rust,blue,cool,white}=m
  box(black,0,2.849,0,7.758,.134,7.758)
  for(let j=-3;j<=3;j++){
    const z=j*1.121
    for(let k=-2;k<=2;k++){
      const x=k*1.505
      box(skin,x,2.762,z,1.478,.093,1.083)
      box(shell,x,2.692,z,1.266,.065,.826)
      for(let sign of [-1,1])box(steel,x+.563*sign,2.651,z,.013,.019,.695)
      if(k===0&&j%2===0){
        soft(graphite,x,2.592,z,1.532,.151,.397,.028)
        for(let i of [-1,1])box(i===1?cool:white,x,2.506,z+i*.071,1.309,.042,.081)
        halo(cool,x,2.423,z,2.24,.683,.372)
        for(let i=-6;i<=6;i++)box(steel,x+i*.104,2.477,z,.011,.035,.335)
      }
      if((k+j)%3===1)for(let i=0;i<9;i++)box(black,x-.281+i*.071,2.652,z,.037,.021,.369)
    }
    if(j%2===0)continue
    for(let k of [-1,1])box(shell,k*3.121,2.251,z,1.298,.182,.234,0,0,-.469*k)
    box(graphite,0,2.593,z,5.368,.218,.241)
    box(steel,0,2.473,z,5.473,.035,.266)
    for(let i of [-1,1]){
      conduit(0,2.593,z+i*.172,5.452,.038,i===1?blue:bronze)
      for(let x of [-2.438,-1.58,-.385,.52,1.37,2.38])box(steel,x,2.593,z+i*.176,.029,.093,.095)
    }
    wire(rubber,.051,[[-3.335,1.96,z+.227],[-2.597,2.311,z+.234],[-2.204,2.394,z+.228],[1.979,2.384,z+.213],[2.636,2.322,z+.216],[3.284,1.934,z+.249]],169)
  }
  for(let s of [-1,1]){
    for(let j=0;j<5;j++)cyl([steel,black,bronze,rust,graphite][j],s*(2.539-.143*j),2.484,0,.068,7.614,H)
    for(let j=-3;j<=3;j++)box(steel,2.258*s,2.408,j*1.12,.808,.025,.079)
  }
}
