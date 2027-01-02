import mongoose,{type ClientSession} from 'mongoose'
import {createHash,randomUUID} from 'node:crypto'
import {Family,Settings,Payment,PaymentAllocation,MonthlyContribution,AuditLog,Counter} from './models.ts'
import {balances,obligations,allocate,current,summary,next,type Rate} from './ledger.ts'
import type {family,payment} from './validation.ts'
import type {z} from 'zod'
export class Failure extends Error{
  readonly status:number
  constructor(message:string,status=409){
    super(message)
    this.status=status
  }
}
export async function audit(session:ClientSession,actor:string,action:string,target:string,reason=''){
  await AuditLog.create([{actor,action,target,reason}],{session})
}
export function familyId(head:string,phone:string){
  return (head+phone).replace(/\s/g,'')
}
export async function addFamily(data:z.infer<typeof family>,actor:string,session:ClientSession){
  const counter=await Counter.findOneAndUpdate({_id:'family'},{$inc:{value:1}},{upsert:true,new:true,session}).orFail()
  const publicId='GM-'+String(counter.value).padStart(4,'0')
  const id=data.phone?familyId(data.head,data.phone):publicId
  await Family.create([{...data,id,publicId}],{session})
  await audit(session,actor,'Family created',id)
  return id
}
export async function lock(id:string,session:ClientSession){
  const f=await Family.findOneAndUpdate({id},{$inc:{revision:1}},{session,new:true})
  if(!f) throw new Failure('Family not found',404)
  return f
}
export async function ledger(end:string,session:ClientSession,id?:string,save=false){
  const families=await Family.find(id?{id}:{}).sort({id:1}).session(session).lean()
  const site=await Settings.findById('site').session(session).lean().orFail()
  if(id&&!families.length)throw new Failure('Family not found',404)
  const filter=id?{family:families[0]._id}:{}
  const stored=await MonthlyContribution.find(filter).session(session).lean()
  const payments=await Payment.find(filter).sort({date:-1,createdAt:-1}).session(session).lean()
  const allocations=await PaymentAllocation.find(filter).session(session).lean()
  const byPayment=new Map<string,typeof allocations>()
  for(const a of allocations){
    const key=String(a.payment)
    if(!byPayment.has(key)) byPayment.set(key,[])
    byPayment.get(key)!.push(a)
  }
  const history=payments.map(p=>({...p,allocations:byPayment.get(String(p._id))??[]}))
  const active=history.filter(p=>!p.reversal?.time)
  const records=families.map(f=>{
    const belongs=(a:{family:unknown})=>String(a.family)===String(f._id)
    const saved=stored.filter(belongs).map(d=>({month:d.month,amount:d.amount,exemption:d.exemption??undefined}))
    const due=obligations({joined:f.joined!,inactive:f.inactive??undefined,rate:f.rate??undefined,rates:f.rates as Rate[]},end,site.rates as Rate[],saved)
    const rows=balances(due,active.filter(belongs).flatMap(p=>p.allocations.map(a=>({month:a.month,amount:a.amount}))))
    return {...f,rows,credit:active.filter(belongs).reduce((s,p)=>s+p.credit,0)}
  })
  if(save){
    const ops=records.flatMap(f=>f.rows.map(r=>({
      updateOne:{filter:{family:f._id,month:r.month},update:{$setOnInsert:{amount:r.amount}},upsert:true}
    })))
    if(ops.length) await MonthlyContribution.bulkWrite(ops,{session})
  }
  return {site,records,history}
}
export async function pay(input:z.infer<typeof payment>,actor:string,commit:boolean){
  return mongoose.connection.transaction(async session=>{
    const f=commit?await lock(input.family,session):await Family.findOne({id:input.family}).session(session).orFail()
    if(commit){
      const existing=await Payment.findOne({key:input.key}).session(session)
      if(existing){
        if(String(existing.family)!==String(f._id)||existing.amount!==input.amount) throw new Failure('Key already used')
        return {receipt:existing.receipt}
      }
    }
    let end=[current(),...input.months].sort().at(-1)!
    if(!input.months.length) for(let i=0;i<120&&end<'2099-12';i++) end=next(end)
    const {records}=await ledger(end,session,input.family)
    const rows=records[0].rows
    if(input.months.some(m=>!rows.some(r=>r.month===m))) throw new Failure('Month outside membership')
    const plan=allocate(rows,input.amount,input.months)
    const preview=createHash('sha256').update(JSON.stringify([input.family,input.amount,input.date,input.method,input.months,plan])).digest('hex')
    if(!commit){
      const allocations=plan.allocations.map(a=>({
        ...a,complete:rows.find(r=>r.month===a.month)?.pending===a.amount
      }))
      return {...plan,allocations,preview}
    }
    if(input.preview!==preview) throw new Failure('Allocation changed. Preview again.')
    const through=[current(),...plan.allocations.map(a=>a.month)].sort().at(-1)!
    const snapshots=rows.filter(r=>r.month<=through).map(r=>({
      updateOne:{filter:{family:f._id,month:r.month},update:{$setOnInsert:{amount:r.amount}},upsert:true}
    }))
    if(snapshots.length) await MonthlyContribution.bulkWrite(snapshots,{session})
    const receipt='GM-'+randomUUID()
    const [p]=await Payment.create([{...input,family:f._id,actor,receipt,credit:plan.credit}],{session})
    await PaymentAllocation.insertMany(plan.allocations.map(a=>({...a,payment:p._id,family:f._id})),{session})
    await audit(session,actor,'Payment',receipt)
    return {receipt}
  })
}
export async function reverse(receipt:string,reason:string,actor:string){
  await mongoose.connection.transaction(async session=>{
    const p=await Payment.findOne({receipt}).session(session).orFail()
    await Family.updateOne({_id:p.family},{$inc:{revision:1}},{session})
    if(p.reversal?.time) throw new Failure('Already reversed')
    p.reversal={actor,reason,time:new Date()}
    await p.save({session})
    await audit(session,actor,'Reversal',receipt,reason)
  })
}
export function stats(records:Awaited<ReturnType<typeof ledger>>['records'],month:string){
  const rows=records.flatMap(f=>f.rows)
  const previous=summary(rows.filter(r=>r.month<month)).pending
  const monthly=summary(rows.filter(r=>r.month===month))
  return {...monthly,previous,total:previous+monthly.pending}
}
