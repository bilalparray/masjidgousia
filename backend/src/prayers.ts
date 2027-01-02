import {Schema,model} from 'mongoose'
import {z} from 'zod'

const time=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const pair=z.object({azaan:time,jamaat:time}).refine(p=>p.jamaat>=p.azaan,{
  message:'Jamaat must be at or after Azaan',path:['jamaat']
})
export const schedule=z.object({
  effectiveFrom:z.iso.date(),
  fajr:pair,dhuhr:pair,asr:pair,maghrib:pair,isha:pair
})
const times=new Schema({
  azaan:{type:String,required:true},jamaat:{type:String,required:true}
},{_id:false})
const prayer={type:times,required:true}
export const PrayerSchedule=model('PrayerSchedule',new Schema({
  effectiveFrom:{type:String,required:true,unique:true},
  timezone:{type:String,default:'Asia/Kolkata'},
  fajr:prayer,dhuhr:prayer,asr:prayer,maghrib:prayer,isha:prayer,
  updatedBy:{type:Schema.Types.ObjectId,ref:'Admin',required:true}
},{timestamps:true}))

export async function scheduleFor(day:string){
  const result=await PrayerSchedule.findOne({effectiveFrom:{$lte:day}})
    .sort({effectiveFrom:-1}).select('effectiveFrom fajr dhuhr asr maghrib isha -_id').lean()
  return result?schedule.parse(result):null
}
export function dailyPrayers(data:z.infer<typeof schedule>){
  const names=['fajr','dhuhr','asr','maghrib','isha'] as const
  return names.map(name=>({name,...data[name]}))
}
export function nextJamaat(prayers:ReturnType<typeof dailyPrayers>,time:string){
  return prayers.filter(p=>p.jamaat>=time).sort((a,b)=>a.jamaat.localeCompare(b.jamaat))[0]
}
export async function publicTimings(now:Date){
  const local=new Intl.DateTimeFormat('sv-SE',{
    timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  }).format(now)
  const day=local.slice(0,10)
  const data=await scheduleFor(day)
  const prayers=data?dailyPrayers(data):[]
  const upcoming=nextJamaat(prayers,local.slice(-5))
  if(upcoming)return {day,prayers,next:{...upcoming,tomorrow:false}}
  const tomorrow=new Date(Date.parse(day)+86400000).toISOString().slice(0,10)
  const following=await scheduleFor(tomorrow)
  return {day,prayers,next:following?{name:'fajr',...following.fajr,tomorrow:true}:null}
}
