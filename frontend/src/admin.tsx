import {useState,type FormEvent} from 'react'
import {Link,NavLink,useLocation,useNavigate} from 'react-router-dom'
import {useQueryClient} from '@tanstack/react-query'
import {Menu,MoonStar} from 'lucide-react'
import {toast} from 'sonner'
import {BarChart,Bar,LineChart,Line,PieChart,Pie,ResponsiveContainer,Tooltip,XAxis,YAxis,Legend} from 'recharts'
import {api,session,returnToLogin,useData,useAction,useSearch,Loading,Overview,Rows,Pager,Money,Confirm,csv,type Site,type Notice,type Row,type Page,type Totals} from './shared'

const navigation={
  dashboard:'Dashboard',families:'Families',record:'Record Payment',payments:'Payment History',
  contributions:'Monthly Contributions',outstanding:'Outstanding Balances',reports:'Reports',
  announcements:'Announcements',settings:'Settings',audit:'Audit Logs'
}
const methods=['Cash','UPI','Bank Transfer','Other']
type Family={id:string;head:string;name:string;phone:string;address:string;notes:string;joined:string;inactive?:string;rate?:number;consent:boolean;createdAt:string;updatedAt:string}
type Allocation={month:string;amount:number}
type Payment={id:string;receipt:string;date:string;amount:number;method:string;actor:string;credit:number;reference:string;notes:string;allocations:Allocation[];reversal?:{reason:string;actor:string;time:string}}
type Profile=Family&{rows:Row[];history:Payment[];credit:number;totals:Totals}
type Report={totals:Totals;series:(Totals&{month:string;received:number})[];families:(Totals&{id:string;head:string;monthly?:Row;credit:number})[];methods:{method:string;received:number}[];recent:Payment[]}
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
function Table({headers,rows}:{headers:string[];rows:React.ReactNode[][]}){
  return <div className="table"><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j} data-label={headers[j]}>{cell}</td>)}</tr>)}</tbody></table>
    {!rows.length&&<p>No records found.</p>}</div>
}
function FamilyForm({f,site}:{f?:Family;site:Site}){
  const {run,busy}=useAction()
  const navigate=useNavigate()
  return <form className="panel" onSubmit={e=>{
    const data=fields(e)
    run(async()=>{
      const body={...data,joined:f?.joined??data.joined,rate:f?.rate??(data.rate?Math.round(+data.rate*100):undefined),consent:!!data.consent,inactive:f?.inactive}
      const result=await api<{id:string}>('/families'+(f?'/'+f.id:''),body,f?'PATCH':'POST')
      toast.success('Family saved')
      navigate('/admin/families/'+(f?.id??result.id))
    })
  }}><h3>{f?'Edit family':'Add family'}</h3><div className="fields">
    {input('Head of family','head',f?.head,'text',true)}{input('Public display name','name',f?.name)}
    {input('Private phone','phone',f?.phone)}{input('Private address','address',f?.address)}
    {input('Joining month','joined',f?.joined??site.current,'month',true,!!f)}
    {input('Fixed monthly rate (optional)','rate',f?.rate?String(f.rate/100):'','number',false,!!f)}
    {check('Family consents to public name display','consent',f?.consent)}
    <label>Internal notes<textarea name="notes" defaultValue={f?.notes}/></label>
    </div><button disabled={busy}>Save family</button></form>
}
function Families({site}:{site:Site}){
  const [page,setPage]=useState(1)
  const [status,setStatus]=useState('')
  const search=useSearch()
  const path='/families?'+new URLSearchParams({q:search.q,status})
  const result=useData<Page<Family>>(path+'&page='+page)
  const [preview,setPreview]=useState<Family[]>([])
  const [file,setFile]=useState('')
  const {run,busy}=useAction()
  return <><details><summary>Add family</summary><FamilyForm site={site}/></details>
    <details className="panel"><summary>Import CSV</summary><p>Headers include head, joined, name, phone, address, notes, consent, rate (paise), inactive. Use YYYY-MM and true or false. Maximum 100 rows.</p>
      <input aria-label="Family CSV" type="file" accept=".csv" disabled={busy} onChange={e=>{
        const selected=e.target.files?.[0]
        setPreview([])
        if(selected)run(async()=>{
          const content=await selected.text()
          setFile(content)
          setPreview(await api<Family[]>('/families/import',{csv:content,confirm:false}))
        })
      }}/>
      {preview.length>0&&<><Table headers={['Head','Joined','Name','Phone','Rate']} rows={preview.map(f=>[f.head,f.joined,f.name,f.phone,f.rate])}/>
        <button disabled={busy} onClick={()=>run(async()=>{await api('/families/import',{csv:file,confirm:true});setPreview([]);toast.success('Imported')})}>Import {preview.length} families</button></>}
    </details>
    <div className="filters"><label>Search<input value={search.search} onChange={e=>{search.set(e.target.value);setPage(1)}}/></label>
    <label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">All</option><option>Active</option><option>Inactive</option></select></label>
    <button onClick={()=>run(async()=>csv('families',(await api<Family[]>(path+'&export=1')).map(f=>({
      id:f.id,head:f.head,joined:f.joined,name:f.name,phone:f.phone,address:f.address,notes:f.notes,consent:f.consent,rate:f.rate,inactive:f.inactive
    }))))}>Export CSV</button></div>
    {result.data?<><Table headers={['Family','Head','Joined','Status']} rows={result.data.items.map(f=>[
      <Link to={'/admin/families/'+f.id}>{f.id}</Link>,f.head,f.joined,f.inactive&&f.inactive<=site.current?'Inactive':'Active'
    ])}/><Pager page={page} total={result.data.total} set={setPage}/></>:<Loading error={result.error} retry={result.refetch}/>}</>
}
function History({items,site}:{items:Payment[];site:Site}){
  const {run,busy}=useAction()
  const [reasons,setReasons]=useState<Record<string,string>>({})
  const reasonFor=(receipt:string)=>reasons[receipt]||''
  return <>{!items.length&&<p>No payments recorded.</p>}{items.map(p=><details className="panel" key={p.receipt}>
    <summary>{p.date} · {p.id} · {Money(p.amount,site.currency)} · {p.method} · {p.reversal?'Reversed':'Recorded'}</summary>
    <div id={p.receipt}><h3>{site.name} · {p.reversal?'Reversed receipt':'Payment receipt'}</h3>
    <p>{p.receipt}<br/>{p.id} · {p.date} · {p.method} · {Money(p.amount,site.currency)}<br/>Recorded by {p.actor}</p>
    {p.allocations.map(a=><p key={a.month}>{a.month} · {Money(a.amount,site.currency)}</p>)}<p>Unapplied credit · {Money(p.credit,site.currency)}</p></div>
    <p>{p.reference} {p.notes}</p><div className="filters"><button onClick={()=>{
      const receipt=document.createElement('div')
      receipt.className='receipt'
      const content=document.getElementById(p.receipt)
      if(content)receipt.textContent=content.innerText
      receipt.style.whiteSpace='pre-line'
      document.body.append(receipt)
      document.body.classList.add('printing')
      window.print()
      document.body.classList.remove('printing')
      receipt.remove()
    }}>Print receipt</button>
    {p.reversal?<p>{p.reversal.reason} · {p.reversal.actor} · {p.reversal.time}</p>:<><label>Correction reason<input onChange={e=>setReasons({...reasons,[p.receipt]:e.target.value})}/></label>
    {!busy&&reasonFor(p.receipt).trim()&&<Confirm title="Reverse payment" confirm={()=>run(async()=>{
      await api('/payments/'+p.receipt+'/reverse',{reason:reasonFor(p.receipt)});toast.success('Payment reversed')
    })}>Reverse {p.receipt} and restore its balances? {reasonFor(p.receipt)}</Confirm>}</>}</div></details>)}</>
}
function FamilyDetail({id,site,record}:{id:string;site:Site;record:boolean}){
  const result=useData<Profile>('/families/'+id)
  const [year,setYear]=useState(site.current.slice(0,4))
  const [inactive,setInactive]=useState('')
  const {run}=useAction()
  if(!result.data)return <Loading error={result.error} retry={result.refetch}/>
  const f=result.data
  return <><h2>{f.id} · {f.head}</h2>
    <div className="stats">{[['Current due',f.totals.pending],['Previous outstanding',f.totals.previous],['Outstanding',f.totals.total],['Credit',f.credit],['Lifetime received',f.history.reduce((s,p)=>s+(p.reversal?0:p.amount),0)],['Advance allocated',f.rows.filter(r=>r.month>site.current).reduce((s,r)=>s+r.paid,0)]].map(([label,value])=><div key={label}><small>{label}</small><strong>{Money(Number(value),site.currency)}</strong></div>)}</div>
    {record?<Entry site={site} family={f}/>:<>
      <p>Joined {f.joined} · {f.inactive?'Inactive from '+f.inactive:'Active'} · {f.phone} · {f.address}<br/>{f.notes}<br/>Created {f.createdAt.slice(0,10)} · Updated {f.updatedAt.slice(0,10)}</p>
      <Link className="button" to={'/admin/record/'+id}>Record Payment</Link>
      <details><summary>Edit family</summary><FamilyForm site={site} f={f}/></details>
      {!f.inactive&&<div className="filters"><label>First inactive month<input type="month" onChange={e=>setInactive(e.target.value)}/></label>
      {inactive&&<Confirm title="Archive family" confirm={()=>run(async()=>{await api('/families/'+id,{...f,inactive},'PATCH');toast.success('Archived')})}>End obligations from {inactive}?</Confirm>}</div>}
      <label>Year<input type="number" min="2000" max="2099" value={year} onChange={e=>setYear(e.target.value)}/></label>
      <div className="stats">{Array.from({length:12},(_,i)=>{
        const month=year+'-'+String(i+1).padStart(2,'0')
        const row=f.rows.find(r=>r.month===month)
        return <div key={month} className={row?.status}><b>{new Date(2020,i,1).toLocaleString('en',{month:'long'})}</b><p>{row?.status??'Not Applicable'}</p>{row&&Money(row.pending,site.currency)+' pending'}</div>
      })}</div></>}
    <h3>Outstanding months</h3><Table headers={['Month','Paid','Pending']} rows={f.rows.filter(r=>r.pending).map(r=>[r.month,Money(r.paid,site.currency),Money(r.pending,site.currency)])}/>
    <h3>Payment history</h3><History items={f.history.map(p=>({...p,id}))} site={site}/></>
}
function Entry({site,family}:{site:Site;family:Profile}){
  const [amount,setAmount]=useState('200')
  const [months,setMonths]=useState<string[]>([])
  const [plan,setPlan]=useState<{preview:string;allocations:Allocation[];credit:number;body:object}>()
  const [key,setKey]=useState(()=>crypto.randomUUID())
  const {busy,run}=useAction()
  const navigate=useNavigate()
  return <form className="panel" onChange={()=>setPlan(undefined)} onSubmit={e=>{
    const data=fields(e)
    run(async()=>{
      if(plan){
        const saved=await api<{receipt:string}>('/payments',{...plan.body,preview:plan.preview})
        toast.success('Payment recorded · '+saved.receipt)
        setKey(crypto.randomUUID());navigate('/admin/payments');return
      }
      const body={...data,family:family.id,amount:Math.round(+amount*100),months,key}
      const preview=await api<{preview:string;allocations:Allocation[];credit:number}>('/payments/preview',body)
      setPlan({...preview,body})
    })
  }}><fieldset disabled={busy} className="fields">
    <label>Amount<input value={amount} onChange={e=>setAmount(e.target.value)} type="number" min=".01" step=".01" required/></label>
    {input('Payment date','date',new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date()),'date',true)}
    <label>Method<select name="method">{methods.map(m=><option key={m}>{m}</option>)}</select></label>
    {input('Reference','reference')}{input('Internal notes','notes')}
    </fieldset>
    <div className="filters">{[200,400,600,1200,2400].map(n=><button className="secondary" key={n} type="button" disabled={busy} onClick={()=>{setAmount(String(n));setPlan(undefined)}}>{Money(n*100,site.currency)}</button>)}</div>
    <label>Specific months (leave empty for oldest first)<input type="month" disabled={busy} onChange={e=>{if(e.target.value)setMonths([...new Set([...months,e.target.value])]);e.target.value=''}}/></label>
    <div className="filters">{months.map(m=><button key={m} type="button" disabled={busy} onClick={()=>{setMonths(months.filter(n=>n!==m));setPlan(undefined)}}>{m} ×</button>)}</div>
    {plan&&<div className="panel"><h3>Allocation preview</h3>{plan.allocations.map(a=><p key={a.month}>{a.month} · {Money(a.amount,site.currency)}</p>)}<p>Unapplied credit · {Money(plan.credit,site.currency)}</p></div>}
    <button disabled={busy}>{plan?'Confirm payment':'Preview allocation'}</button></form>
}
function Record({site,id}:{site:Site;id:string}){
  const list=useData<Family[]>('/families?export=1')
  const navigate=useNavigate()
  return <><label>Family<select value={id} onChange={e=>navigate('/admin/record/'+e.target.value)}><option value="">Select family</option>{list.data?.map(f=><option key={f.id} value={f.id}>{f.id} · {f.head}</option>)}</select></label>
    {!list.data&&<Loading error={list.error} retry={list.refetch}/>}
    {id&&<FamilyDetail key={id} id={id} site={site} record/>}</>
}
function Payments({site}:{site:Site}){
  const [page,set]=useState(1)
  const [filters,apply]=useState('')
  const result=useData<Page<Payment>>('/payments?page='+page+filters)
  return <><form className="filters" onSubmit={e=>{
    const params=new URLSearchParams()
    Object.entries(fields(e)).forEach(([k,v])=>{if(v)params.set(k,v)})
    apply('&'+params);set(1)
  }}>{input('From','from','','date')}{input('To','to','','date')}{input('Family ID','family')}{input('Allocation month','month','','month')}{input('Allocation year','year','','number')}
    <label>Method<select name="method"><option value="">All</option>{methods.map(m=><option key={m}>{m}</option>)}</select></label><button>Filter</button></form>
    {result.data?<><History items={result.data.items} site={site}/><Pager page={page} total={result.data.total} set={set}/></>:<Loading error={result.error} retry={result.refetch}/>}</>
}
function Analytics({site,view}:{site:Site;view:string}){
  const [month,setMonth]=useState(site.current)
  const [id,setId]=useState('')
  const {run,busy}=useAction()
  const result=useData<Report>('/'+(view==='dashboard'?'dashboard':'reports')+'?month='+month)
  if(!result.data)return <Loading error={result.error} retry={result.refetch}/>
  const {totals,series,families,methods,recent}=result.data
  const money=(n:number)=>Money(n,site.currency)
  const report=view==='reports'
  const dashboard=view==='dashboard'
  const selected=families.filter(f=>!id||id===f.id)
  const rows=selected.flatMap(f=>f.monthly?[{...f.monthly,id:f.id,name:f.head}]:[])
  const distribution=(['Paid','Partial','Unpaid','Exempt'] as const).map((name,i)=>({name,value:totals[name],fill:['#047857','#d4a853','#c34248','#8155bf'][i]}))
  return <>{dashboard?<div className="filters"><Link className="button" to="/admin/record">Record Payment</Link><Link className="button secondary" to="/admin/families">Manage families</Link></div>:<div className="filters">
    <label>Month<input type="month" value={month} min="2000-01" max="2099-12" onChange={e=>setMonth(e.target.value||site.current)}/></label>
    <label>Family<select value={id} onChange={e=>setId(e.target.value)}><option value="">All</option>{families.map(f=><option key={f.id}>{f.id}</option>)}</select></label>
    <button onClick={()=>window.print()}>Print</button>
    <button onClick={()=>csv('families-'+month,selected.map(({monthly,...f})=>({...f,month,status:monthly?.status,monthlyPaid:monthly?.paid,monthlyDue:monthly?.amount})))}>Family CSV</button>
    {report&&<button onClick={()=>csv('collections-'+month,series)}>Year CSV</button>}
  </div>}
  <h3>{month} · All families</h3><Overview site={site} data={totals} admin/>
  {(report||dashboard)&&<><div className="tiles">
    <div className="panel"><h3>Expected and allocated</h3><ResponsiveContainer width="100%" height={260}><BarChart data={series}><XAxis dataKey="month" tickFormatter={s=>s.slice(5)}/><YAxis tickFormatter={n=>String(n/100)}/><Tooltip formatter={n=>money(Number(n))}/><Legend/><Bar dataKey="expected" fill="#3c82ba"/><Bar dataKey="collected" fill="#047857"/></BarChart></ResponsiveContainer></div>
    <div className="panel"><h3>Payment status</h3><ResponsiveContainer width="100%" height={260}><PieChart><Pie data={distribution} dataKey="value" innerRadius={65} outerRadius={95}/><Tooltip/><Legend/></PieChart></ResponsiveContainer></div>
  </div>
  <div className="panel"><h3>Cash received versus allocated</h3><ResponsiveContainer width="100%" height={240}><LineChart data={series}><XAxis dataKey="month"/><YAxis tickFormatter={n=>String(n/100)}/><Tooltip formatter={n=>money(Number(n))}/><Legend/><Line dataKey="received" stroke="#8155bf"/><Line dataKey="collected" stroke="#047857"/></LineChart></ResponsiveContainer></div></>}
  {dashboard&&<><h3>Recent payments</h3><History items={recent} site={site}/></>}
  {report&&<><h3>Yearly collections</h3><Table headers={['Month','Expected','Allocated','Received','Pending','Collection','Paid','Unpaid']} rows={series.map(r=>[r.month,money(r.expected),money(r.collected),money(r.received),money(r.pending),r.percent+'%',r.Paid,r.Unpaid])}/>
    <h3>Received by method · {month}</h3><Table headers={['Method','Received']} rows={methods.map(r=>[r.method,money(r.received)])}/></>}
  {view==='contributions'&&<><button disabled={busy} onClick={()=>run(async()=>{await api('/contributions/reconcile',{});toast.success('Current obligations saved')})}>Reconcile through current month</button>
    <Rows rows={rows} site={{...site,names:true,amounts:true}}/>
    <form className="panel" onSubmit={e=>{
      const data=fields(e)
      run(async()=>{await api('/contributions/exempt',{...data,month});toast.success('Exemption saved')})
    }}><h3>Exempt an unpaid month</h3>{input('Family ID','id',id,'text',true)}{input('Reason','reason','','text',true)}<button disabled={busy}>Approve exemption</button></form></>}
  {(report||view==='outstanding')&&<><h3>Family balances through {month}</h3><Table headers={['Family','Name','Expected','Allocated','Outstanding','Credit']} rows={selected.filter(f=>report||f.pending).map(f=>[
    <Link to={'/admin/families/'+f.id}>{f.id}</Link>,f.head,money(f.expected),money(f.collected),money(f.pending),money(f.credit)
  ])}/></>}
  </>
}
function Notices({site}:{site:Site}){
  const result=useData<Notice[]>('/announcements')
  const {busy,run}=useAction()
  const [item,set]=useState<Notice>()
  const [revision,bump]=useState(0)
  return <><form key={revision} className="panel" onSubmit={e=>{
    const data=fields(e)
    run(async()=>{
      await api('/announcements',{...data,id:item?._id,expiry:data.expiry||undefined,published:!!data.published,archived:!!data.archived})
      set(undefined);bump(revision+1);toast.success('Announcement saved')
    })
  }}><h3>{item?'Edit announcement':'New announcement'}</h3>
    <div className="fields">{input('Title','title',item?.title,'text',true)}{input('Category','category',item?.category,'text',true)}
    {input('Publish date','publish',item?.publish??site.current+'-01','date',true)}{input('Expiry','expiry',item?.expiry,'date')}
    <label>Description<textarea required name="description" defaultValue={item?.description}/></label>
    {check('Published','published',item?.published)}{check('Archived','archived',item?.archived)}</div>
    <button disabled={busy}>Save announcement</button>
    {item&&<button type="button" onClick={()=>{set(undefined);bump(revision+1)}}>Cancel</button>}</form>
    {result.data?<Table headers={['Title','Publish','Status','Action']} rows={result.data.map(n=>[n.title,n.publish,n.archived?'Archived':n.published?'Published':'Draft',<button onClick={()=>{set(n);bump(revision+1);window.scrollTo(0,0)}}>Edit</button>])}/>:<Loading error={result.error} retry={result.refetch}/>}</>
}
function Settings(){
  const result=useData<Site>('/settings')
  const {busy,run}=useAction()
  const s=result.data
  if(!s)return <Loading error={result.error} retry={result.refetch}/>
  return <><form className="panel" onSubmit={e=>{
    const data=fields(e)
    run(async()=>{
      await api('/settings',{...data,enabled:!!data.enabled,names:!!data.names,amounts:!!data.amounts,
        rate:data.amount?{amount:Math.round(+data.amount*100),month:data.month}:undefined})
      toast.success('Settings saved')
    })
  }}><div className="fields">{input('Masjid name','name',s.name,'text',true)}{input('Branding','branding',s.branding)}
    {input('Address','address',s.address)}{input('Contact','contact',s.contact)}{input('Image URL','image',s.image,'url')}
    <label>Description<textarea name="description" defaultValue={s.description}/></label>
    <label>Currency<select name="currency" defaultValue={s.currency}>{['INR','USD','GBP','EUR'].map(c=><option key={c}>{c}</option>)}</select></label>
    {check('Enable public dashboard','enabled',s.enabled)}{check('Display consented names','names',s.names)}{check('Display amounts','amounts',s.amounts)}</div>
    <h3>Monthly rates</h3>{s.rates.map(r=><p key={r.month}>{r.month} · {Money(r.amount,s.currency)}</p>)}
    <div className="fields">{input('New default amount','amount','','number')}{input('Effective month','month','','month')}</div>
    <button disabled={busy}>Save settings</button></form>
    <form className="panel" onSubmit={e=>{
      const data=fields(e)
      run(async()=>{await api('/auth/change-password',data);session('');returnToLogin()})
    }}><h3>Change password</h3>{input('Current password','old','','password',true)}{input('New password (8+ characters, max 72 bytes)','password','','password',true)}<button disabled={busy}>Change password</button></form></>
}
function Audit(){
  const [page,set]=useState(1)
  const result=useData<Page<{createdAt:string;actor:string;action:string;target:string;reason:string}>>('/audit?page='+page)
  return result.data?<><Table headers={['Time','Admin','Action','Target','Reason']} rows={result.data.items.map(a=>[a.createdAt,a.actor,a.action,a.target,a.reason])}/><Pager page={page} total={result.data.total} set={set}/></>:<Loading error={result.error} retry={result.refetch}/>
}
export default function Admin({site}:{site:Site}){
  const [open,set]=useState(false)
  const client=useQueryClient()
  const [, ,view='dashboard',id='']=useLocation().pathname.split('/')
  return <div className="admin"><aside><Link className="flex gap-2" to="/"><MoonStar/>{site.name}</Link>
    <button className="mobile" aria-expanded={open} aria-label="Admin navigation" onClick={()=>set(!open)}><Menu/></button>
    <nav className={open?'open':''}>{Object.entries(navigation).map(([path,label])=><NavLink key={path} onClick={()=>set(false)} to={'/admin/'+path}>{label}</NavLink>)}
      <button onClick={async()=>{try{await api('/auth/logout',{})}finally{session('');client.clear();returnToLogin()}}}>Logout</button>
    </nav></aside>
    <section key={view+id}><h1>{navigation[view as keyof typeof navigation]??'Dashboard'}</h1>
    {view==='families'?id?<FamilyDetail id={id} site={site} record={false}/>:<Families site={site}/>:view==='record'?<Record site={site} id={id}/>:view==='payments'?<Payments site={site}/>:view==='announcements'?<Notices site={site}/>:view==='settings'?<Settings/>:view==='audit'?<Audit/>:<Analytics site={site} view={view}/>}</section></div>
}
