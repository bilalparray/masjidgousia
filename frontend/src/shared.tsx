import {useQuery,useQueryClient} from '@tanstack/react-query'
import {useEffect,useState,type ReactNode} from 'react'
import {toast} from 'sonner'
import * as Dialog from '@radix-ui/react-dialog'
import {ChevronLeft,ChevronRight} from 'lucide-react'
import {Button} from './components/ui/button'
export const base=import.meta.env.DEV?'/api/v1':import.meta.env.VITE_API_BASE_URL||'/api/v1'
export function returnToLogin(){
  location.replace(import.meta.env.DEV?'/login':'#/login')
}
let token=''
export function session(value:string){token=value}
export const logged=()=>!!token
export async function api<T=unknown>(path:string,data?:unknown,method='POST'):Promise<T>{
  const res=await fetch(base+path,{method:data?method:'GET',headers:{
    ...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})
  },body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(90000)})
  if(res.status===401&&token){token='';returnToLogin()}
  const result=await res.json().catch(()=>({error:'Service starting. Please retry.'}))
  if(!res.ok) throw Error(result.error||'Request failed')
  return result
}
export type Site={name:string;description:string;address:string;contact:string;branding:string;currency:string;image:string;enabled:boolean;amounts:boolean;names:boolean;current:string;rate?:number;rates:{month:string;amount:number}[]}
export type Totals={families:number;expected:number;collected:number;pending:number;percent:number;Paid:number;Partial:number;Unpaid:number;Exempt:number;previous:number;total:number}
export type Row={id:string;name?:string;month:string;amount:number;paid:number;pending:number;status:string}
export type Page<T>={page:number;total:number;items:T[]}
export type Notice={_id:string;title:string;description:string;category:string;publish:string;expiry?:string;published:boolean;archived:boolean}
export function useData<T>(path:string,enabled=true){return useQuery({queryKey:[path],queryFn:()=>api<T>(path),retry:1,enabled})}
export function useAction(){
  const client=useQueryClient()
  const [busy,setBusy]=useState(false)
  async function run(task:()=>Promise<void>){
    if(busy)return
    setBusy(true)
    try{await task();await client.invalidateQueries()}
    catch(e){toast.error(e instanceof Error?e.message:'Request failed')}
    finally{setBusy(false)}
  }
  return {busy,run}
}
export function Loading({error,retry}:{error?:Error|null;retry?:()=>unknown}){
  return <section role="status">{error?<><p>{error.message}</p><button onClick={()=>retry?.()}>Retry</button></>:<><p>Connecting to the Masjid service…</p><div className="skeleton"/></>}</section>
}
export function useSearch(){
  const [search,set]=useState('')
  const [q,update]=useState('')
  useEffect(()=>{const t=setTimeout(()=>update(search),300);return ()=>clearTimeout(t)},[search])
  return {q,search,set}
}
export function Pager({page,total,set}:{page:number;total:number;set:(n:number)=>void}){
  return <div className="flex items-center gap-3 justify-end"><button aria-label="Previous page" disabled={page<=1} onClick={()=>set(page-1)}><ChevronLeft/></button>{page} / {Math.max(1,Math.ceil(total/20))}<button aria-label="Next page" disabled={page*20>=total} onClick={()=>set(page+1)}><ChevronRight/></button></div>
}
export function Money(n:number,currency='INR'){
  return new Intl.NumberFormat('en-IN',{style:'currency',currency,minimumFractionDigits:0}).format(n/100)
}
export function Confirm({title,children,confirm}:{title:string;children:ReactNode;confirm:()=>void}){
  return <Dialog.Root><Dialog.Trigger asChild><Button variant="outline">{title}</Button></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="fixed inset-0 bg-black/40 z-40"/>
    <Dialog.Content className="panel fixed top-1/2 left-1/2 -translate-1/2 -translate-y-1/2 w-[min(90vw,420px)] z-50">
      <Dialog.Title>{title}</Dialog.Title><Dialog.Description>{children}</Dialog.Description>
      <div className="flex gap-2 mt-4"><Dialog.Close asChild><button className="secondary">Cancel</button></Dialog.Close><Dialog.Close asChild><button onClick={confirm}>Confirm</button></Dialog.Close></div>
    </Dialog.Content></Dialog.Portal></Dialog.Root>
}
export function Overview({data:d,site:s,admin=false}:{data:Totals;site:Site;admin?:boolean}){
  const cards:[string,ReactNode][]=[['Families',d.families]]
  if(admin||s.amounts){
    if(!admin)cards.push(['Default monthly rate',Money(s.rate!,s.currency)])
    cards.push(['Expected',Money(d.expected,s.currency)],['Collected',Money(d.collected,s.currency)],['Pending',Money(d.pending,s.currency)])
    if(admin)cards.push(['Previous outstanding',Money(d.previous,s.currency)],['Total outstanding',Money(d.total,s.currency)])
  }
  cards.push(['Paid',d.Paid],['Partial',d.Partial],['Unpaid',d.Unpaid])
  if(d.Exempt)cards.push(['Exempt',d.Exempt])
  return <><div className="stats">{cards.map(([label,value])=><div key={label} className={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
  <div className="panel"><b>Collection progress · {d.percent}%</b><progress value={d.percent} max={100}/></div></>
}
export function Rows({rows,site}:{rows:Row[];site:Site}){
  return <div className="table"><table><thead><tr><th>Family ID</th>{site.names&&<th>Name</th>}{site.amounts&&<><th>Due</th><th>Paid</th><th>Pending</th></>}<th>Status</th></tr></thead>
  <tbody>{rows.map(r=><tr key={r.id}><td data-label="Family ID">{r.id}</td>{site.names&&<td data-label="Name">{r.name||'—'}</td>}
  {site.amounts&&[r.amount,r.paid,r.pending].map((n,i)=><td key={i} data-label={['Due','Paid','Pending'][i]}>{Money(n,site.currency)}</td>)}
  <td data-label="Status"><span className={r.status}>{r.status}</span></td></tr>)}</tbody></table>{!rows.length&&<p>No contributions match this selection.</p>}</div>
}
export function csv(name:string,rows:object[]){
  if(!rows.length){toast.info('No records to export');return}
  const fields=Object.keys(rows[0])
  const quote=(value:unknown)=>'"'+String(value??'').replace(/^[\s]*[=+@-]/,"'$&").replaceAll('"','""')+'"'
  const content=[fields,...rows.map(r=>fields.map(k=>Reflect.get(r,k)))].map(row=>row.map(quote).join(',')).join('\r\n')
  const url=URL.createObjectURL(new Blob([content],{type:'text/csv'}))
  const a=document.createElement('a')
  a.href=url;a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
