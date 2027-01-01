import test from 'node:test'
import assert from 'node:assert/strict'
import {allocate,balances,obligations,summary,next} from './ledger.ts'
const family={joined:'2026-01'}
const due=obligations(family,'2026-03',[],[])
test('₹1,200 covers six months and a family rate change preserves prior months',()=>{
  const rows=balances(obligations(family,'2026-12',[],[]),[])
  const plan=allocate(rows,120000,[])
  assert.deepEqual(plan.allocations.map(a=>a.month),['2026-01','2026-02','2026-03','2026-04','2026-05','2026-06'])
  assert.equal(plan.credit,0)
  const changed=obligations({...family,rates:[{month:'2026-07',amount:30000}]},'2026-08',[],[])
  const after=balances(changed,plan.allocations)
  assert.equal(summary(after).Paid,6)
  assert.deepEqual(allocate(after,45000,[]).allocations,[{month:'2026-07',amount:30000},{month:'2026-08',amount:15000}])
})
test('January through March, partial and multiple payments',()=>{
  const rows=balances(due,[{month:'2026-01',amount:20000},{month:'2026-02',amount:4000},{month:'2026-02',amount:6000}])
  assert.deepEqual(rows.map(r=>r.status),['Paid','Partial','Unpaid'])
  const {expected,collected,pending}=summary(rows)
  assert.deepEqual([expected,collected,pending],[60000,30000,30000])
})
test('oldest first, explicit advance, excess credit and reversal',()=>{
  const rows=balances(due,[])
  const plan=allocate(rows,45000,[])
  assert.deepEqual(plan.allocations.map(a=>a.amount),[20000,20000,5000])
  assert.equal(allocate(rows,30000,['2026-03']).credit,10000)
  assert.equal(summary(balances(due,plan.allocations)).pending,15000)
  assert.equal(summary(balances(due,[])).pending,60000)
})
test('joining, deactivation, rollover, frozen rates and reconciliation',()=>{
  assert.equal(next('2026-12'),'2027-01')
  const f={joined:'2026-12',inactive:'2027-02'}
  const saved=obligations(f,'2026-12',[],[])
  const rates=[{month:'2027-01',amount:30000}]
  const rows=obligations(f,'2027-05',rates,saved)
  assert.deepEqual(rows.map(r=>r.amount),[20000,30000])
  assert.deepEqual(obligations(f,'2027-05',rates,rows),rows)
})
test('exemption and overpayment invariant',()=>{
  assert.equal(balances([{...due[0],exemption:'Approved'}],[])[0].status,'Exempt')
  assert.throws(()=>balances(due,[{month:'2026-01',amount:20001}]))
})
test('historical payment after deactivation and future allocation',()=>{
  const old=obligations({...family,inactive:'2026-03'},'2026-12',[],[])
  const first=allocate(balances(old,[]),10000,['2026-02'])
  const remaining=allocate(balances(old,first.allocations),30000,[])
  assert.equal(remaining.credit,0)
  assert.equal(summary(balances(old,[...first.allocations,...remaining.allocations])).Paid,2)
  const advance=allocate(balances(due,[]),20000,['2026-03'])
  assert.deepEqual(advance.allocations,[{month:'2026-03',amount:20000}])
  assert.equal(summary(balances(due,advance.allocations).slice(0,2)).pending,40000)
})
