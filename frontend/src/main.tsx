import {lazy,Suspense,useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter,HashRouter,Routes,Route,Link,useLocation,useNavigate,Navigate} from 'react-router-dom'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {useForm} from 'react-hook-form'
import {zodResolver} from '@hookform/resolvers/zod'
import {z} from 'zod'
import {Toaster} from 'sonner'
import {Menu,MoonStar,ArrowRight,HeartHandshake,BookOpen,Users,Eye,EyeOff,Mail,LockKeyhole} from 'lucide-react'
import {api,session,logged,useData,useSearch,useAction,Loading,Overview,Rows,Pager,type Site,type Notice,type Row,type Page,type Totals} from './shared'
import './style.css'
const Admin=lazy(()=>import('./admin'))
const schema=z.object({email:z.string().trim().pipe(z.email()),password:z.string().min(1)})
function Login(){
  const [visible,setVisible]=useState(false)
  const {register,handleSubmit,formState:{errors}}=useForm({resolver:zodResolver(schema)})
  const navigate=useNavigate()
  const {run,busy}=useAction()
  return <section className="login-page"><form className="panel login-card" onSubmit={handleSubmit(data=>run(async()=>{
    session((await api<{token:string}>('/auth/login',data)).token)
    navigate('/admin')
  }))}>
    <div className="login-heading"><MoonStar aria-hidden="true" size={36}/><h1>Admin Login</h1></div>
    <label htmlFor="email">Administrator email</label>
    <div className="login-field"><Mail aria-hidden="true" size={19}/><input id="email" type="email" autoComplete="username" placeholder="name@example.com" aria-invalid={!!errors.email} {...register('email')}/></div>
    {errors.email&&<small role="alert">Enter a valid email address.</small>}
    <label htmlFor="password">Password</label>
    <div className="login-field"><LockKeyhole aria-hidden="true" size={19}/><input id="password" type={visible?'text':'password'} autoComplete="current-password" placeholder="Enter your password" aria-invalid={!!errors.password} {...register('password')}/>
    <button type="button" aria-label={visible?'Hide password':'Show password'} title={visible?'Hide password':'Show password'} onClick={()=>setVisible(!visible)}>{visible?<EyeOff size={20}/>:<Eye size={20}/>}</button></div>
    {errors.password&&<small role="alert">Enter your password.</small>}
    <button disabled={busy}>{busy?'Signing in…':'Sign in'}<ArrowRight size={18}/></button>
    <Link to="/">Back to website</Link>
  </form></section>
}
function Contributions({site}:{site:Site}){
  const [month,setMonth]=useState(site.current)
  const [status,setStatus]=useState('')
  const [page,setPage]=useState(1)
  const search=useSearch()
  const result=useData<Page<Row>&{totals:Totals}>('/public/contributions?'+new URLSearchParams({month,page:String(page),q:search.q,...(status?{status}:{})}))
  if(!site.enabled)return <section>Contribution records are currently unavailable.</section>
  return <section><h1>Monthly contributions</h1><div className="filters">
    <label>Month<input type="month" min="2000-01" max="2099-12" value={month} onChange={e=>{setMonth(e.target.value||site.current);setPage(1)}}/></label>
    <label>Search<input placeholder={site.names?'Family ID or name':'Family ID'} value={search.search} onChange={e=>{search.set(e.target.value);setPage(1)}}/></label>
    <label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">All</option>{['Paid','Partial','Unpaid','Exempt'].map(s=><option key={s}>{s}</option>)}</select></label>
  </div>{result.data?<><Overview site={site} data={result.data.totals}/><Rows rows={result.data.items} site={site}/><Pager page={page} total={result.data.total} set={setPage}/></>:<Loading error={result.error} retry={result.refetch}/>}</section>
}
function Home({site:s}:{site:Site}){
  const notices=useData<Notice[]>('/public/announcements')
  const totals=useData<Totals>('/public/contributions/summary',s.enabled)
  return <><div className="hero"><div><small>{s.name}</small><h1>Together, We Build a<br/> Stronger Community</h1>
    <p>Welcome to {s.name}. Stay connected with our community and contribute towards the maintenance and development of our Masjid.</p>
    <div className="flex flex-wrap gap-3">{s.enabled&&<Link className="button gold" to="/contributions">View Contributions <ArrowRight size={18}/></Link>}<Link className="button secondary" to="/about">About Our Masjid</Link></div></div>
    <div className="arch">{s.image?<img src={s.image} alt={s.name}/>:<div className="mosque"><MoonStar size={54}/><div className="dome"/></div>}</div></div>
    <section id="about"><h2>About Our Masjid</h2><p>{s.description||s.name+' is a place for worship, learning and community connection.'}</p>
    <div className="tiles">{([[BookOpen,'Faith & learning','A shared space for prayer and reflection.'],[Users,'Community','We welcome families with kindness and mutual respect.'],[HeartHandshake,'Collective care','Monthly contributions support maintenance and everyday expenses.']] as const).map(([Icon,title,copy])=><article className="panel" key={title}><Icon size={28}/><h3>{title}</h3><p>{copy}</p></article>)}</div></section>
    {s.enabled&&<section><h2>Monthly overview · {s.current}</h2>{totals.data?<Overview data={totals.data} site={s}/>:<Loading error={totals.error} retry={totals.refetch}/>}</section>}
    <section id="announcements"><h2>Announcements</h2>{notices.data?notices.data.length?notices.data.map(n=><article className="panel" key={n.title+n.publish}><small>{n.category} · {n.publish}</small><h3>{n.title}</h3><p>{n.description}</p></article>):<p>No current announcements.</p>:<Loading error={notices.error} retry={notices.refetch}/>}</section></>
}
function App(){
  const {pathname}=useLocation()
  const [open,set]=useState(false)
  const result=useData<Site>('/public/settings')
  const site=result.data
  useEffect(()=>{
    set(false)
    document.querySelector('meta[name=robots]')?.setAttribute('content',/^\/(admin|login)/.test(pathname)?'noindex,nofollow':'index,follow')
    if(site){
      document.title=site.name
      requestAnimationFrame(()=>{const target=document.getElementById(pathname.slice(1));if(target)target.scrollIntoView();else window.scrollTo(0,0)})
    }
  },[pathname,site])
  if(!site)return <Loading error={result.error} retry={result.refetch}/>
  if(pathname.startsWith('/admin'))return logged()?<Suspense fallback={<Loading/>}><Admin site={site}/></Suspense>:<Navigate to="/login"/>
  const links=['Home','About',...(site.enabled?['Contributions']:[]),'Announcements','Contact','Admin Login'].map(n=><Link key={n} to={n==='Home'?'/':n==='Admin Login'?'/login':'/'+n.toLowerCase()}>{n}</Link>)
  return <><header><Link className="brand" to="/"><MoonStar/>{site.name}</Link><button className="mobile" aria-label="Navigation" aria-expanded={open} onClick={()=>set(!open)}><Menu/></button><nav className={open?'open':''}>{links}</nav></header>
  <main><Routes><Route path="/login" element={<Login/>}/><Route path="/contributions" element={<Contributions site={site}/>}/><Route path="*" element={<Home site={site}/>}/></Routes></main>
  <footer id="contact"><h3>{site.name}</h3><p>{site.address}</p><p>{site.contact||'Contact details will be published here.'}</p><nav>{links}</nav>© {site.current.slice(0,4)} {site.name} · {site.branding}</footer></>
}
const Router=import.meta.env.DEV?BrowserRouter:HashRouter
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={new QueryClient()}><Router><App/><Toaster richColors/></Router></QueryClientProvider>)
