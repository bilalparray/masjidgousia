import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {current,next,today} from './ledger.ts'

test('Replica set authentication, privacy, reconciliation and financial lifecycle',{skip:!process.env.TEST_MONGODB_URI},async t=>{
  const mongoose=(await import('mongoose')).default
  const bcrypt=(await import('bcrypt')).default
  process.env.JWT_SECRET=randomUUID()+randomUUID()
  process.env.FRONTEND_URL='http://localhost:5173'
  const {default:app}=await import('./app.ts')
  const {Admin,Family,MonthlyContribution,Settings}=await import('./models.ts')
  await mongoose.connect(process.env.TEST_MONGODB_URI!,{dbName:'test_'+randomUUID()})
  const server=app.listen(0,'127.0.0.1')
  t.after(async()=>{server.close();await mongoose.connection.dropDatabase();await mongoose.disconnect()})
  await new Promise<void>((resolve,reject)=>{
    server.once('listening',resolve)
    server.once('error',reject)
  })
  await Promise.all(Object.values(mongoose.models).map(model=>model.init()))
  await Settings.create({_id:'site',enabled:true,amounts:true,names:false,rates:[{month:'2000-01',amount:20000}]})
  const password=randomUUID()
  const email='test@example.org'
  await Admin.create({email,hash:await bcrypt.hash(password,12)})
  const address=server.address()
  assert.ok(address&&typeof address!=='string')
  const baseUrl='http://127.0.0.1:'+address.port+'/api/v1'
  let token=''
  async function request(path:string,data?:object,status=200,method=data?'POST':'GET'){
    const response=await fetch(baseUrl+path,{
      method,headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:data?JSON.stringify(data):undefined
    })
    assert.equal(response.status,status,path)
    return response.json()
  }
  await request('/families',undefined,401)
  await request('/public/contributions',{},401)
  await request('/auth/login',{email,password:'bad'},401)
  token=(await request('/auth/login',{email,password})).token
  const month=current()
  const family={head:'Private name',phone:'98765 43210'}
  const {id}=await request('/families',family,201)
  assert.equal(id,'Privatename9876543210')
  await assert.rejects(Family.create({...family,id}),{code:11000})
  const publicData=await request('/public/contributions')
  const {months,...publicRow}=publicData.items[0]
  assert.deepEqual(publicRow,{head:'Private name',status:'Unpaid',amount:20000,paid:0,pending:20000})
  assert.equal(months.length,12)
  assert.equal(months[Number(month.slice(5))-1],'Unpaid')
  assert.equal((await request('/public/contributions?q=98765')).total,0)
  assert.equal((await request('/monthly')).items[0].phone,'9876543210')
  assert.equal(await MonthlyContribution.countDocuments(),0)
  await request('/contributions/reconcile',{})
  await request('/contributions/reconcile',{})
  assert.equal(await MonthlyContribution.countDocuments(),1)
  const payment={family:id,amount:30000,date:today(),months:[month],method:'Cash',key:randomUUID()}
  const plan=await request('/payments/preview',payment)
  assert.equal(plan.credit,10000)
  const body={...payment,preview:plan.preview}
  const saved=await request('/payments',body)
  assert.deepEqual(await request('/payments',body),saved)
  assert.equal((await request('/dashboard')).totals.collected,20000)
  await request('/payments/'+saved.receipt+'/reverse',{reason:'Entry error'})
  assert.equal((await request('/dashboard')).totals.pending,20000)
  const advance={...payment,key:randomUUID(),months:[month,next(month)]}
  const preview=await request('/payments/preview',advance)
  await request('/payments',{...advance,preview:preview.preview})
  assert.equal((await request('/public/contributions?month='+next(month))).items[0].status,'Partial')
  const temporary=await request('/families',{head:'Test Family',phone:'1234567890'},201)
  await request('/families/'+temporary.id+'/contact',family,409,'PATCH')
  await request('/families/'+temporary.id,undefined,200,'DELETE')
  await request('/families/'+id,undefined,409,'DELETE')
  const edited=await request('/families/'+id+'/contact',{head:'Updated name',phone:'1234567890'},200,'PATCH')
  assert.equal(edited.id,'Updatedname1234567890')
  assert.equal((await request('/families/'+edited.id)).history.length,2)
  const archived=await request('/families/'+edited.id+'/archive',{})
  assert.equal(archived.inactive,next(next(month)))
  assert.equal((await request('/public/contributions?month='+archived.inactive)).total,0)
  await request('/auth/logout',{})
  await request('/auth/me',undefined,401)
})
