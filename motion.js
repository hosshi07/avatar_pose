import {Vector3 as V, Quaternion as Q, Matrix4} from 'three'
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n))
const delta=(a,b)=>b.clone().sub(a)
const mid=(a,b)=>a.clone().lerp(b,.5)
const up=new V(0,1,0)
function basis(x,y){
  const z=x.clone().cross(y).normalize()
  return new Q().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(z).normalize(),y.normalize(),z))
}
const segments=[[11,23],[12,24],[23,25],[24,26],[25,27],[26,28]]
export function measure(p,w,aspect){
  const valid=i=>p[i].visibility>.62 && p[i].x>.01 && p[i].x<.99 && p[i].y>.01 && p[i].y<.99
  if(![11,12,23,24,25,26,27,28].every(valid))return null
  // Estimate pixels per metre from multiple projected bones, discounting foreshortening.
  let numerator=0, denominator=0
  for(const [i,j] of segments){
    const a=p[i],b=p[j],c=w[i],d=w[j]
    const length=Math.hypot(c.x-d.x,c.y-d.y)
    numerator+=length*Math.hypot((a.x-b.x)*aspect,a.y-b.y)
    denominator+=length*length
  }
  const scale=numerator/denominator
  if(!(scale>.09&&scale<2))return null
  const floor=Math.max(p[27].y,p[28].y)
  return {scale,floor,height:floor-p[0].y,x:((p[23].x+p[24].x)/2-.5)*aspect/scale,
    standing:Math.abs(p[23].y-p[27].y)>.58*scale && Math.abs(p[24].y-p[28].y)>.58*scale && valid(0)}
}

export class Travel{
  reset(){this.base=null;this.samples=[];this.x=this.z=0}
  constructor(){this.reset()}
  update(m,aspect,gain,mirror){
    if(!m){this.samples=[];return false}
    if(!this.base){
      if(!m.standing){this.samples=[];return false}
      this.samples.push(m)
      if(this.samples.length>24)this.samples.shift()
      if(this.samples.length<24)return false
      // A person walking into frame is often upright long before they stop.
      const range=k=>{
        const values=this.samples.map(v=>v[k]).sort((a,b)=>a-b)
        return values.at(-3)-values[2]
      }
      const average=k=>this.samples.reduce((s,v)=>s+v[k],0)/this.samples.length
      if(range('x')>.055||range('scale')>.035*average('scale')||range('floor')>.018)return false
      this.base={x:average('x'),scale:average('scale'),floor:average('floor'),height:average('height'),f:aspect/(2*Math.tan(65*Math.PI/360))}
    }
    const dx=(mirror?-1:1)*(m.x-this.base.x)
    // Shoulder motion biases the projected bone lengths. Check against nose-to-ankle
    // height when upright and avoid inferring a step from arm movement alone.
    const distance=this.base.f/this.base.scale
    const boneDepth=distance*(1-this.base.scale/m.scale)
    const heightDepth=distance*(1-this.base.height/Math.max(.1,m.height))
    let dz=m.standing&&Math.abs(heightDepth-boneDepth)<.26 ? .45*boneDepth+.55*heightDepth : boneDepth
    if(Math.abs(m.floor-this.base.floor)<.017&&Math.abs(dz)<.135)dz=0
    const filter=(a,b,dead)=>Math.abs(b-a)<dead?a:a+clamp((b-a)*.24,-.115,.115)
    this.x=filter(this.x,clamp(dx*gain,-3,3),.013)
    this.z=filter(this.z,clamp(dz*gain,-3,3),dz===0?0:.035)
    return true
  }
}

export function rig(model,root){
  model.updateMatrixWorld(true)
  const bones={}
  model.traverse(o=>{
    if(o.isBone) bones[o.name]={o,rest:o.quaternion.clone(),world:o.getWorldQuaternion(new Q()),pos:o.getWorldPosition(new V()),target:o.quaternion.clone()}
  })
  const travel=new Travel()
  const points=[]
  const mouths=[]
  model.traverse(o=>{
    const i=o.morphTargetDictionary?.['vrc.v_aa']
    if(i!==undefined)mouths.push({o,i})
  })
  let mouth=0
  const fingers=['Thumb','Index','Middle','Ring','Little']
  const joints=['Proximal','Intermediate','Distal']
  function trackHand(side,hand,mirror){
    const h=hand.w.map(v=>new V(mirror?-v.x:v.x,-v.y,-v.z))
    const along=delta(h[0],h[9]).normalize().multiplyScalar(side==='L'?1:-1)
    const normal=delta(h[17],h[5]).cross(along)
    if(normal.length()<.01)return
    const palm=basis(along,normal)
    rotate('Hand'+side,palm.clone())
    fingers.forEach((finger,f)=>joints.forEach((joint,j)=>{
      const i=1+4*f+j,name=finger+'_'+joint+side
      const prev=finger+'_'+joints[Math.max(0,j-1)]+side
      const axis=j<2?delta(bones[name].pos,bones[finger+'_'+joints[j+1]+side].pos):delta(bones[prev].pos,bones[name].pos)
      const target=delta(h[i],h[i+1]).normalize()
      rotate(name,new Q().setFromUnitVectors(axis.normalize().applyQuaternion(palm),target).multiply(palm))
    }))
  }
  let last=0
  function rotate(name,q){
    const b=bones[name]
    const parent=b.o.parent.getWorldQuaternion(new Q()).invert()
    b.target.copy(parent.multiply(q).multiply(b.world)).normalize()
    b.o.quaternion.copy(b.target)
  }
  function aim(name,end,direction,frame){
    const axis=delta(bones[name].pos,bones[end].pos).normalize().applyQuaternion(frame)
    rotate(name,new Q().setFromUnitVectors(axis,direction.normalize()).multiply(frame))
  }
  // Calculate targets on the skeleton, then restore the rendered pose for interpolation.
  function solve(p,w,aspect,gain,mirror,{upper=false,hands=[],jaw=0}={}){
    const index=i=>mirror&&i>=7?(i%2?i+1:i-1):i
    const ok=(...ids)=>ids.every(i=>p[index(i)].visibility>.55)
    if(!ok(11,12)){travel.samples=[];return '人物を探しています'}
    const m=upper?null:measure(p,w,aspect)
    const moving=travel.update(m,aspect,gain,mirror)
    mouth=jaw
    last=performance.now()
    for(const i of [0,7,8,...Array.from({length:22},(_,k)=>11+k)]){
      const a=w[index(i)]
      const v=new V(mirror?-a.x:a.x,-a.y,-a.z)
      if(!points[i])points[i]=v
      else if(ok(i))points[i].lerp(v,.48)
    }
    const saved=driven.map(([,b])=>b.o.quaternion.clone())
    const dir=(i,j)=>delta(points[i],points[j])
    const waist=!upper&&ok(23,24)
    const torso=waist?delta(mid(points[23],points[24]),mid(points[11],points[12])):up.clone()
    const hips=waist?basis(dir(24,23),up.clone()):new Q()
    const chest=basis(dir(12,11),torso)
    rotate('Hips',hips)
    rotate('Spine',hips.clone().slerp(chest,.5))
    rotate('Chest',chest)
    if(ok(7,8,0)){
      const across=dir(8,7), forward=delta(mid(points[7],points[8]),points[0])
      forward.y+=.035
      rotate('Head',basis(across,forward.cross(across)))
    }
    const matched={}
    for(const hand of hands){
      const distance=k=>{
        const wrist=p[index(15+k)]
        return Math.hypot((wrist.x-hand.p[0].x)*aspect,wrist.y-hand.p[0].y)
      }
      const left=distance(0),right=distance(1)
      const label=(hand.label==='Left')===mirror?'L':'R'
      const side=Math.min(left,right)<.22&&Math.abs(left-right)>.04?(left<right?'L':'R'):label
      matched[side]=hand
    }
    for(const [side,k] of [['L',0],['R',1]]){
      if(matched[side]&&!ok(13+k,15+k)){
        // Estimate a bent arm if the elbow is below the camera crop.
        const a=p[index(11+k)],b=matched[side].p[0]
        const scale=.36/Math.max(.18,Math.abs(p[11].x-p[12].x)*aspect)
        const reach=new V((b.x-a.x)*aspect*(mirror?-1:1)*scale,(a.y-b.y)*scale,.28)
        reach.clampLength(.1,.54)
        const axis=reach.clone().normalize()
        const bend=new V(k?-.32:.32,-1,0)
        bend.addScaledVector(axis,-bend.dot(axis)).normalize().multiplyScalar(Math.sqrt(.28**2-reach.lengthSq()/4))
        aim('Upper_arm'+side,'Lower_arm'+side,reach.clone().multiplyScalar(.5).add(bend),chest)
        aim('Lower_arm'+side,'Hand'+side,reach.clone().multiplyScalar(.5).sub(bend),chest)
      }else if(!ok(13+k)){
        const b=bones['Upper_arm'+side]
        b.target.copy(b.rest).premultiply(new Q().setFromAxisAngle(new V(0,0,1).applyQuaternion(b.o.parent.getWorldQuaternion(new Q()).invert()),k?1.26:-1.26))
        b.o.quaternion.copy(b.target)
        bones['Lower_arm'+side].target.copy(bones['Lower_arm'+side].rest)
      }else{
        aim('Upper_arm'+side,'Lower_arm'+side,dir(11+k,13+k),chest)
        if(ok(15+k))aim('Lower_arm'+side,'Hand'+side,dir(13+k,15+k),chest)
        else bones['Lower_arm'+side].target.copy(bones['Lower_arm'+side].rest)
      }
      if(matched[side])trackHand(side,matched[side],mirror)
      else if(ok(15+k,17+k,19+k)){
        const palm=delta(points[15+k],mid(points[17+k],points[19+k]))
        aim('Hand'+side,'Index_Proximal'+side,palm,chest)
      }else bones['Hand'+side].target.copy(bones['Hand'+side].rest)
      if(!matched[side])for(const finger of fingers)for(const joint of joints){
        const b=bones[finger+'_'+joint+side]
        b.target.copy(b.rest)
      }
      if(moving){
        aim('Upper_leg'+side,'Lower_leg'+side,dir(23+k,25+k),hips)
        const swing=hips.clone().invert().multiply(bones['Upper_leg'+side].o.getWorldQuaternion(new Q()))
          .multiply(bones['Upper_leg'+side].world.clone().invert())
        for(const panel of ['FrontA','FrontB','FrontC','SideA']){
          const name='Skirt_'+panel+'1'+side
          if(bones[name])rotate(name,hips.clone().multiply(new Q().slerp(swing,.68)))
        }
        aim('Lower_leg'+side,'Foot'+side,dir(25+k,27+k),hips)
        const toe=dir(29+k,31+k)
        const across=new V(toe.z,0,-toe.x)
        rotate('Foot'+side,ok(29+k,31+k)&&across.length()>.04?basis(across,toe.cross(across)):hips.clone())
      }
    }
    driven.forEach(([,b],i)=>b.o.quaternion.copy(saved[i]))
    return moving?'追跡中':m&&!travel.base?'原点設定中':'上半身を追跡中'
  }
  const driven=Object.entries(bones).filter(([n])=>/^(Upper_arm|Lower_arm|Hand|Upper_leg|Lower_leg|Foot|Skirt_(Front[ABC]|SideA)1)[LR]$|^(Spine|Chest|Hips|Head)$|_(Proximal|Intermediate|Distal)[LR]$/.test(n))
  function reset(){
    travel.reset()
    for(const [,b] of driven)b.target.copy(b.rest)
    points.length=0
    last=0
    mouth=0
  }
  function draw(dt){
    const idle=!last||performance.now()-last>850
    for(const {o,i} of mouths)o.morphTargetInfluences[i]+=((idle?0:mouth)-o.morphTargetInfluences[i])*(1-Math.exp(-dt*28))
    for(const [name,b] of driven){
      const q=b.rest.clone()
      if(name.startsWith('Upper_arm'))q.premultiply(new Q().setFromAxisAngle(new V(0,0,1).applyQuaternion(b.o.parent.getWorldQuaternion(new Q()).invert()),name.endsWith('L')?-1.26:1.26))
      b.o.quaternion.slerp(idle?q:b.target,1-Math.exp(-dt*(idle?5:22)))
    }
    // The sleeve straps have no Unity physics in GLB. Let them hang below the arm.
    for(const side of ['L','R']){
      const offset=side==='L'?1:-1
      aim('BeltB3'+side,'BeltB10'+side,new V(.12*offset,-1,-.18),new Q())
    }
    root.position.lerp(new V(travel.x,0,travel.z),1-Math.exp(-dt*16))
    root.position.y+=bones.FootL.pos.y-Math.min(...['FootL','FootR'].map(n=>bones[n].o.getWorldPosition(new V()).y))
  }
  const recorded=Object.values(bones).map(b=>b.o)
  function snapshot(){
    const a=new Float32Array(4+recorded.length*4)
    root.position.toArray(a)
    a[3]=mouths.length?mouths[0].o.morphTargetInfluences[mouths[0].i]:0
    recorded.forEach((o,i)=>o.quaternion.toArray(a,4+i*4))
    return a
  }
  function restore(a){
    root.position.fromArray(a)
    for(const {o,i} of mouths)o.morphTargetInfluences[i]=a[3]
    recorded.forEach((o,i)=>o.quaternion.fromArray(a,4+i*4))
  }
  return {solve,reset,draw,travel,snapshot,restore}
}
