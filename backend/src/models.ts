import mongoose,{Schema} from 'mongoose'
import {setServers} from 'node:dns'
const ref=(name:string)=>({type:Schema.Types.ObjectId,ref:name,required:true,index:true})
const money={type:Number,min:0,validate:Number.isSafeInteger,required:true}
const opts={timestamps:true,versionKey:false} as const
const monthly=new Schema({family:ref('Family'),month:{type:String,index:true,required:true},amount:money,exemption:String},opts)
monthly.index({family:1,month:1},{unique:true})
const payment=new Schema({
  family:ref('Family'),receipt:{type:String,unique:true},key:{type:String,unique:true},
  amount:money,credit:money,date:{type:String,index:true},method:String,reference:String,notes:String,
  actor:String,reversal:{reason:String,actor:String,time:Date}
},opts)
export const Admin=mongoose.model('Admin',new Schema({email:{type:String,unique:true},hash:String,version:{type:Number,default:0}},opts))
export const Family=mongoose.model('Family',new Schema({
  id:{type:String,unique:true},publicId:{type:String,unique:true,sparse:true},head:String,name:String,consent:Boolean,phone:String,address:String,
  notes:String,joined:String,inactive:String,rate:Number,rates:[{month:String,amount:Number,_id:false}],revision:{type:Number,default:0}
},opts))
export const Counter=mongoose.model('Counter',new Schema({_id:String,value:Number}))
export const MonthlyContribution=mongoose.model('MonthlyContribution',monthly)
export const Payment=mongoose.model('Payment',payment)
export const PaymentAllocation=mongoose.model('PaymentAllocation',new Schema({
  family:ref('Family'),payment:ref('Payment'),month:{type:String,index:true,required:true},amount:money
},opts))
export const Announcement=mongoose.model('Announcement',new Schema({
  title:String,description:String,category:String,publish:String,expiry:String,published:Boolean,archived:Boolean
},opts))
export const Settings=mongoose.model('Settings',new Schema({
  _id:String,name:String,description:String,address:String,contact:String,image:String,branding:String,
  currency:String,names:Boolean,amounts:Boolean,enabled:Boolean,rates:[{month:String,amount:Number,_id:false}]
},opts))
export const AuditLog=mongoose.model('AuditLog',new Schema({actor:String,action:String,target:String,reason:String},opts))
export async function connect(){
  if(!process.env.MONGODB_URI) throw Error('Missing database configuration')
  if(process.env.ATLAS_DNS_SERVER) setServers([process.env.ATLAS_DNS_SERVER])
  await mongoose.connect(process.env.MONGODB_URI,{maxPoolSize:8,serverSelectionTimeoutMS:15000})
  console.log('Connected. Checking collections and indexes…')
  await Promise.all(Object.values(mongoose.models).map(model=>model.init()))
  await Settings.updateOne({_id:'site'},{$setOnInsert:{
    name:'Gousia Masjid Shareef',currency:'INR',enabled:true,amounts:true,names:false,rates:[{month:'2000-01',amount:20000}]
  }},{upsert:true})
}
