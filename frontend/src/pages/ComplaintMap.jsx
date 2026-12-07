import {useEffect,useRef,useState} from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
const colors={Low:'#16a34a',Medium:'#ca8a04',High:'#ea580c',Critical:'#dc2626'}
const valid=r=>r.latitude!=null&&r.longitude!=null&&Number.isFinite(r.latitude)&&Number.isFinite(r.longitude)&&Math.abs(r.latitude)<=90&&Math.abs(r.longitude)<=180
export default function ComplaintMap({reports=[],point=null,onPick,area=""}){
 const host=useRef(null), map=useRef(null), layer=useRef(null), pick=useRef(onPick)
 pick.current=onPick
 const [severity,setSeverity]=useState('All')
 const [message,setMessage]=useState(''), [busy,setBusy]=useState(false), [results,setResults]=useState([])
 const search=async()=>{if(!area.trim()){setMessage("Enter a locality first.");return} setBusy(true);setResults([]);setMessage("");try{const q=new URLSearchParams({q:area.trim()+", Bengaluru, Karnataka, India",format:"jsonv2",limit:"5",countrycodes:"in"});const r=await fetch("https://nominatim.openstreetmap.org/search?"+q);if(!r.ok)throw Error();const items=await r.json();setResults(items);if(!items.length)setMessage("No matching locality. Try another spelling.")}catch{setMessage("Search unavailable. You can still pin manually.")}finally{setBusy(false)}}
 const locate=()=>{if(!navigator.geolocation){setMessage("Location is unavailable.");return}setBusy(true);navigator.geolocation.getCurrentPosition(({coords})=>{map.current?.setView([coords.latitude,coords.longitude],17);setMessage("Map centered on your location. Click the actual issue location to pin it.");setBusy(false)},()=>{setMessage("Location permission denied or unavailable. Pin manually.");setBusy(false)},{timeout:15000,enableHighAccuracy:true})}
 const [tileError,setTileError]=useState(false)
 useEffect(()=>{
  const m=L.map(host.current).setView([12.9716,77.5946],12); map.current=m
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).on('tileerror',()=>setTileError(true)).addTo(m)
  layer.current=L.layerGroup().addTo(m)
  m.on('click',e=>pick.current?.({latitude:e.latlng.lat,longitude:e.latlng.lng}))
  return ()=>{m.remove();map.current=null;layer.current=null}
 },[])
 useEffect(()=>{
  if(!layer.current)return
  layer.current.clearLayers()
  if(onPick){if(point)L.circleMarker([point.latitude,point.longitude],{radius:9,color:'#087f70',fillOpacity:1}).addTo(layer.current);return}
  const shown=reports.filter(r=>valid(r)&&(severity==='All'||r.severity===severity))
  shown.forEach(r=>{const node=document.createElement('div');node.textContent=`#${r.id} · ${r.category} · ${r.area} · ${r.severity} · ${r.status}`;L.circleMarker([r.latitude,r.longitude],{radius:9,color:colors[r.severity]||'#64748b',fillOpacity:.85}).bindPopup(node).addTo(layer.current)})
  if(shown.length)map.current.fitBounds(shown.map(r=>[r.latitude,r.longitude]),{padding:[30,30],maxZoom:16})
 },[reports,point,onPick,severity])
 return <section style={{padding:16,border:'1px solid #64808066',borderRadius:16}}>
 {onPick?<><h3>Pin the issue location (optional)</h3><p>Click the actual location on the map. Do not pin your home unless the issue is there.</p></>:<><h3>Geographic complaint map</h3><p>{reports.filter(valid).length} mapped · {reports.filter(r=>!valid(r)).length} without coordinates</p><label>Severity <select value={severity} onChange={e=>setSeverity(e.target.value)}>{['All','Low','Medium','High','Critical'].map(s=><option key={s}>{s}</option>)}</select></label><p>{Object.entries(colors).map(([s,c])=><span key={s} style={{marginRight:14}}><span style={{color:c}}>●</span> {s}</span>)}</p></>}
 {onPick&&<div style={{marginBottom:12}}><button type="button" disabled={busy} onClick={search}>Search entered area</button> <button type="button" disabled={busy} onClick={locate}>Use My Current Location</button>{message&&<p role="status">{message}</p>}{results.map(r=><p key={r.place_id}><button type="button" onClick={()=>{map.current?.setView([Number(r.lat),Number(r.lon)],16);setResults([]);setMessage("Click the exact issue location to pin it.")}}>{r.display_name}</button></p>)}<small>Location search by OpenStreetMap Nominatim</small></div>}
 <div ref={host} style={{height:onPick?320:520,width:'100%',borderRadius:12,zIndex:0}}/>
 {tileError&&<p>Some map tiles could not load. Check your internet connection.</p>}
 {onPick&&point&&<p>Selected: {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)} <button type="button" onClick={()=>onPick(null)}>Clear pin</button></p>}
 </section>
}
