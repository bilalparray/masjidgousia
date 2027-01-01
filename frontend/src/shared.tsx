import {useQuery,useQueryClient} from '@tanstack/react-query'
import {useEffect,useState,type ReactNode} from 'react'
import {toast} from 'sonner'
import * as Dialog from '@radix-ui/react-dialog'
import {ChevronLeft,ChevronRight} from 'lucide-react'
import {Button} from './components/ui/button'
export const base=import.meta.env.DEV?'/api/v1':import.meta.env.VITE_API_BASE_URL?.trim()||''
export function returnToLogin(){
  location.replace(import.meta.env.DEV?'/login':'#/login')
}
let token=''
export function session(value:string){token=value}
export const logged=()=>!!token
export async function api<T=unknown>(path:string,data?:unknown,method='POST'):Promise<T>{
  if(!base)throw Error('The payment service is not configured yet.')
  const res=await fetch(base+path,{credentials:'include',method:data?method:'GET',headers:{
    ...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})
  },body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(90000)})
  if(res.status===401&&token){token='';returnToLogin()}
  const result=await res.json().catch(()=>({error:'Service starting. Please retry.'}))
  if(!res.ok) throw Error(result.error||'Request failed')
  return result
}
export type Site={name:string;description:string;address:string;contact:string;branding:string;currency:string;image:string;enabled:boolean;amounts:boolean;names:boolean;current:string;rate?:number;rates:{month:string;amount:number}[]}
export type Totals={families:number;received:number;expected:number;collected:number;pending:number;percent:number;Paid:number;Partial:number;Unpaid:number;Exempt:number;previous:number;total:number}
export type Row={head:string;amount:number;paid:number;pending:number;status:string}
export type Page<T>={page:number;pageSize:number;total:number;items:T[]}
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
export function Pager({page,total,pageSize,set}:{page:number;total:number;pageSize:number;set:(n:number)=>void}){
  const pages=Math.max(1,Math.ceil(total/pageSize))
  return <div className="table-pager" role="navigation" aria-label="Family pages">
    <small aria-live="polite">{total?(page-1)*pageSize+1:0}–{Math.min(page*pageSize,total)} of {total} families</small>
    <div><button aria-label="Previous page" disabled={page<=1} onClick={()=>set(page-1)}><ChevronLeft size={18}/></button>
      <span>Page {page} of {pages}</span>
      <button aria-label="Next page" disabled={page>=pages} onClick={()=>set(page+1)}><ChevronRight size={18}/></button></div>
  </div>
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
export function Rows({rows,site}:{rows:Row[];site:Site}){
  return <div className="table"><table><thead><tr><th>Head of family</th>{site.amounts&&<><th>Due</th><th>Paid</th><th>Pending</th></>}<th>Status</th></tr></thead>
  <tbody>{rows.map((r,i)=><tr key={i}><td data-label="Head of family">{r.head}</td>
  {site.amounts&&[r.amount,r.paid,r.pending].map((n,i)=><td key={i} data-label={['Due','Paid','Pending'][i]}>{Money(n,site.currency)}</td>)}
  <td data-label="Status"><span className={r.status}>{r.status}</span></td></tr>)}</tbody></table>{!rows.length&&<p>No contributions match this selection.</p>}</div>
}
