// What is stowed on the deck: crates, canisters, loose cells and a hose.
import {H,PI} from './kit.js'

export function buildCargo(k,m){
  const {rnd,at,box,soft,cyl,ring,wire}=k
  const {shell,skin,black,rubber,steel,aluminium,graphite,rust,putty,crates,enamel,red}=m
  function crate(x,y,z,angle,m=crates){
    at(x,y,z,angle,()=>{
      soft(m,0,.225,0,.654,.434,.513,.033)
      soft(black,0,.389,0,.669,.029,.519,.013)
      soft(m,0,.469,0,.677,.139,.532,.031)
      for(let i of [-1,1]){
        soft(m,i*.192,.528,0,.069,.042,.455,.013)
        for(let j of [-1,1]){
          soft(m,i*.239,.203,j*.259,.088,.396,.054,.019)
          box(steel,i*.216,.392,j*.283,.057,.109,.021)
          box(graphite,i*.216,.43,j*.288,.082,.028,.029)
          box(aluminium,i*.216,.388,j*.299,.031,.062,.014)
          box(rubber,i*.208,.011,j*.16,.139,.022,.081)
        }
        box(black,i*.328,.292,0,.019,.114,.194)
        box(steel,i*.343,.301,0,.011,.028,.186)
      }
      box(graphite,0,.231,.263,.178,.065,.017)
      for(let j=-5;j<=5;j++)box(enamel,j*.012,.232,.274,j%3?.002:.007,.041,.005)
    })
  }
  crate(-2.868,0,1.091,.214)
  crate(-2.836,.554,1.09,.124,skin)
  crate(-2.651,0,1.787,-.095)
  crate(-2.055,0,1.508,.436,skin)
  crate(2.965,0,.012,-1.335,putty)
  crate(2.79,0,1.421,-1.644,putty)
  crate(2.86,.554,1.349,-1.519,shell)
  crate(2.859,0,2.214,-1.226)
  crate(2.154,0,1.874,-1.936)
  crate(2.388,0,.782,-.917,skin)
  function canister(x,z,m){
    at(x,0,z,0,()=>{
      cyl(m,0,.307,0,.199,.585)
      cyl(m,0,.658,0,.139,.124,0,0,.204)
      cyl(graphite,0,.733,0,.152,.054)
      cyl(aluminium,0,.772,0,.115,.023)
      for(let i of [.023,.168,.561])cyl(steel,0,i,0,.214,.041)
      cyl(black,0,.403,.201,.06,.028,H)
      ring(steel,0,.403,.218,.047,.006)
      box(steel,0,.782,0,.36,.032,.041)
    })
  }
  canister(-2.254,.914,putty)
  canister(-2.517,2.297,skin)
  canister(2.293,.155,graphite)
  for(let i=0;i<9;i++){
    const s=i%2?1:-1
    at(s*(1.305+rnd()*.56),.067,.533+rnd()*1.64,PI*rnd(),()=>{
      cyl(rust,0,0,0,.053,.241,H)
      for(let k of [-1,1]){
        cyl(graphite,0,0,k*.108,.067,.042,H)
        cyl(aluminium,0,0,k*.084,.061,.012,H)
        cyl(k===1?red:graphite,0,0,k*.139,.031,.042,H)
      }
    })
  }
  wire(rubber,.02,[[2.53,.32,1.29],[2.136,.032,1.139],[1.91,.024,1.53],[1.385,.022,1.102],[1.812,.027,.785],[2.239,.118,.51]])
}
