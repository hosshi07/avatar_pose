import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {execFile} from 'node:child_process'
const types={'.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.wasm':'application/wasm','.glb':'model/gltf-binary'}
const base='http://127.0.0.1:8765'
export const server=createServer(async(req,res)=>{
  try{
    if(req.headers.host!=='127.0.0.1:8765') throw Error()
    const file=new URL(req.url,base).pathname.slice(1)||'index.html'
    if(!/^(index\.html|style\.css|app\.js|motion\.js|field\.js|worker\.js|avatar\.glb|(pose|hand|face)\.task|Shinano\/PNG\/Shinano_(hair|body|face|costume)\.png|node_modules\/(three|@mediapipe\/tasks-vision)\/[\w./-]+)$/.test(file)||file.includes('..')) throw Error()
    const data=await readFile(file)
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'})
    res.end(data)
  }catch{res.writeHead(404).end()}
}).listen(8765,'127.0.0.1',()=>{
  console.log(base)
  if(process.argv.includes('--open'))execFile('explorer.exe',[base])
})
