import {server} from './server.js'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--enable-unsafe-swiftshader']})
try{
  const p=await browser.newPage({viewport:{width:1280,height:820}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error'&&!m.text().startsWith('INFO: Created TensorFlow Lite XNNPACK'))errors.push(m.text())})
  await p.goto('http://127.0.0.1:8765')
  await p.waitForSelector('#loading',{state:'detached',timeout:15000})
  await p.waitForTimeout(1400)
  await p.screenshot({path:'preview.jpg'})
  await p.click('#start')
  await p.getByText('人物を探しています',{exact:true}).waitFor({timeout:15000})
  await p.waitForFunction(()=>+document.getElementById('fps').textContent>0)
  console.log('仮想カメラでの推定 fps',await p.locator('#fps').textContent())
  assert.doesNotMatch(await p.locator('#detected').textContent(),/失敗/)
  await p.click('#start')
  assert.equal(await p.locator('#status').textContent(),'待機中')
  assert.deepEqual(errors,[])
  const {frame}=await import('./fixture.js')
  const initial=frame()
  const moving=frame(-.6,.47,640/480)
  moving.w[13].y=-.82
  moving.w[15].y=-1.07
  moving.w[17].y=moving.w[19].y=-1.14
  moving.jaw=.95
  moving.faceVisible=true
  await p.route('**/worker.js',route=>route.fulfill({contentType:'text/javascript',body:
    'let n=0;onmessage=({data})=>{if(data==="init")postMessage("ready");else{data.image.close();postMessage(++n<=30?'+JSON.stringify(initial)+':'+JSON.stringify(moving)+')}}'}))
  await p.click('#start')
  await p.waitForFunction(()=>+document.getElementById('x').textContent>.55,null,{timeout:10000})
  await p.screenshot({path:'preview-motion.jpg'})
  await p.click('#origin')
  await p.waitForFunction(()=>+document.getElementById('x').textContent===0)
  await p.click('#upper')
  await p.waitForTimeout(900)
  assert.equal(await p.locator('#status').textContent(),'上半身を追跡中')
  await p.screenshot({path:'preview-upper.jpg'})
  await p.click('#full')
  await p.waitForFunction(()=>!!document.fullscreenElement)
  await p.click('#replay')
  await p.waitForSelector('#seek:visible')
  await p.click('#replay')
  await p.click('#full')
  await p.click('#start')
  assert.deepEqual(errors,[])
}finally{await browser.close();server.close()}
