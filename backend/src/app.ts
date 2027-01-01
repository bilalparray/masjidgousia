import express,{type Request,type Response,type NextFunction} from 'express'
import helmet from 'helmet'
import cors from 'cors'
import {rateLimit} from 'express-rate-limit'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcrypt'
import mongoose from 'mongoose'
import {z} from 'zod'
import {parse} from 'csv-parse/sync'
import {Admin,Family,Settings,AuditLog,Announcement,MonthlyContribution,PaymentAllocation,Payment} from './models.ts'
import {current,today,next,summary,balances,obligations,type Rate} from './ledger.ts'
import {addFamily,audit,Failure,ledger,lock,pay,reverse,stats} from './service.ts'
import * as v from './validation.ts'

const app=express()
const api=express.Router()
const secret=process.env.JWT_SECRET||''
const origin=process.env.FRONTEND_URL
if(secret.length<32||!origin||new URL(origin).origin!==origin) throw Error('Invalid JWT_SECRET or FRONTEND_URL')
app.set('trust proxy',1)
app.use(helmet(),cors({origin,methods:['GET','POST','PATCH'],allowedHeaders:['Content-Type','Authorization']}))
app.use(rateLimit({windowMs:60000,limit:180,standardHeaders:true,legacyHeaders:false,message:{error:'Too many requests'}}))
app.use(express.json({limit:'128kb'}))
app.get('/health',(_,res)=>res.status(mongoose.connection.readyState===1?200:503).json({ready:mongoose.connection.readyState===1}))
app.use('/api/v1',api)
api.use((_,res,next)=>{res.set('Cache-Control','no-store');next()})
const read=(end:string,id?:string)=>mongoose.connection.transaction(s=>ledger(end,s,id))
const getMonth=(req:Request)=>v.month.parse(req.query.month??current())
const page=(req:Request,items:unknown[])=>{
  const number=z.coerce.number().int().min(1).max(100000).parse(req.query.page??1)
  return {page:number,total:items.length,items:items.slice((number-1)*20,number*20)}
}
const query=(req:Request)=>v.text.parse(req.query.q??'').toLowerCase()
api.get('/public/settings',async(_,res)=>{
  const site=await Settings.findById('site').lean().orFail()
  const {name,description,address,contact,image,branding,currency,enabled,names,amounts}=site
  res.json({name,description,address,contact,image,branding,currency,enabled,names,amounts,current:current(),
    rate:amounts?site.rates.findLast(r=>r.month!<=current())?.amount:undefined})
})
api.get('/public/announcements',async(_,res)=>{
  const now=today()
  res.json(await Announcement.find({published:true,archived:false,publish:{$lte:now},$or:[{expiry:{$gte:now}},{expiry:{$exists:false}}]})
    .sort({publish:-1}).select('title description publish category -_id').lean())
})
api.get(['/public/contributions','/public/contributions/summary'],async(req,res)=>{
  const month=getMonth(req)
  const {site,rows}=await mongoose.connection.transaction(async session=>{
    const site=await Settings.findById('site').session(session).lean().orFail()
    if(!site.enabled) throw new Failure('Contribution records are unavailable',403)
    const families=await Family.find({joined:{$lte:month},$or:[{inactive:{$exists:false}},{inactive:{$gt:month}}]})
      .select('id name consent rate').sort({id:1}).session(session).lean()
    const snapshots=await MonthlyContribution.find({month}).session(session).lean()
    const snapshotsByFamily=new Map(snapshots.map(d=>[String(d.family),d]))
    const allocations=await PaymentAllocation.aggregate<{_id:unknown;amount:number}>([
      {$match:{month}},
      {$lookup:{from:Payment.collection.name,localField:'payment',foreignField:'_id',as:'source'}},
      {$match:{'source.0':{$exists:true},'source.reversal.time':{$exists:false}}},
      {$group:{_id:'$family',amount:{$sum:'$amount'}}}
    ]).session(session)
    const paid=new Map(allocations.map(a=>[String(a._id),a.amount]))
    const rows=families.map(f=>{
      const key=String(f._id)
      const saved=snapshotsByFamily.get(key)
      const due=obligations({joined:month,rate:f.rate??undefined},month,site.rates as Rate[],
        saved?[{month,amount:saved.amount,exemption:saved.exemption??undefined}]:[])
      const row=balances(due,[{month,amount:paid.get(key)??0}])[0]
      return {...row,id:f.id,name:site.names&&f.consent?f.name:undefined}
    })
    return {site,rows}
  })
  const {families,Paid,Partial,Unpaid,Exempt,percent,expected,collected,pending}=summary(rows)
  const totals={families,Paid,Partial,Unpaid,Exempt,percent,...(site.amounts?{expected,collected,pending}:{})}
  if(req.path.endsWith('/summary')){res.json(totals);return}
  const q=query(req)
  const status=z.enum(['Paid','Partial','Unpaid','Exempt']).optional().parse(req.query.status)
  const visible=rows.filter(r=>(!status||r.status===status)&&[r.id,r.name].some(s=>s?.toLowerCase().includes(q)))
  res.json({totals,...page(req,visible.map(r=>({id:r.id,name:r.name,status:r.status,
    ...(site.amounts?{amount:r.amount,paid:r.paid,pending:r.pending}:{})})))})
})
const dummy=bcrypt.hashSync('unavailable',12)
api.post('/auth/login',rateLimit({windowMs:900000,limit:8,message:{error:'Try again later'}}),async(req,res)=>{
  const input=z.object({email:v.email,password:z.string().max(128)}).safeParse(req.body)
  const admin=input.success?await Admin.findOne({email:input.data.email}):null
  const validLength=input.success&&Buffer.byteLength(input.data.password)<=72
  const valid=await bcrypt.compare(validLength?input.data.password:'',admin?.hash??dummy)
  if(!admin||!valid||!validLength) throw new Failure('Invalid credentials',401)
  res.json({token:jwt.sign({version:admin.version},secret,{subject:String(admin._id),expiresIn:'30m',algorithm:'HS256'})})
})
api.use(async(req,res,next)=>{
  try{
    const payload=jwt.verify(req.get('Authorization')?.replace(/^Bearer /,'')||'',secret,{algorithms:['HS256']})
    if(typeof payload==='string'||!payload.sub) throw Error()
    if(typeof payload.version!=='number') throw Error()
    const admin=await Admin.findOne({_id:payload.sub,version:payload.version}).orFail()
    res.locals.admin=admin
    res.locals.actor=admin.email
    next()
  }catch{next(new Failure('Session expired',401))}
})
api.get('/auth/me',(_,res)=>res.json({email:res.locals.actor}))
api.post(['/auth/logout','/auth/change-password'],async(req,res)=>{
  const admin=res.locals.admin
  if(req.path.endsWith('password')){
    const data=z.object({old:z.string().max(72),password:v.password}).parse(req.body)
    if(!await bcrypt.compare(data.old,admin.hash)) throw new Failure('Invalid credentials',403)
    admin.hash=await bcrypt.hash(data.password,12)
  }
  admin.version=(admin.version??0)+1
  await admin.save()
  res.json({ok:true})
})
api.get('/families',async(req,res)=>{
  const q=query(req)
  const list=await Family.find().sort({id:1}).lean()
  const items=list.filter(f=>[f.id,f.head,f.name].some(s=>s?.toLowerCase().includes(q))&&
    (!req.query.status||req.query.status===(f.inactive&&f.inactive<=current()?'Inactive':'Active')))
  res.json(req.query.export==='1'?items:page(req,items))
})
api.post('/families',async(req,res)=>{
  const data=v.family.parse(req.body)
  res.status(201).json({id:await mongoose.connection.transaction(s=>addFamily(data,res.locals.actor,s))})
})
api.post('/families/import',async(req,res)=>{
  const {csv,confirm}=z.object({csv:z.string().max(100000),confirm:z.boolean()}).parse(req.body)
  let rows:Record<string,string>[]
  try{rows=parse(csv,{columns:true,skip_empty_lines:true,trim:true,bom:true})}catch{throw new Failure('Invalid CSV',400)}
  const data=z.array(v.family).min(1).max(100).parse(rows.map(r=>({
    ...r,rate:r.rate?Number(r.rate):undefined,consent:r.consent==='true',inactive:r.inactive||undefined
  })))
  if(confirm) await mongoose.connection.transaction(async s=>{
    for(const f of data) await addFamily(f,res.locals.actor,s)
  })
  res.json(data)
})
api.patch('/families/:id',async(req,res)=>{
  const data=v.family.parse(req.body)
  await mongoose.connection.transaction(async s=>{
    const f=await lock(v.id.parse(req.params.id),s)
    if(data.joined!==f.joined||data.rate!==(f.rate??undefined)) throw new Failure('Joining month and original rate are fixed')
    if(f.inactive&&data.inactive!==f.inactive) throw new Failure('Archive date is final')
    if(data.inactive&&!f.inactive){
      if(data.inactive<=current()) throw new Failure('Choose a future first inactive month')
      if(await MonthlyContribution.exists({family:f._id,month:{$gte:data.inactive}}).session(s)) throw new Failure('Future obligations exist')
    }
    f.set(data)
    await f.save({session:s})
    await audit(s,res.locals.actor,'Family updated',f.id!)
  })
  res.json({ok:true})
})
api.get('/families/:id',async(req,res)=>{
  const id=v.id.parse(req.params.id)
  const {records,history}=await read('2099-12',id)
  if(!records.length) throw new Failure('Unknown family',404)
  const f=records[0]
  const end=[current(),...history.flatMap(p=>p.allocations.map(a=>a.month!))].sort().at(-1)!
  res.json({...f,rows:f.rows.filter(r=>r.month<=end),history,totals:stats(records,current())})
})
api.post('/contributions/exempt',async(req,res)=>{
  const {id,month,reason}=z.object({id:v.id,month:v.month,reason:v.required}).parse(req.body)
  await mongoose.connection.transaction(async s=>{
    const f=await lock(id,s)
    const {records}=await ledger(month,s,id,true)
    const row=records[0].rows.find(r=>r.month===month)
    if(!row||row.paid||row.status==='Exempt') throw new Failure('Only unpaid obligations may be exempted')
    await MonthlyContribution.updateOne({family:f._id,month},{$set:{exemption:reason}},{session:s})
    await audit(s,res.locals.actor,'Exemption',id+' '+month,reason)
  })
  res.json({ok:true})
})
api.post('/contributions/reconcile',async(_,res)=>{
  await mongoose.connection.transaction(async s=>{
    await Family.updateMany({},{$inc:{revision:1}},{session:s})
    await ledger(current(),s,undefined,true)
    await audit(s,res.locals.actor,'Reconciliation',current())
  })
  res.json({ok:true})
})
api.post(['/payments','/payments/preview'],async(req,res)=>{
  res.json(await pay(v.payment.parse(req.body),res.locals.actor,req.path==='/payments'))
})
api.post('/payments/:receipt/reverse',async(req,res)=>{
  await reverse(v.required.parse(req.params.receipt),v.required.parse(req.body?.reason),res.locals.actor)
  res.json({ok:true})
})
api.get(['/payments','/dashboard','/reports','/contributions'],async(req,res)=>{
  const month=getMonth(req)
  const year=month.slice(0,4)
  const {records,history}=await read(year+'-12')
  const ids=new Map(records.map(f=>[String(f._id),f.id]))
  const payments=history.map(p=>({...p,id:ids.get(String(p.family))}))
  if(req.path==='/payments'){
    const from=v.date.optional().parse(req.query.from)
    const to=v.date.optional().parse(req.query.to)
    const items=payments.filter(p=>(!from||p.date!>=from)&&(!to||p.date!<=to)&&
      (!req.query.method||p.method===req.query.method)&&(!req.query.family||p.id===req.query.family)&&
      (!req.query.month||p.allocations.some(a=>a.month===month))&&
      (!req.query.year||p.allocations.some(a=>a.month?.startsWith(String(req.query.year)))))
    res.json(page(req,items));return
  }
  const active=payments.filter(p=>!p.reversal?.time)
  const series=[]
  let m=req.path==='/dashboard'?String(Number(year)-1)+month.slice(4):year+'-01'
  if(req.path==='/dashboard') m=next(m)
  for(let i=0;i<12;i++,m=next(m)){
    series.push({month:m,...stats(records,m),received:active.filter(p=>p.date?.startsWith(m)).reduce((s,p)=>s+p.amount,0)})
  }
  const families=records.map(f=>({id:f.id,head:f.head,...summary(f.rows.filter(r=>r.month<=month)),
    monthly:f.rows.find(r=>r.month===month),credit:f.credit}))
  const methods=['Cash','UPI','Bank Transfer','Other'].map(method=>({method,received:active.filter(p=>p.method===method&&p.date?.startsWith(month)).reduce((s,p)=>s+p.amount,0)}))
  res.json({totals:stats(records,month),series,families,methods,recent:payments.slice(0,5)})
})
api.get('/announcements',async(_,res)=>res.json(await Announcement.find().sort({publish:-1})))
api.post('/announcements',async(req,res)=>{
  const data=v.announcement.parse(req.body)
  const id=z.string().regex(/^[a-f\d]{24}$/).optional().parse(req.body.id)
  await mongoose.connection.transaction(async s=>{
    const item=id?await Announcement.findByIdAndUpdate(id,data,{session:s}).orFail():(await Announcement.create([data],{session:s}))[0]
    if(id&&!data.expiry) await Announcement.updateOne({_id:id},{$unset:{expiry:1}},{session:s})
    await audit(s,res.locals.actor,'Announcement saved',String(item._id))
  })
  res.json({ok:true})
})
api.get('/settings',async(_,res)=>res.json(await Settings.findById('site')))
api.post('/settings',async(req,res)=>{
  const {rate,...data}=v.settings.parse(req.body)
  await mongoose.connection.transaction(async s=>{
    const site=await Settings.findById('site').session(s).orFail()
    site.set(data)
    if(rate){
      await Family.updateMany({},{$inc:{revision:1}},{session:s})
      if(await MonthlyContribution.exists({month:{$gte:rate.month}}).session(s)) throw new Failure('Future obligations already saved')
      site.set('rates',[...site.rates.filter(r=>r.month!==rate.month),rate].sort((a,b)=>a.month!.localeCompare(b.month!)))
    }
    await site.save({session:s})
    await audit(s,res.locals.actor,'Settings updated',rate?.month??'site')
  })
  res.json({ok:true})
})
api.get('/audit',async(req,res)=>res.json(page(req,await AuditLog.find().sort({createdAt:-1}).lean())))
app.use((_,res)=>res.status(404).json({error:'Not found'}))
app.use((err:unknown,_req:Request,res:Response,_next:NextFunction)=>{
  if(err instanceof Failure) res.status(err.status).json({error:err.message})
  else if(err instanceof z.ZodError) res.status(400).json({error:'Check fields: '+err.issues.map(i=>i.path.join('.')).join(', ')})
  else if(err instanceof mongoose.Error.DocumentNotFoundError) res.status(404).json({error:'Record missing'})
  else if(err instanceof SyntaxError) res.status(400).json({error:'Invalid request'})
  else if((err as {code?:number}).code===11000) res.status(409).json({error:'Duplicate record'})
  else if((err as {status?:number}).status===413) res.status(413).json({error:'Request too large'})
  else res.status(500).json({error:'Request failed'})
})
export default app
