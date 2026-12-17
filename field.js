import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

export function field(stage){
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(38,1,.025,75)
  scene.fog=new T.FogExp2(0xd3f2ed,.064)
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6))
  stage.append(renderer.domElement)
  stage.style.background='linear-gradient(#80cde6,#e5faf1 53%,#96d6a6)'
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.minDistance=.6
  controls.maxDistance=10
  controls.maxPolarAngle=Math.PI*.49
  let close=false
  function reset(){
    const full=!!document.fullscreenElement
    camera.position.set(0,1.24,close?Math.max(1.48,1.55/camera.aspect):Math.max(full?2.52:3,1.95/camera.aspect))
    controls.target.set(0,close?1.04:.72,0)
    controls.update()
  }
  new ResizeObserver(()=>{
    renderer.setSize(stage.clientWidth,stage.clientHeight)
    camera.aspect=stage.clientWidth/stage.clientHeight
    camera.updateProjectionMatrix()
    reset()
  }).observe(stage)
  scene.add(new T.HemisphereLight(0xfffcf8,0xd1e5ec,2.05))
  const sun=new T.DirectionalLight(0xfff6df,1.65)
  sun.position.set(4,7,3)
  scene.add(sun)
  function mesh(geometry,color,x,y,z){
    const m=new T.Mesh(geometry,new T.MeshLambertMaterial({color,flatShading:true}))
    m.position.set(x,y,z)
    scene.add(m)
    return m
  }
  const disc=(r,y,c)=>mesh(new T.CircleGeometry(r,120),c,0,y,0).rotateX(-Math.PI/2)
  disc(40,-.04,0x80c397)
  disc(4,-.012,0xbbe3c7)
  const grid=new T.GridHelper(8,16,0x65afa2,0xffffff)
  grid.material.transparent=true
  grid.material.opacity=.48
  grid.position.y=-.008
  scene.add(grid)
  for(const r of [1,3.94]) mesh(new T.RingGeometry(r,r+.023,120),0xfffce2,0,-.004,0).rotateX(-Math.PI/2)
  const ball=new T.IcosahedronGeometry(1,1)
  for(let i=0;i<35;i++){
    const a=i*2.4, x=Math.sin(a), z=Math.cos(a)
    mesh(ball,i%2?0x64b7a1:0x80bda7,17*x,-1,17*z).scale.set(5,2.3+Math.sin(i*5)*1.2,5)
    if(i%4===0) continue
    const d=6+i%5,h=1.1+.43*(i%4)
    mesh(new T.CylinderGeometry(.09,.12,h*.5,7),0xa17e58,d*x,h*.22,d*z)
    for(let k=0;k<2;k++)mesh(new T.ConeGeometry(h*(.29-.06*k),h*.64,9),k?0x69bb86:0x459f7b,d*x,h*(.52+.25*k),d*z)
  }
  for(let i=0;i<9;i++){
    for(let j=-1;j<=1;j++)mesh(ball,0xffffff,Math.sin(i*2.4)*12+j,2.6+i%3*.72,Math.cos(i*2.4)*12).scale.set(1.4,j?.38:.74,.65)
  }
  const shadow=disc(.38,.001,0x246855)
  shadow.scale.y=.62
  shadow.material.transparent=true
  shadow.material.opacity=.26
  const root=new T.Group()
  scene.add(root)
  const follow=new T.Vector3()
  return {root,reset,focus(value){close=value;reset()},draw(){
    // Keep the avatar in view while leaving some visible travel on screen.
    follow.set(root.position.x*.76,0,root.position.z*.91)
    follow.sub(new T.Vector3(controls.target.x,0,controls.target.z))
    controls.target.add(follow)
    camera.position.add(follow)
    shadow.position.x=root.position.x
    shadow.position.z=root.position.z
    renderer.render(scene,camera)
  }}
}

export async function avatar(){
  const textures={}, loader=new T.TextureLoader()
  const [model]=await Promise.all([new GLTFLoader().loadAsync('avatar.glb'),...['hair','costume','body','face'].map(async name=>{
    const map=await loader.loadAsync('Shinano/PNG/Shinano_'+name+'.png')
    map.flipY=false
    map.colorSpace=T.SRGBColorSpace
    textures['Shinano_'+name]=map
  })])
  model.scene.traverse(o=>{
    if(!o.isMesh)return
    const key=o.material.name.replace('_alpha','')
    o.material=new T.MeshLambertMaterial({map:textures[key],side:T.DoubleSide,alphaTest:.45,emissive:0x222222})
    o.frustumCulled=false
  })
  return model.scene
}
