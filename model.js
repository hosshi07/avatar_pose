import {createHash} from 'node:crypto'
import {writeFile} from 'node:fs/promises'
const models={
  pose:['pose_landmarker_full','5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1'],
  hand:['hand_landmarker','fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'],
  face:['face_landmarker','64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff']
}
for(const [key,[name,hash]] of Object.entries(models)){
  const response=await fetch('https://storage.googleapis.com/mediapipe-models/'+key+'_landmarker/'+name+'/float16/1/'+name+'.task')
  const bytes=Buffer.from(await response.arrayBuffer())
  if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error(key+' checksum failed')
  await writeFile(key+'.task',bytes)
}
