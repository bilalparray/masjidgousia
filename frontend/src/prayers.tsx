import {useState} from 'react'
import {toast} from 'sonner'
import {Clock} from 'lucide-react'
import {api,base,Loading,useAction,useData} from './shared'
import './prayers.css'

const names=['fajr','dhuhr','asr','maghrib','isha'] as const
type Name=typeof names[number]
type Times={azaan:string;jamaat:string}
type Schedule=Record<Name,Times>&{effectiveFrom:string}
const dateLabel=(day:string)=>new Date(day+'T00:00:00Z').toLocaleDateString('en-IN',{
  weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'
})
function clock(value:string){
  const [hour,minute]=value.split(':')
  return (Number(hour)%12||12)+':'+minute+(Number(hour)<12?' AM':' PM')
}
export function PublicPrayers(){
  type Prayer=Times&{name:Name}
  const result=useData<{day:string;prayers:Prayer[];next:(Prayer&{tomorrow:boolean})|null}>('/public/prayers',!!base,60000)
  const next=result.data?.next
  return <section id="nimaz" className="prayer-section">
    <div className="prayer-heading"><Clock size={25}/><h2>Gousia Masjid Nimaz timings</h2></div>
    {!base?<p>Timings will be available once the service is connected.</p>:!result.data?
      <Loading error={result.error} retry={result.refetch}/>:<>
      <p>{dateLabel(result.data.day)} · Asia/Kolkata</p>
      {next&&<div className="next-jamaat" aria-live="polite">
        <div><small>Next Jamaat · {next.tomorrow?'Tomorrow':'Today'}</small><strong>{next.name}</strong></div>
        <b>{clock(next.jamaat)}</b>
      </div>}
      {result.data.prayers.length?<div className="prayer-table"><table>
        <thead><tr><th>Prayer</th><th>Azaan</th><th>Jamaat</th></tr></thead>
        <tbody>{result.data.prayers.map(p=><tr key={p.name} className={!next?.tomorrow&&next?.name===p.name?'upcoming':''}>
          <th scope="row">{p.name}</th><td>{clock(p.azaan)}</td><td>{clock(p.jamaat)}</td>
        </tr>)}</tbody>
      </table></div>:<p>No timings have been published yet.</p>}
    </>}
  </section>
}
export function PrayerEditor(){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date())
  const [day,setDay]=useState(today)
  const result=useData<{data:Schedule|null;upcoming:string[]}>('/prayers?day='+day)
  const {busy,run}=useAction()
  const existing=result.data?.data
  return <div className="prayer-editor">
    <h1>Nimaz timings</h1>
    <div className="prayer-controls">
      <label>Effective from<input type="date" value={day} min={today} disabled={busy}
        onChange={e=>setDay(e.target.value||today)}/></label>
      {!!result.data?.upcoming.length&&<label>Scheduled changes<select value={day} disabled={busy} onChange={e=>setDay(e.target.value)}>
        <option value={today}>Today</option>
        {result.data.upcoming.map(d=><option key={d} value={d}>{dateLabel(d)}</option>)}
      </select></label>}
    </div>
    {!result.data?<Loading error={result.error} retry={result.refetch}/>:<form className="panel" key={day} onSubmit={event=>{
      event.preventDefault()
      const fields=new FormData(event.currentTarget)
      const times=Object.fromEntries(names.map(name=>[name,{
        azaan:String(fields.get(name+'-azaan')),jamaat:String(fields.get(name+'-jamaat'))
      }]))
      run(async()=>{
        const invalid=names.find(name=>times[name].jamaat<times[name].azaan)
        if(invalid)throw Error('Jamaat must be at or after Azaan for '+invalid)
        await api('/prayers',{effectiveFrom:day,...times})
        toast.success('Timings saved for '+dateLabel(day))
      })
    }}>
      <p>{existing?.effectiveFrom===day?'Editing the schedule for this date.':existing?'Times copied from the schedule effective '+dateLabel(existing.effectiveFrom)+'.':'Enter the first schedule.'}</p>
      <fieldset disabled={busy}>
        {names.map(name=><div className="prayer-entry" key={name}>
          <strong>{name}</strong>
          {(['azaan','jamaat'] as const).map(field=><label key={field}>{field}
            <input type="time" name={name+'-'+field} aria-label={name+' '+field} required defaultValue={existing?.[name][field]}/>
          </label>)}
        </div>)}
      </fieldset>
      <button disabled={busy}>{busy?'Saving…':'Save timings'}</button>
    </form>}
  </div>
}
