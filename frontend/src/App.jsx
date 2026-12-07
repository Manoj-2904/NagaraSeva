import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import ReportIssue from './pages/ReportIssue'
import MyReports from './pages/MyReports'
import TrackIssue from './pages/TrackIssue'
import Login from './pages/Login'
import Register from './pages/Register'
import AdminDashboard from './pages/AdminDashboard'
import './App.css'

function Portal() {
  const [dark,setDark] = useState(localStorage.getItem('nagarSeva-theme') === 'dark')
  return <div className={`app ns-portal ${dark?'dark':'light'}`}>
    <button className="theme-toggle ns-portal-theme" onClick={()=>{localStorage.setItem('nagarSeva-theme',dark?'light':'dark');setDark(!dark)}}>{dark?'Light':'Dark'} mode</button>
    <div className="ns-portal-inner"><div className="ns-portal-brand">NagarSeva</div><span className="eyebrow">BENGALURU · KARNATAKA</span><h1>Welcome to NagarSeva</h1><p>Choose your workspace to continue.</p>
    <div className="ns-portal-grid">{[['Citizen Portal','Report civic issues and track their resolution.','/login','Citizen Login','M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8'],['Civic Authority Portal','Manage complaints, departments and escalations.','/admin/login','Authority Login','M12 22s8-4 8-12V5l-8-3-8 3v5c0 8 8 12 8 12Zm-4-10 3 3 5-6']].map(([title,desc,url,label,path],i)=><section className="ns-portal-card" key={url}><svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d={path}/></svg><h2>{title}</h2><p>{desc}</p><Link className="primary-button" to={url}>{label} →</Link>{i===0?<Link to="/register">Create an account</Link>:<small>Authorized personnel only</small>}</section>)}</div><small>Smart civic grievance management platform</small></div></div>
}
function Protected({admin=false,children}) {
  const location=useLocation()
  const key=admin?'nagarSevaAdminToken':'nagarSevaCitizenToken'
  const token=localStorage.getItem(key)||(!admin&&sessionStorage.getItem(key))
  const [result,setResult]=useState({token:null,path:null,status:'loading'})
  useEffect(()=>{let active=true; if(!token)return; fetch(`http://127.0.0.1:8000/api/${admin?'admin':'auth'}/me`,{headers:{Authorization:`Bearer ${token}`}}).then(r=>{if(!active)return;if(r.status===401||r.status===403){localStorage.removeItem(key);sessionStorage.removeItem(key);setResult({token,path:location.pathname,status:'denied'})}else setResult({token,path:location.pathname,status:r.ok?'ok':'error'})}).catch(()=>{if(active)setResult({token,path:location.pathname,status:'error'})});return()=>{active=false}},[token,admin,key,location.pathname])
  if(!token||result.status==='denied')return <Navigate to={admin?'/admin/login':'/login'} replace/>
  if(result.token!==token||result.path!==location.pathname||result.status==='loading')return <div className="ns-session">Checking session…</div>
  if(result.status==='error')return <div className="ns-session">Unable to verify session. <button onClick={()=>window.location.reload()}>Retry</button> <Link to="/">Return to portal</Link></div>
  return children
}
function App(){return <BrowserRouter><Routes><Route path="/" element={<Portal/>}/><Route path="/login" element={<Login/>}/><Route path="/register" element={<Register/>}/><Route path="/citizen/home" element={<Protected><Home/></Protected>}/><Route path="/report" element={<Protected><ReportIssue/></Protected>}/><Route path="/my-reports" element={<Protected><MyReports/></Protected>}/><Route path="/track-issue" element={<Protected><TrackIssue/></Protected>}/><Route path="/admin/login" element={<Login/>}/><Route path="/admin/dashboard" element={<Protected admin><AdminDashboard/></Protected>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></BrowserRouter>}
export default App
