import {field,avatar} from './field.js'
import {rig} from './motion.js'
const $=id=>document.getElementById(id)
const view=field($('stage'))
const video=document.querySelector('video'),canvas=$('bones'),ctx=canvas.getContext('2d')
const start=$('start'),devices=$('devices'),origin=$('origin'),hint=$('hint')
let body,worker,stream,ready=false,busy=false,prev=-1,lastResult=0,count=0,since=0
let upper=false,replaying=false,started=0,livePose,tracking=false
const history=[],seek=$('seek'),replay=$('replay')
const guide=()=>upper?'顔と両肩を映してください。手を胸の高さに上げると指も見やすくなります。':'全身が映ると歩行も追跡します。正面を向いて直立してください。'
function title(){
  $('title').textContent=replaying?'リプレイ':document.fullscreenElement?$('status').textContent:'Shinano'
}
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('stage').requestFullscreen()
document.onfullscreenchange=()=>{
  $('full').textContent=document.fullscreenElement?'⛶　戻る':'⛶　全画面'
  title()
  view.reset()
}
function mode(value){
  if(value===upper)return
  upper=value
  $('upper').setAttribute('aria-pressed',String(value))
  $('auto').setAttribute('aria-pressed',String(!value))
  $('gain').disabled=value
  view.focus(value)
  if(body)reset()
  hint.textContent=guide()
}
$('auto').onclick=()=>mode(false)
$('upper').onclick=()=>mode(true)
function finish(){
  if(!replaying)return
  body.restore(livePose)
  replaying=false
  replay.textContent='▷　直前の動きを再生'
  seek.hidden=true
  title()
  since=lastResult=performance.now()
  count=0
}
replay.onclick=()=>{
  if(replaying)return finish()
  if(history.length<2)return
  livePose=body.snapshot()
  replaying=true
  started=performance.now()
  seek.hidden=false
  seek.max=history.at(-1).t-history[0].t
  seek.value=0
  replay.textContent='■　再生を終了'
  title()
}
seek.oninput=()=>{started=performance.now()-Number(seek.value)}
start.disabled=true
$('reset').onclick=view.reset
$('gain').oninput=()=>$('factor').textContent=Number($('gain').value).toFixed(1)+' ×'
function status(s,c=''){
  $('status').textContent=s
  $('status').className=c
  title()
}
function reset(){
  finish()
  tracking=false
  body.reset()
  origin.disabled=true
  if(stream)status('原点設定中','warn')
}
origin.onclick=reset
function mirror(){
  video.style.transform=canvas.style.transform=$('mirror').checked?'scaleX(-1)':''
  if(body)reset()
}
$('mirror').onchange=mirror
mirror()
$('show').onchange=()=>canvas.hidden=!$('show').checked
async function list(){
  const selected=devices.value
  const cameras=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput')
  if(!cameras.length)return
  devices.replaceChildren(...cameras.map((d,i)=>new Option(d.label||'カメラ '+(i+1),d.deviceId)))
  if(cameras.some(d=>d.deviceId===selected))devices.value=selected
}
navigator.mediaDevices?.addEventListener('devicechange',()=>list().catch(console.warn))
list().catch(console.warn)
function stop(reason){
  worker?.terminate()
  worker=null
  stream?.getTracks().forEach(t=>t.stop())
  video.srcObject=stream=null
  ready=busy=false
  prev=-1
  count=0
  reset()
  devices.disabled=start.disabled=false
  start.textContent='▶　トラッキング開始'
  $('off').style.display=''
  $('fps').textContent='–'
  ctx.clearRect(0,0,canvas.width,canvas.height)
  status(reason?'停止しました':'待機中',reason?'warn':'')
  $('detected').textContent='手と顔を近くに映すと反応します'
  hint.textContent=reason||guide()
}
function result({data}){
  if(data.error){console.error(data.error);stop('推定に失敗しました。pose.task と実行環境を確認してください。');return}
  if(data==='ready'){ready=true;since=lastResult=performance.now();return}
  busy=false
  if(replaying)return
  lastResult=performance.now()
  count++
  if(lastResult-since>=1000){
    $('fps').textContent=Math.round(count*1000/(lastResult-since))
    count=0
    since=lastResult
  }
  const {p,w}=data
  const hands=data.hands||[]
  $('detected').textContent=!$('detail').checked?'詳細追跡オフ':data.unavailable?.length?'モデル読込失敗　'+data.unavailable.join('・'):
    '手　'+hands.length+' / 2　　口　'+(data.faceVisible?Math.round(data.jaw*100)+' %':'未検出')
  canvas.width=video.videoWidth
  canvas.height=video.videoHeight
  ctx.strokeStyle='#ffc558'
  ctx.lineWidth=2
  for(const hand of hands){
    for(let i=1;i<=17;i+=4){
      ctx.beginPath()
      for(const j of [0,i,i+1,i+2,i+3])ctx.lineTo(hand.p[j].x*canvas.width,hand.p[j].y*canvas.height)
      ctx.stroke()
    }
  }
  if(p){
    ctx.strokeStyle='#94ffbf'
    ctx.lineWidth=4
    for(const line of [[15,13,11,12,14,16],[11,23,24,12],[23,25,27,31],[24,26,28,32],[7,0,8]]){
      line.slice(1).forEach((n,i)=>{
        const a=p[line[i]],b=p[n]
        if(Math.min(a.visibility,b.visibility)<.55)return
        ctx.beginPath()
        ctx.moveTo(a.x*canvas.width,a.y*canvas.height)
        ctx.lineTo(b.x*canvas.width,b.y*canvas.height)
        ctx.stroke()
      })
    }
  }
  if(!p)body.travel.samples=[]
  const s=p?body.solve(p,w,canvas.width/canvas.height,+$('gain').value,$('mirror').checked,{upper,hands,jaw:data.jaw}):'人物を探しています'
  origin.disabled=!body.travel.base
  tracking=s.endsWith('追跡中')
  status(s,tracking?'live':'warn')
  hint.textContent=s==='追跡中'?'左右・前後に歩いて移動できます。':s==='上半身を追跡中'?(upper?'歩行はオフです。顔と両肩を画面内に保ってください。':'移動を保留中です。全身が映ると歩行も追跡します。'):guide()
}
start.onclick=async()=>{
  if(stream){stop();return}
  finish()
  start.disabled=devices.disabled=true
  status('準備中')
  try{
    stream=await navigator.mediaDevices.getUserMedia({video:{deviceId:devices.value?{exact:devices.value}:undefined,width:{ideal:640},height:{ideal:480},frameRate:{ideal:30}},audio:false})
    stream.getVideoTracks()[0].onended=()=>stop('カメラが切断されました。接続して再開してください。')
    video.srcObject=stream
    await video.play()
    history.length=0
    replay.disabled=true
    await list()
    $('off').style.display='none'
    start.textContent='■　トラッキング停止'
    start.disabled=false
    worker=new Worker('worker.js')
    worker.onmessage=result
    worker.onerror=()=>stop('推定処理を開始できませんでした。')
    worker.postMessage('init')
  }catch(e){stop('['+e.name+' '+e.message+'] '+(e.name==='NotAllowedError'?'ブラウザのカメラ使用を許可してください。':'カメラの接続と他のアプリで使用中でないかを確認してください。'))}
}
async function sendFrame(active){
  busy=true
  prev=video.currentTime
  try{
    const frame=await createImageBitmap(video)
    if(active===worker)active.postMessage({image:frame,detail:$('detail').checked},[frame])
    else frame.close()
  }catch{if(active===worker)stop('映像を取得できません。カメラを確認してください。')}
}
let then=0
function loop(t){
  if(replaying){
    const elapsed=t-started
    seek.value=elapsed
    const frame=history.findLast(f=>f.t-history[0].t<=elapsed)||history[0]
    body.restore(frame.pose)
    if(elapsed>=Number(seek.max))finish()
  }else{
    if(ready&&video.readyState>=2&&!busy&&prev!==video.currentTime)sendFrame(worker)
    if(ready&&performance.now()-lastResult>2500){tracking=false;status('映像待ち','warn')}
    body.draw(Math.min(.1,(t-then)/1000))
    if(tracking&&(!history.length||t-history.at(-1).t>=40)){
      history.push({t,pose:body.snapshot()})
      while(t-history[0].t>20000)history.shift()
      replay.disabled=history.length<2
    }
  }
  then=t
  for(const key of ['x','z'])$(key).textContent=view.root.position[key].toFixed(2)
  view.draw()
  requestAnimationFrame(loop)
}
try{
  const model=await avatar()
  view.root.add(model)
  body=rig(model,view.root)
  $('loading').remove()
  start.disabled=false
  requestAnimationFrame(loop)
}catch(e){console.error(e);$('loading').textContent='avatar.glb と PNG を確認してください'}
