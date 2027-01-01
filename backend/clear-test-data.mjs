import mongoose from 'mongoose'
import {setServers} from 'node:dns'

const target='GousiaMasjidShareef'
if(process.argv[2]!==target||new URL(process.env.MONGODB_URI).pathname!=='/'+target){
  throw Error('Database name mismatch. No records deleted.')
}
if(process.env.ATLAS_DNS_SERVER)setServers([process.env.ATLAS_DNS_SERVER])
try{
  await mongoose.connect(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000})
  const db=mongoose.connection.db
  if(db.databaseName!==target)throw Error('Unexpected database')
  const collections=['paymentallocations','payments','monthlycontributions','families']
  const counts=await mongoose.connection.transaction(async session=>{
    const removed={}
    for(const name of collections){
      removed[name]=(await db.collection(name).deleteMany({},{session})).deletedCount
    }
    return removed
  })
  console.log('Removed:',counts)
  for(const name of collections)console.log(name,'remaining:',await db.collection(name).countDocuments())
}catch(error){
  console.error('Cleanup failed:',error.name,error.code??'')
  process.exitCode=1
}finally{
  await mongoose.disconnect()
}
