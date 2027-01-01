import bcrypt from 'bcrypt'
import {readFileSync} from 'node:fs'
import mongoose from 'mongoose'
import {Admin,connect} from './models.ts'
import {password,email} from './validation.ts'
try{
  const raw=readFileSync('.env','utf8').match(/^\s*ADMIN_PASSWORD\s*=\s*(.*)$/m)?.[1]
  if(raw?.includes('#')&&!/^["'`]/.test(raw)){
    console.error('Wrap ADMIN_PASSWORD in double quotes in .env. An unquoted # starts a comment.')
    process.exitCode=1
  }else{
  const address=email.parse(process.env.ADMIN_EMAIL)
  const secret=password.parse(process.env.ADMIN_PASSWORD)
  const hash=await bcrypt.hash(secret,12)
  await connect()
  if(process.argv.includes('--reset')){
    const result=await Admin.updateOne({email:address},{$set:{hash},$inc:{version:1}})
    if(result.matchedCount){
      console.log('Administrator password reset. Previous sessions revoked.')
      const record=await Admin.findOne({email:address}).orFail()
      if(!await bcrypt.compare(secret,record.hash!)) throw Error('Password verification failed')
      console.log('Stored password verified.')
      try{
        const response=await fetch('http://localhost:5173/api/v1/auth/login',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({email:address,password:secret}),redirect:'error',signal:AbortSignal.timeout(10000)
        })
        if(response.ok) console.log('Local login verified. Use the same email and password at http://localhost:5173/login')
        else console.error('Local login returned HTTP '+response.status+'. Check the running backend configuration.')
      }catch{
        console.error('Local login check unavailable. Start the frontend and backend before testing.')
      }
    }else{
      console.error('No administrator found for that email in this database.')
      process.exitCode=1
    }
  }else{
    await Admin.create({email:address,hash})
    console.log('Administrator created')
  }
  }
}catch(error){
  const code=(error as {code?:string|number}).code
  if(!email.safeParse(process.env.ADMIN_EMAIL).success) console.error('Set a valid ADMIN_EMAIL in backend/.env')
  else if(!password.safeParse(process.env.ADMIN_PASSWORD).success) console.error('ADMIN_PASSWORD must contain at least 8 characters and at most 72 UTF-8 bytes')
  else if(code===11000) console.error('Administrator already exists. Sign in with the existing account.')
  else if(code===18||code===8000) console.error('Atlas authentication failed. Check the database user and URL-encoded password.')
  else if(code===13) console.error('Grant the Atlas database user readWrite access to the application database.')
  else if(code==='ETIMEOUT'||code==='ENOTFOUND'||code==='ECONNREFUSED') console.error('Atlas DNS lookup failed. Check the cluster hostname and network DNS access. You can set ATLAS_DNS_SERVER to a trusted DNS resolver.')
  else if(error instanceof mongoose.Error.MongooseServerSelectionError) console.error('Atlas unreachable. Check the cluster status and Network Access IP list.')
  else console.error('Administrator setup failed:',error instanceof Error?error.name:'Unknown error')
  process.exitCode=1
}finally{await mongoose.disconnect()}
