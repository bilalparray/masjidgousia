import {useState,type FormEvent} from 'react'
import {Link,useNavigate,useLocation} from 'react-router-dom'
import {useQueryClient} from '@tanstack/react-query'
import {MoonStar,LogOut,UserPlus,Settings as SettingsIcon,Search,X,ChevronLeft,ChevronRight,CalendarDays,Wallet} from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import {toast} from 'sonner'
import {PrayerEditor} from './prayers'
import {api,session,returnToLogin,useData,useAction,useSearch,Loading,Money,Confirm,Pager,type Page,type Site,type Row} from './shared'
function fields(e:FormEvent<HTMLFormElement>){
  e.preventDefault()
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<string,string>
}
function input(label:string,name:string,value='',type='text',required=false,disabled=false){
  return <label key={name}>{label}<input name={name} type={type} defaultValue={value} required={required} disabled={disabled} min={type==='number'?0.01:undefined} step={type==='number'?0.01:undefined}/></label>
}
function check(label:string,name:string,value=false){
  return <label className="flex items-center gap-2"><input type="checkbox" name={name} defaultChecked={value}/>{label}</label>
}

function Settings(){
  const result=useData<Site>('/settings')
  const {busy,run}=useAction()
  const s=result.data
  if(!s)return <Loading error={result.error} retry={result.refetch}/>
  return <><form className="panel" onSubmit={e=>{
    const data=fields(e)
    run(async()=>{
      await api('/settings',{...s,...data,description:s.description??'',address:s.address??'',contact:s.contact??'',image:s.image??'',branding:s.branding??'',enabled:!!data.enabled,amounts:!!data.amounts,
        rate:data.amount?{amount:Math.round(+data.amount*100),month:data.month}:undefined})
      toast.success('Settings saved')
    })
  }}><div className="fields">{input('Masjid name','name',s.name,'text',true)}
    {check('Enable public dashboard','enabled',s.enabled)}{check('Display amounts','amounts',s.amounts)}</div>
    <h3>Monthly rates</h3>{s.rates.map(r=><p key={r.month}>{r.month} · {Money(r.amount,s.currency)}</p>)}
    <div className="fields">{input('New default amount','amount','','number')}{input('Effective month','month','','month')}</div>
    <button disabled={busy}>Save settings</button></form>
    <form className="panel" onSubmit={e=>{
      const data=fields(e)
      run(async()=>{await api('/auth/change-password',data);session('');returnToLogin()})
    }}><h3>Change password</h3>{input('Current password','old','','password',true)}{input('New password (8+ characters, max 72 bytes)','password','','password',true)}<button disabled={busy}>Change password</button></form></>
}
type Member=Row&{id:string;phone:string;publicId:string;protected:boolean;inactive?:string}
function FamilyActions({member:f}:{member:Member}){
  const [open,setOpen]=useState(false)
  const {busy,run}=useAction()
  const path='/families/'+encodeURIComponent(f.id)
  return <div className="family-actions">
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild><button className="secondary" disabled={busy}>Edit</button></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/40 z-40"/>
        <Dialog.Content className="panel payment-dialog">
          <Dialog.Title>Edit family</Dialog.Title>
          <Dialog.Description>Update the family head’s name and phone number.</Dialog.Description>
          <form onSubmit={e=>{
            const data=fields(e)
            run(async()=>{
              await api(path+'/contact',data,'PATCH')
              setOpen(false)
              toast.success('Family updated')
            })
          }}>
            {input('Head of family','head',f.head,'text',true)}
            {input('Phone number','phone',f.phone,'tel',true)}
            <div className="flex gap-2"><Dialog.Close asChild><button type="button" className="secondary">Cancel</button></Dialog.Close>
              <button disabled={busy}>Save changes</button></div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    {f.inactive?<small>Inactive from {f.inactive}</small>:!busy&&<Confirm title={f.protected?'Archive':'Delete'} confirm={()=>run(async()=>{
      if(f.protected){
        const result=await api<{inactive:string}>(path+'/archive',{})
        toast.success('Family inactive from '+result.inactive)
      }else{
        await api(path,{},'DELETE')
        toast.success('Family deleted')
      }
    })}>{f.protected?'Archive '+f.head+' after the current month or last saved obligation, whichever is later? Payment history will be kept.':'Permanently delete '+f.head+' and their unpaid obligations?'}</Confirm>}
  </div>
}
type Plan={preview:string;credit:number;allocations:{month:string;amount:number;complete:boolean}[]}
function paymentFor(family:string,amount:number,months:string[]){
  return {family,amount,months,date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date()),method:'Other',key:crypto.randomUUID()}
}
function RecordPayment({member,currency}:{member:Member;currency:string}){
  const [open,setOpen]=useState(false)
  const [amount,setAmount]=useState('')
  const [preview,setPreview]=useState<{plan:Plan;payment:ReturnType<typeof paymentFor>}>()
  const {busy,run}=useAction()
  const complete=preview?.plan.allocations.filter(a=>a.complete).length??0
  function close(){
    setOpen(false);setAmount('');setPreview(undefined)
  }
  return <Dialog.Root open={open} onOpenChange={next=>{if(!busy){if(next)setOpen(true);else close()}}}>
    <Dialog.Trigger asChild><button className="secondary">Record payment</button></Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 bg-black/40 z-40"/>
      <Dialog.Content className="panel payment-dialog">
        <Dialog.Title>Record payment</Dialog.Title>
        <Dialog.Description>{member.head} · {member.publicId}</Dialog.Description>
        <form onSubmit={e=>{
          e.preventDefault()
          run(async()=>{
            if(preview){
              await api('/payments',{...preview.payment,preview:preview.plan.preview})
              toast.success('Payment recorded for '+member.head)
              close()
            }else{
              const payment=paymentFor(member.id,Math.round(Number(amount)*100),[])
              const plan=await api<Plan>('/payments/preview',payment)
              setPreview({plan,payment})
            }
          })
        }}>
          <label>Amount received ({currency})<input type="number" inputMode="decimal" required min="0.01" step="0.01" value={amount} disabled={busy} onChange={e=>{setAmount(e.target.value);setPreview(undefined)}}/></label>
          {preview&&<div className="allocation-preview" aria-live="polite">
            <strong>{complete} {complete===1?'month':'months'} fully paid</strong>
            {preview.plan.allocations.map(a=><div key={a.month}><span>{a.month} · {a.complete?'Paid':'Partial'}</span><b>{Money(a.amount,currency)}</b></div>)}
            {preview.plan.credit>0&&<div>Unapplied credit <b>{Money(preview.plan.credit,currency)}</b></div>}
          </div>}
          <div className="flex gap-2 flex-wrap"><button type="button" className="secondary" disabled={busy} onClick={close}>Cancel</button><button disabled={busy}>{busy?'Please wait…':preview?'Confirm payment':'Calculate months'}</button></div>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
const filters=['All','Paid','Pending'] as const
function shiftMonth(month:string,step:number){
  const [year,index]=month.split('-').map(Number)
  return new Date(Date.UTC(year,index-1+step,1)).toISOString().slice(0,7)
}
function MonthlyList({site}:{site:Site}){
  const [month,setMonth]=useState(site.current)
  const {search,set:setSearch,q}=useSearch()
  const [page,setPage]=useState(1)
  const [status,setStatus]=useState<typeof filters[number]>('All')
  const [adding,setAdding]=useState(false)
  const {busy,run}=useAction()
  const result=useData<Page<Member>&{counts:Record<typeof filters[number],number>}>('/monthly?'+new URLSearchParams({month,q,status,page:String(page)}))
  const counts=result.data?.counts??{All:0,Paid:0,Pending:0}
  const filtered=result.data?.items??[]
  function changeMonth(value:string){setMonth(value);setPage(1)}
  function changeSearch(value:string){setSearch(value);setPage(1)}
  function changeStatus(value:typeof filters[number]){setStatus(value);setPage(1)}
  const label=new Date(month+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'})
  function markPaid(f:Member){
    run(async()=>{
      const payment=paymentFor(f.id,f.pending,[month])
      const plan=await api<{preview:string;credit:number;allocations:{month:string;amount:number}[]}>('/payments/preview',payment)
      if(plan.credit||plan.allocations.length!==1||plan.allocations[0].amount!==f.pending)throw Error('Balance changed. Refresh the list.')
      await api('/payments',{...payment,preview:plan.preview})
      toast.success(f.head+' marked paid for '+label)
    })
  }
  return <>
    <div className="admin-heading"><div><h1>Monthly payments</h1><p>{result.data?counts.Paid+' of '+counts.All+' families paid in '+label:label}</p></div><button onClick={()=>setAdding(!adding)} aria-expanded={adding}><UserPlus size={18}/>{adding?'Close':'Add family'}</button></div>
    {adding&&<form className="panel" onSubmit={e=>{
      const data=fields(e)
      run(async()=>{
        await api('/families',{head:data.head,phone:data.phone})
        setAdding(false);changeMonth(site.current);changeSearch('');changeStatus('All')
        toast.success('Family added')
      })
    }}><div className="fields">{input('Head of family','head','','text',true)}{input('Phone number','phone','','tel',true)}</div><button disabled={busy}>Save family</button></form>}
    <div className="list-panel">
      <div className="list-tools">
        <div className="family-search"><Search aria-hidden="true" size={20}/><input type="search" aria-label="Search families" placeholder="Search by name or phone number" value={search} onChange={e=>changeSearch(e.target.value)}/>
          {search&&<button aria-label="Clear search" onClick={()=>changeSearch('')}><X size={18}/></button>}</div>
        <div className="month-picker">
          <button aria-label="Previous month" disabled={month==='2000-01'} onClick={()=>changeMonth(shiftMonth(month,-1))}><ChevronLeft size={18}/></button>
          <label><CalendarDays size={18}/><input type="month" aria-label="Payment month" min="2000-01" max="2099-12" value={month} onChange={e=>changeMonth(e.target.value||site.current)}/></label>
          <button aria-label="Next month" disabled={month==='2099-12'} onClick={()=>changeMonth(shiftMonth(month,1))}><ChevronRight size={18}/></button>
        </div>
      </div>
      <div className="list-filters"><div role="group" aria-label="Payment status">{filters.map(item=><button key={item} aria-pressed={status===item} onClick={()=>changeStatus(item)}>{item}<b>{counts[item]}</b></button>)}</div>
      </div>
      {result.data?<div className="member-list">
        <table aria-label="Monthly family payments"><thead><tr><th>Family</th><th>Monthly amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        {filtered.map(f=><tr key={f.id}>
          <td className="member-info"><strong>{f.head}</strong><small>{f.publicId}</small><FamilyActions member={f}/></td>
          <td className="member-amount"><b>{Money(f.amount,site.currency)}</b>{f.status==='Partial'&&<small>{Money(f.pending,site.currency)} left</small>}</td>
          <td><span className={f.status}>{f.status}</span></td>
          <td><div className="row-action">
            {f.pending>0&&(busy?<button disabled>Saving…</button>:<Confirm title="Mark paid" confirm={()=>markPaid(f)}>Record {Money(f.pending,site.currency)} for {f.head} for {label}?</Confirm>)}
            <RecordPayment member={f} currency={site.currency}/>
          </div></td>
        </tr>)}</tbody></table>
        {!filtered.length&&<div className="list-empty"><Search size={25}/><strong>{counts.All?'No matching families':'No families for this month'}</strong>
          {counts.All>0&&<button className="secondary" onClick={()=>{changeSearch('');changeStatus('All')}}>Clear filters</button>}</div>}
        <Pager page={result.data.page} pageSize={result.data.pageSize} total={result.data.total} set={setPage}/>
      </div>:<Loading error={result.error} retry={result.refetch}/>}
    </div>
  </>
}
export default function Admin({site}:{site:Site}){
  const client=useQueryClient()
  const navigate=useNavigate()
  const settings=useLocation().pathname.endsWith('/settings')
  const prayers=useLocation().pathname.endsWith('/nimaz')
  return <div className="simple-admin"><header>
    <Link className="brand" to="/"><MoonStar/>{site.name}</Link>
    <div className="admin-nav">
      <button aria-current={!settings&&!prayers?'page':undefined} onClick={()=>navigate('/admin')}><Wallet size={18}/>Payments</button>
      <button aria-current={prayers?'page':undefined} onClick={()=>navigate('/admin/nimaz')}><CalendarDays size={18}/>Nimaz timings</button>
      <button aria-current={settings?'page':undefined} onClick={()=>navigate('/admin/settings')}><SettingsIcon size={18}/>Settings</button>
      <button onClick={async()=>{try{await api('/auth/logout',{})}finally{session('');client.clear();returnToLogin()}}}><LogOut size={18}/>Logout</button>
    </div>
  </header><section>{prayers?<PrayerEditor/>:settings?<><h1>Settings</h1><Settings/></>:<MonthlyList site={site}/>}</section></div>
}
