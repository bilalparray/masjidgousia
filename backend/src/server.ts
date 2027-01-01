import mongoose from 'mongoose'
import app from './app.ts'
import {connect} from './models.ts'
try{
  console.log('Connecting to MongoDB Atlas…')
  await connect()
  const port=Number(process.env.PORT||10000)
  const server=app.listen(port,'0.0.0.0',()=>console.log('API ready on port '+port))
  server.on('error',error=>{
    console.error('API startup failed: '+error.message)
    process.exitCode=1
    void mongoose.disconnect()
  })
  for(const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>server.close(()=>void mongoose.disconnect()))
}catch{
  console.error('Database startup failed')
  await mongoose.disconnect()
  process.exitCode=1
}
