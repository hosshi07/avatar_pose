import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Group,Vector3} from 'three'
import {measure,Travel,rig} from './motion.js'

import {aspect,frame} from './fixture.js'
test('左右・奥行き・遮蔽と再設定',()=>{
  for(const mirror of [false,true]){
    const travel=new Travel()
    function feed({p,w}){
      for(let i=0;i<40;i++) travel.update(measure(p,w,aspect),aspect,1,mirror)
    }
    feed(frame())
    assert.equal(travel.x,0)
    feed(frame(.5,.52))
    assert.ok(Math.abs(travel.x-(mirror?-.5:.5))<.02)
    assert.ok(travel.z>.4)
    const before=travel.z
    const lost=frame(0,.35)
    lost.p[27].visibility=.2
    feed(lost)
    assert.equal(travel.z,before)
    feed(frame(-.5,.35))
    assert.ok(travel.z<-.4)
    travel.reset()
    assert.equal(travel.z,0)
  }
})
test('Shinanoの実ボーンで直立、腕上げ、片脚上げ、追跡喪失を確認',async()=>{
  const buf=readFileSync('avatar.glb')
  const {scene}=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'')
  const root=new Group()
  root.add(scene)
  const body=rig(scene,root)
  const pos=name=>scene.getObjectByName(name).getWorldPosition(new Vector3())
  const {p,w}=frame()
  function run(){
    for(let i=0;i<30;i++){
      body.solve(p,w,aspect,1,false)
      body.draw(.04)
    }
  }
  run()
  assert.ok(pos('HandL').x>.45)
  w[13].y=-.79
  w[15].y=-1.05
  w[25].z=-.35
  w[25].y=.08
  w[27].y=.46
  w[27].z=-.35
  run()
  assert.ok(pos('HandL').y>pos('Head').y)
  assert.ok(pos('FootL').y>pos('FootR').y+.1)
  assert.ok(Math.abs(pos('FootR').y-.106)<.01)
  p[11].visibility=0
  assert.match(body.solve(p,w,aspect,1,false),/人物/)
})


test('画面に入る途中では原点を確定せず、腕上げ由来の奥行き変動を抑える',()=>{
  const t=new Travel()
  const {p,w}=frame()
  const m=measure(p,w,aspect)
  for(let i=0;i<45;i++)t.update({...m,x:.45-i*.01},aspect,1,false)
  assert.equal(t.base,null)
  for(let i=0;i<30;i++)t.update(m,aspect,1,false)
  assert.ok(t.base)
  for(let i=0;i<40;i++)t.update({...m,scale:m.scale*.97,height:m.height+.004},aspect,1,false)
  assert.ok(Math.abs(t.z)<.01)
})

test('腰・肘が映らない上半身、片手の指、口、リプレイ',async()=>{
  const buf=readFileSync('avatar.glb')
  const {scene}=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'')
  const root=new Group()
  root.add(scene)
  const body=rig(scene,root)
  const {p,w}=frame()
  for(const i of [13,15,23,24,25,26,27,28])p[i].visibility=0
  const finger=scene.getObjectByName('Index_IntermediateL')
  const initial=finger.quaternion.clone()
  const hand={p:[{x:.65,y:.38}],label:'Right',w:[{x:0,y:0,z:0}]}
  for(let i=0;i<5;i++)for(let j=0;j<4;j++){
    hand.w.push({x:.06+j*.02,y:i===1&&j>1?.03*(j-1):0,z:(i-2)*.02})
  }
  for(let i=0;i<12;i++){
    assert.equal(body.solve(p,w,aspect,1,false,{hands:[hand],jaw:.9}),'上半身を追跡中')
    body.draw(.05)
  }
  assert.equal(body.travel.base,null)
  assert.ok(finger.quaternion.angleTo(initial)>.5)
  const snap=body.snapshot()
  assert.ok(snap.every(Number.isFinite))
  assert.ok(snap[3]>.88)
  body.reset()
  body.draw(.5)
  assert.ok(body.snapshot()[3]<.01)
  body.restore(snap)
  assert.deepEqual(body.snapshot(),snap)
})
