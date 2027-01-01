import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'

const services=[
  {name:'API',url:'http://127.0.0.1:10000/health',cwd:'backend',args:['--env-file=.env','--watch','src/server.ts']},
  {name:'Website',url:'http://localhost:5173/',cwd:'frontend',args:[resolve('node_modules/vite/bin/vite.js')]}
]
const children=new Set()
function stop(){
  for(const child of children)child.kill()
}
process.on('SIGINT',stop)
process.on('SIGTERM',stop)
async function start(service){
  try{
    const response=await fetch(service.url,{signal:AbortSignal.timeout(2000)})
    if(response.ok){
      console.log(service.name+' already running at '+service.url)
      return
    }
    throw Error(service.name+' returned HTTP '+response.status)
  }catch(error){
    if(error.cause?.code!=='ECONNREFUSED')throw error
  }
  if(service.cwd==='backend'&&!existsSync('backend/.env'))throw Error('Missing backend/.env')
  console.log('Starting '+service.name+'…')
  const child=spawn(process.execPath,service.args,{cwd:service.cwd,stdio:'inherit'})
  children.add(child)
  child.on('exit',code=>{
    children.delete(child)
    if(code){process.exitCode=code;stop()}
  })
}
try{
  await Promise.all(services.map(start))
}catch(error){
  console.error(error.message)
  stop()
  process.exitCode=1
}
