import test from 'node:test'
import assert from 'node:assert/strict'
import {dailyPrayers,schedule,publicTimings,PrayerSchedule} from './prayers.ts'
const pair={azaan:'05:00',jamaat:'05:30'}
const data={effectiveFrom:'2027-01-01',fajr:pair,dhuhr:pair,asr:pair,maghrib:pair,isha:pair}
test('Kolkata time selects the next Jamaat and uses tomorrow’s new Fajr after Isha',async t=>{
  const later={...data,effectiveFrom:'2027-01-02',fajr:{azaan:'05:30',jamaat:'06:00'}}
  const current={...data,dhuhr:{azaan:'13:00',jamaat:'13:30'},isha:{azaan:'20:00',jamaat:'20:30'}}
  t.mock.method(PrayerSchedule,'findOne',(filter:{effectiveFrom:{$lte:string}})=>({
    sort(){return this},select(){return this},lean(){return filter.effectiveFrom.$lte===later.effectiveFrom?later:current}
  }))
  const midday=await publicTimings(new Date('2027-01-01T08:00:00Z'))
  assert.equal(midday.next?.name,'dhuhr')
  const night=await publicTimings(new Date('2027-01-01T15:01:00Z'))
  assert.deepEqual(night.next,{name:'fajr',...later.fajr,tomorrow:true})
})
test('Friday includes Dhuhr and ignores legacy Jummah times',()=>{
  const daily=dailyPrayers(schedule.parse(data))
  assert.deepEqual(daily.map(p=>p.name),['fajr','dhuhr','asr','maghrib','isha'])
  assert.deepEqual(dailyPrayers(schedule.parse({...data,jummah:pair})),daily)
})
test('Reject invalid dates, incomplete times and Jamaat before Azaan',()=>{
  assert.throws(()=>schedule.parse({...data,effectiveFrom:'2027-02-30'}))
  assert.throws(()=>schedule.parse({...data,fajr:{azaan:'24:00',jamaat:'24:01'}}))
  assert.throws(()=>schedule.parse({...data,fajr:{azaan:'05:00'}}))
  assert.throws(()=>schedule.parse({...data,fajr:{azaan:'05:00',jamaat:'04:59'}}))
})
