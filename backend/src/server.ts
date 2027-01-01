import mongoose from 'mongoose'
import app from './app.ts'
import {connect} from './models.ts'
try{
  await connect()
  const server=app.listen(Number(process.env.PORT||10000),'0.0.0.0')
  for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>server.close(()=>void mongoose.disconnect()))
}catch{
  console.error('Database startup failed')
  await mongoose.disconnect()
  process.exitCode=1
}
