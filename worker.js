let pose,hand,face,frame=0,hands=[],jaw=0,faceVisible=false
const unavailable=[]
async function init(){
  const {FilesetResolver,PoseLandmarker,HandLandmarker,FaceLandmarker}=await import('./node_modules/@mediapipe/tasks-vision/vision_bundle.mjs')
  const files=await FilesetResolver.forVisionTasks('/node_modules/@mediapipe/tasks-vision/wasm')
  const options=name=>({baseOptions:{modelAssetPath:'/'+name+'.task'},runningMode:'VIDEO'})
  pose=await PoseLandmarker.createFromOptions(files,{...options('pose'),numPoses:1})
  try{hand=await HandLandmarker.createFromOptions(files,{...options('hand'),numHands:2})}
  catch(e){console.warn(e);unavailable.push('指')}
  try{face=await FaceLandmarker.createFromOptions(files,{...options('face'),outputFaceBlendshapes:true})}
  catch(e){console.warn(e);unavailable.push('口')}
  postMessage('ready')
}
onmessage=async({data})=>{
  if(data==='init'){
    try{await init()}catch(e){postMessage({error:String(e)})}
    return
  }
  const {image,detail}=data
  try{
    const time=performance.now()
    const {landmarks,worldLandmarks}=pose.detectForVideo(image,time)
    // Alternate the two close-range tasks so pose processing runs every frame.
    if(!detail){hands=[];jaw=0;faceVisible=false}
    else if(++frame%2){
      if(hand){
        const result=hand.detectForVideo(image,time)
        hands=result.landmarks.map((p,i)=>({p,w:result.worldLandmarks[i],label:result.handedness[i][0].categoryName}))
      }
    }else if(face){
      const result=face.detectForVideo(image,time)
      const score=result.faceBlendshapes[0]?.categories.find(c=>c.categoryName==='jawOpen')?.score
      faceVisible=score!=null
      jaw=Math.max(0,Math.min(1,((score||0)-.035)*2.3))
    }
    postMessage({p:landmarks[0],w:worldLandmarks[0],hands,jaw,faceVisible,unavailable})
  }catch(e){postMessage({error:String(e)})}
  finally{image.close()}
}
