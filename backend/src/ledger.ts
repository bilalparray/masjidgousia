export const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata'}).format(new Date())
export const current = () => today().slice(0,7)
export function next(month:string){
  const [year,m]=month.split('-').map(Number)
  return m===12 ? (year+1)+'-01' : year+'-'+String(m+1).padStart(2,'0')
}
export type Family={joined:string;inactive?:string;rate?:number;rates?:Rate[]}
export type Rate={month:string;amount:number}
export type Due={month:string;amount:number;exemption?:string}
export function obligations(f:Family,end:string,rates:Rate[],saved:Due[]){
  const existing=new Map(saved.map(d=>[d.month,d]))
  const result:Due[]=[]
  for(let month=f.joined;month<=end && (!f.inactive || month<f.inactive);month=next(month)){
    const amount=f.rates?.findLast(r=>r.month<=month)?.amount ?? f.rate ?? rates.findLast(r=>r.month<=month)?.amount ?? 20000
    result.push(existing.get(month) ?? {month,amount})
  }
  return result
}
export function balances(due:Due[],allocations:{month:string;amount:number}[]){
  const totals=new Map<string,number>()
  for(const a of allocations) totals.set(a.month,(totals.get(a.month)??0)+a.amount)
  return due.map(d=>{
    const amount=d.exemption?0:d.amount
    const paid=totals.get(d.month)??0
    if(paid>amount || paid<0) throw Error('Invalid allocation')
    const pending=amount-paid
    return {month:d.month,amount,paid,pending,status:d.exemption?'Exempt':!pending?'Paid':paid?'Partial':'Unpaid'}
  })
}
export type Row=ReturnType<typeof balances>[number]
export function allocate(rows:Row[],amount:number,months:string[]){
  const allocations=[]
  for(const row of rows){
    if(months.length && !months.includes(row.month)) continue
    const part=Math.min(amount,row.pending)
    if(part) allocations.push({month:row.month,amount:part})
    amount-=part
  }
  return {allocations,credit:amount}
}
export function summary(rows:Row[]){
  const sum=(key:'amount'|'paid'|'pending')=>rows.reduce((s,r)=>s+r[key],0)
  const count=(status:string)=>rows.filter(r=>r.status===status).length
  const expected=sum('amount'), collected=sum('paid')
  return {families:rows.length,expected,collected,pending:sum('pending'),percent:expected?Math.round(collected*100/expected):0,Paid:count('Paid'),Partial:count('Partial'),Unpaid:count('Unpaid'),Exempt:count('Exempt')}
}
