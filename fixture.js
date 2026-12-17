export const aspect=16/9
export function frame(x=0,scale=.43,ratio=aspect){
  const w=Array.from({length:33},()=>({x:0,y:0,z:0}))
  w[0]={x:0,y:-.77,z:-.1}
  for(const k of [0,1]){
    for(const [i,a,y,z=0] of [[7,.08,-.8],[11,.19,-.52],[13,.45,-.52],[15,.7,-.52],[17,.78,-.5],[19,.78,-.54],[23,.1,0],[25,.1,.39],[27,.1,.8],[29,.1,.85,.04],[31,.1,.85,-.14]]){
      w[i+k]={x:k?-a:a,y,z}
    }
  }
  return {w,p:w.map(v=>({x:.5+(v.x+x)*scale/ratio,y:.5+v.y*scale,visibility:1}))}
}
