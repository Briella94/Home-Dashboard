// Weather notices for the saved home location. No device location is requested.
window.dashboardAlerts=(()=>{
 const zone='Europe/Amsterdam'
 const localDay=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:zone})
 const localTime=t=>new Date(t).toLocaleTimeString('nl-NL',{timeZone:zone,hour:'2-digit',minute:'2-digit'})
 const when=(t,now)=>(localDay(t)===localDay(now)?'':new Date(t).toLocaleDateString('nl-NL',{weekday:'short',timeZone:zone})+' ')+localTime(t)
 const shades={Moderate:'geel',Severe:'oranje',Extreme:'rood'}
 const symbol=snow=>'<svg viewBox="0 0 32 32" aria-hidden="true"><path d="'+(snow?'M16 2v28M12 5l4 4 4-4M12 27l4-4 4 4M4 9l24 14M4 14l6-1-2-6M24 25l-2-6 6-1M4 23L28 9M8 25l2-6-6-1M28 14l-6-1 2-6':'M14 5Q16 1 18 5L30 26Q31 29 27 29H5Q1 29 2 26ZM16 12v7m0 5v.1')+'"/></svg>'
 const link='https://www.knmi.nl/nederland-nu/weer/waarschuwingen'
 function parse(xml){
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  if(doc.documentElement.localName!=='feed')throw Error()
  const rows=[]
  for(const entry of doc.getElementsByTagNameNS('*','entry')){
   const field=k=>entry.getElementsByTagNameNS('*',k)[0]?.textContent.trim()||''
   if(field('language')&&!field('language').toLowerCase().startsWith('nl')&&[...doc.getElementsByTagNameNS('*','entry')].some(other=>other.getElementsByTagNameNS('*','language')[0]?.textContent.toLowerCase().startsWith('nl')&&other.getElementsByTagNameNS('*','identifier')[0]?.textContent===field('identifier')))continue
   if(field('status')!=='Actual'||!['Alert','Update'].includes(field('message_type')||field('msgType')||'Alert'))continue
   const level=shades[field('severity')]
   if(!level)continue
   const start=Date.parse(field('onset')||field('effective')||field('sent')),end=Date.parse(field('expires'))
   if(!Number.isFinite(start)||!Number.isFinite(end))throw Error()
   rows.push({level,start,end,area:field('areaDesc'),event:field('event')})
  }
  return rows
 }
 function warnings(rows,home,now){
  const normalize=s=>s.toLowerCase().replace(/[- ]/g,'').replace('fryslân','friesland').replace('northbrabant','noordbrabant').replace('northholland','noordholland').replace('southholland','zuidholland')
  const province=normalize(home.name.split(',').pop().trim())
  const groups=new Map()
  for(const r of rows){
   if(r.end<=now)continue
   const id=r.level+'|'+r.event+'|'+r.start+'|'+r.end
   if(!groups.has(id))groups.set(id,{...r,areas:new Set(),events:new Set()})
   const g=groups.get(id)
   g.areas.add(r.area)
   if(r.event)g.events.add(r.event)
  }
  return [...groups.values()].filter(g=>[...g.areas].some(a=>normalize(a).includes(province))).sort((a,b)=>Object.values(shades).indexOf(b.level)-Object.values(shades).indexOf(a.level)||a.start-b.start).map(g=>{
   const areas=[...g.areas].sort().join(', ')
   return '<a class="alertCard '+g.level+'" href="'+link+'" rel="noopener noreferrer" target="_blank">'+symbol(false)+'<strong>Code '+g.level+'</strong> · '+esc(when(g.start,now)+' – '+when(g.end,now))+'<div>'+esc([...g.events].join(' · '))+'</div><div>'+esc(areas)+'</div><small>KNMI via MeteoAlarm ↗</small></a>'
  }).join('')
 }
 function frost(hourly,home,now){
  if(localTime(now)<'16:00')return ''
  const day=localDay(now),next=new Date(Date.parse(day)+86400000).toISOString().slice(0,10)
  const temps=hourly.time.map((t,i)=>t>=day+'T18:00'&&t<=next+'T08:00'&&t>=day+'T'+localTime(now).slice(0,2)+':00'?hourly.temperature_2m[i]:null).filter(Number.isFinite)
  const low=Math.min(...temps)
  if(!(low<0))return ''
  return '<div class="alertCard frost">'+symbol(true)+'<strong>Vannacht vorst · '+low.toLocaleString('nl-NL')+' °C</strong><div>Leg vanavond het scherm over de voorruit.</div><small>'+esc(home.name.split(',')[0])+'</small></div>'
 }
 let cached,minute
 async function request(url){
  const res=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)})
  if(!res.ok)throw Error()
  return res
 }
 async function loadAlerts(){
  const url='https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-netherlands'
  return parse(await (await request(url)).text())
 }
 async function update(){
  const box=document.getElementById('weatherAlerts')
  if(!box||document.hidden||dashboard.hidden)return
  const p=savedWeather().basePlace
  if(!p)return
  const now=Date.now(),night=localTime(now)>='16:00',id=placeId(p)+localDay(now)+night
  if(minute===Math.floor(now/60000)&&box.dataset.loaded===id)return
  minute=Math.floor(now/60000)
  box.dataset.loaded=id
  if(!cached||cached.id!==id||now>=cached.until){
   const params=new URLSearchParams({latitude:p.lat,longitude:p.lon,timezone:zone,hourly:'temperature_2m',forecast_days:2})
   const hourly=night?request('https://api.open-meteo.com/v1/forecast?'+params).then(r=>r.json()).then(x=>x.hourly):null
   cached={id,until:now+900000,data:Promise.allSettled([loadAlerts(),hourly])}
  }
  const [cap,hours]=await cached.data
  if(!box.isConnected||box.dataset.loaded!==id)return
  const warning=cap.status==='fulfilled'?warnings(cap.value,p,now):'<a class="alertError" href="'+link+'" target="_blank" rel="noopener noreferrer">Waarschuwingen niet geladen · Bekijk KNMI ↗</a>'
  const snow=hours.value?.time&&hours.value?.temperature_2m?frost(hours.value,p,now):''
  box.innerHTML=warning+snow
 }
 document.addEventListener('visibilitychange',update)
 return update
})()
