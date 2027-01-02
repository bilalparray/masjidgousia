import {lazy,Suspense,useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter,HashRouter,Routes,Route,Link,useLocation,useNavigate,Navigate} from 'react-router-dom'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {useForm} from 'react-hook-form'
import {zodResolver} from '@hookform/resolvers/zod'
import {z} from 'zod'
import {Toaster} from 'sonner'
import {Menu,MoonStar,ArrowRight,Eye,EyeOff,Mail,LockKeyhole,X,Search,Users,Wallet,CheckCircle2,Clock,ChartPie,HeartHandshake,BookOpen} from 'lucide-react'
import {api,base,session,logged,rememberSession,useData,useSearch,Loading,Rows,Pager,Money,type Site,type Row,type Page,type Totals} from './shared'
import './style.css'
import './admin.css'
import {PublicPrayers} from './prayers'
const Admin=lazy(()=>import('./admin'))
const masjid='Gousia Masjid Shareef'
const staticSite:Site={name:masjid,description:'',address:'',contact:'',branding:'',image:'',currency:'INR',enabled:true,amounts:false,names:false,current:'',rates:[]}
const monthName=(month:string)=>new Date(month+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'long',year:'numeric',timeZone:'UTC'})
const schema=z.object({email:z.string().trim().pipe(z.email()),password:z.string().min(1)})
function Login(){
  const [visible,setVisible]=useState(false)
  const {register,handleSubmit,setValue,formState:{errors}}=useForm({resolver:zodResolver(schema)})
  const [loginError,setLoginError]=useState('')
  const navigate=useNavigate()
  const [busy,setBusy]=useState(false)
  return <section className="login-page"><form className="panel login-card" noValidate onSubmit={event=>{
    event.preventDefault()
    const fields=new FormData(event.currentTarget)
    setValue('email',String(fields.get('email')??''))
    setValue('password',String(fields.get('password')??''))
    setLoginError('')
    void handleSubmit(async data=>{
      setBusy(true)
      try{
        const remember=fields.has('remember')
        const response=await api<{token:string}>('/auth/login',{...data,remember})
        if(remember){
          try{await api('/auth/me');rememberSession()}
          catch(error){
            if((error as {status?:number}).status===401)throw Error('Your browser blocked the session cookie. Allow cookies or sign in without Remember me.')
            throw error
          }
        }else session(response.token)
        navigate('/admin',{replace:true})
      }catch(error){
        setLoginError(error instanceof Error?error.message:'Unable to sign in')
      }finally{setBusy(false)}
    })(event)
  }}>
    <div className="login-heading"><MoonStar aria-hidden="true" size={36}/><h1>Admin Login</h1></div>
    <label htmlFor="email">Administrator email</label>
    <div className="login-field"><Mail aria-hidden="true" size={19}/><input id="email" type="email" autoComplete="username" placeholder="name@example.com" aria-invalid={!!errors.email} {...register('email')}/></div>
    {errors.email&&<small role="alert">Enter a valid email address.</small>}
    <label htmlFor="password">Password</label>
    <div className="login-field"><LockKeyhole aria-hidden="true" size={19}/><input id="password" type={visible?'text':'password'} autoComplete="current-password" placeholder="Enter your password" aria-invalid={!!errors.password} {...register('password')}/>
    <button type="button" aria-label={visible?'Hide password':'Show password'} title={visible?'Hide password':'Show password'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={20}/>:<Eye size={20}/>}</button></div>
    {errors.password&&<small role="alert">Enter your password.</small>}
    <label className="remember-login"><input type="checkbox" name="remember"/>Remember me for 7 days</label>
    {loginError&&<small role="alert">{loginError}</small>}
    <button disabled={busy}>{busy?'Signing in…':'Sign in'}<ArrowRight size={18}/></button>
    <Link to="/">Back to website</Link>
  </form></section>
}
function About(){
  return <section id="about" className="community-about">
    <div className="about-title"><small>Our community</small><h2>About {masjid}</h2>
      <p>Our Masjid brings families together for prayer, learning and mutual support. Monthly contributions help care for the spaces we share and meet everyday expenses.</p></div>
    <div className="tiles">
      <article className="panel"><BookOpen/><h3>Worship and learning</h3><p>A place for prayer, reflection and learning together.</p></article>
      <article className="panel"><Users/><h3>Family contributions</h3><p>Each family contributes monthly towards the upkeep of the Masjid.</p></article>
      <article className="panel"><HeartHandshake/><h3>Shared responsibility</h3><p>Families can check their payment status and see the total received each month.</p></article>
    </div>
  </section>
}
function Contributions({site,home=false,retry}:{site:Site;home?:boolean;retry?:()=>void}){
  const [selection,setMonth]=useState('')
  const month=selection||site.current
  const [status,setStatus]=useState('')
  const [page,setPage]=useState(1)
  const search=useSearch()
  const result=useData<Page<Row & {months:string[]}>&{totals:Totals}>('/public/contributions?'+new URLSearchParams({month,page:String(page),q:search.q,...(status?{status}:{})}),!!month&&site.enabled)
  if(!site.enabled&&!home)return <section>Contribution records are currently unavailable.</section>
  const totals=result.data?.totals
  const Heading=home?'h2':'h1'
  return <>{home&&<div className="hero payment-home" id="home"><div className="hero-copy"><small>Our community</small>
    <h1>Gousia Masjid <em>Shareef</em></h1><p>Check today’s Azaan and Jamaat times, find the next prayer and see your family’s monthly contribution status.</p>
    <div className="flex flex-wrap gap-3">
      {site.enabled&&<Link className="button gold" to="/payments">View payments <ArrowRight size={18}/></Link>}
      <Link className="button secondary" to="/about">About our Masjid</Link>
    </div></div>
    <div className="arch"><img src={import.meta.env.BASE_URL+'mosque.jpg'} alt="Watercolor illustration of a mosque" fetchPriority="high"/></div>
  </div>}
  {home&&<PublicPrayers/>}
  {site.enabled&&!month&&<section id="payments" className="ledger-page simple-list"><Heading>Family payments</Heading>
    <p role="status">{retry?'Payment records are temporarily unavailable.':base?'Connecting to the payment service…':'Payment records will be available when the service is connected.'}</p>
    {retry&&<button onClick={retry}>Retry</button>}
  </section>}
  {site.enabled&&month&&<section id="payments" className="ledger-page simple-list"><div className="section-heading"><div><small>Monthly contributions</small><Heading>{monthName(month)}</Heading></div>
    <label>Contribution month<input type="month" min="2000-01" max="2099-12" value={month} onChange={e=>{setMonth(e.target.value||site.current);setPage(1)}}/></label></div>
    {totals&&<div className="payment-summary">
      {site.amounts&&<div className="received"><Wallet size={22}/><small>Total received</small><strong>{Money(totals.received,site.currency)}</strong></div>}
      <div><Users size={22}/><small>Families</small><strong>{totals.families}</strong></div>
      <div className="Paid"><CheckCircle2 size={22}/><small>Paid</small><strong>{totals.Paid}</strong></div>
      <div className="Partial"><ChartPie size={22}/><small>Partial</small><strong>{totals.Partial}</strong></div>
      <div className="Unpaid"><Clock size={22}/><small>Unpaid</small><strong>{totals.Unpaid}</strong></div>
    </div>}
    <h3>Family payments</h3>
    <div className="ledger-controls"><label><Search size={19} aria-hidden="true"/><input aria-label="Search families" placeholder="Search by head of family name" value={search.search} onChange={e=>{search.set(e.target.value);setPage(1)}}/></label>
    <div className="status-tabs" aria-label="Payment status">{['','Paid','Partial','Unpaid','Exempt'].map(s=><button key={s} aria-pressed={status===s} onClick={()=>{setStatus(s);setPage(1)}}>{s||'All'}</button>)}</div></div>
    {result.data?<><Rows key={month+page+status+search.q} year={month.slice(0,4)} rows={result.data.items} site={site}/><Pager page={result.data.page} pageSize={result.data.pageSize} total={result.data.total} set={setPage}/></>:<Loading error={result.error} retry={result.refetch}/>}</section>}
    {home&&<About/>}</>
}
function App(){
  const {pathname}=useLocation()
  const [open,set]=useState(false)
  const result=useData<Site>('/public/settings',!!base)
  const site=result.data??staticSite
  useEffect(()=>{
    set(false)
    document.querySelector('meta[name=robots]')?.setAttribute('content',/^\/(admin|login)/.test(pathname)?'noindex,nofollow':'index,follow')
    document.title=pathname==='/login'?'Admin Login | '+masjid:pathname.startsWith('/admin')?'Admin | '+masjid:masjid+' | Nimaz Timings & Family Contributions'
      requestAnimationFrame(()=>{
        const target=document.getElementById(pathname.slice(1))
        if(target)target.scrollIntoView()
        else document.querySelector('.public-site')?.scrollTo(0,0)
      })
  },[pathname])
  if(pathname.startsWith('/admin')||pathname==='/login')return <AdminAccess key={pathname==='/login'?'login':'admin'} site={site} login={pathname==='/login'}/>
  const links=['Home','Nimaz Timings',...(site.enabled?['Payments']:[]),'About','Admin Login'].map(n=>{
    const path=n==='Home'?'/':n==='Admin Login'?'/login':n==='Nimaz Timings'?'/nimaz':'/'+n.toLowerCase()
    return <Link key={n} to={path} aria-current={pathname===path?'page':undefined} onClick={()=>set(false)}>{n}</Link>
  })
  return <div className="public-site"><header onKeyDown={e=>{if(e.key==='Escape')set(false)}}><Link className="brand" to="/"><MoonStar/>{masjid}</Link><button className="mobile" aria-label="Navigation" aria-expanded={open} onClick={()=>set(!open)}>{open?<X/>:<Menu/>}</button><nav className={open?'open':''}>{links}</nav></header>
  <main><Routes><Route path="/contributions" element={<Contributions site={site} retry={result.error?result.refetch:undefined}/>}/><Route path="*" element={<Contributions site={site} home retry={result.error?result.refetch:undefined}/>}/></Routes></main>
  <footer className="site-footer">
    {pathname!=='/login'&&<div className="footer-info">
      <div><h3><MoonStar size={24}/>{masjid}</h3>
        <p>Our families’ monthly contributions help maintain the Masjid and support its everyday needs.</p>
        {site.address&&<p>{site.address}</p>}{site.contact&&<p>{site.contact}</p>}
      </div>
      {site.enabled&&<div><h3>Checking a payment</h3>
        <p>Choose a month and search for the head of your family. Total received includes advance payments made that month.</p>
        <Link to="/payments">View family payments <ArrowRight size={16}/></Link>
      </div>}
      <div><h3>Payment questions</h3>
        <p>For a missing or incorrect payment, contact the Masjid administration with the family name, payment date and amount.</p>
        <Link to="/login">Admin login <ArrowRight size={16}/></Link>
      </div>
    </div>}
    <small className="footer-copyright">© {new Date().getFullYear()} {masjid}</small>
  </footer></div>
}
function AdminAccess({site,login}:{site:Site;login:boolean}){
  const [signedIn,setSignedIn]=useState<boolean|undefined>(logged()?true:undefined)
  const [failure,setFailure]=useState<Error>()
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    if(logged()){setSignedIn(true);return}
    let active=true
    setFailure(undefined)
    api('/auth/me').then(()=>{
      if(active){rememberSession();setSignedIn(true)}
    }).catch(error=>{
      if(!active)return
      if(error.status===401||!base)setSignedIn(false)
      else setFailure(new Error('Unable to check your session. Please retry.'))
    })
    return ()=>{active=false}
  },[login,attempt])
  if(failure)return <Loading error={failure} retry={()=>retry(attempt+1)}/>
  if(signedIn===undefined)return <Loading/>
  if(signedIn||logged())return login?<Navigate to="/admin" replace/>:<Suspense fallback={<Loading/>}><Admin site={site}/></Suspense>
  return login?<Login/>:<Navigate to="/login" replace/>
}
const Router=import.meta.env.DEV?BrowserRouter:HashRouter
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}><Router><App/><Toaster richColors/></Router></QueryClientProvider>)
