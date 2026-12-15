import {Frustum,Matrix4,Sphere,Quaternion} from 'three'

// Group visible instances at the front of an existing draw. Keep the tail
// intact for shadows. No extra draw calls, allocation per frame or change
// to the placement seed. Leave the full stand for the water mirror.
export function standVisibility(){
 const frustum=new Frustum(),model=new Matrix4(),ball=new Sphere(),view=new Quaternion()
 let projection=-1,aspect=0,mirrored=false,alt=0
 function swap(attr,a,b){
  if(!attr)return
  const data=attr.array,k=attr.itemSize
  for(let i=0;i<k;i++){
    const t=data[k*a+i]
    data[k*a+i]=data[k*b+i];data[k*b+i]=t
  }
 }
 function scan(camera,stand,changed,mirror){
  const turned=Math.abs(view.dot(camera.quaternion))<.99963
  if(!changed&&!turned&&mirror===mirrored&&projection===camera.fov&&aspect===camera.aspect&&Math.abs(alt-camera.position.y)<.3)return
  mirrored=mirror;projection=camera.fov;aspect=camera.aspect;alt=camera.position.y
  camera.updateMatrixWorld(true)
  view.copy(camera.quaternion)
  frustum.setFromProjectionMatrix(model.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  for(const m of stand){
   m.viewCount=m.count
   if(mirror||!m.visible||m.count<6||m.skipPartition)continue
   if(!m.geometry.boundingSphere)m.geometry.computeBoundingSphere()
   let n=0,moved=false
   for(let k=0;k<m.count;k++){
    m.getMatrixAt(k,model)
    ball.copy(m.geometry.boundingSphere).applyMatrix4(model)
    // Bound wind, camera movement and the cached orientation error.
    ball.radius+=.75+.063*camera.position.distanceTo(ball.center)
    if(!frustum.intersectsSphere(ball))continue
    if(k!==n){
      swap(m.instanceMatrix,k,n)
      swap(m.instanceColor,k,n)
      moved=true
    }
    n++
   }
   m.viewCount=n
   if(moved)for(const a of [m.instanceMatrix,m.instanceColor])if(a){
    a.clearUpdateRanges()
    a.addUpdateRange(0,m.count*a.itemSize)
    a.needsUpdate=true
   }
  }
 }
 return scan
}
