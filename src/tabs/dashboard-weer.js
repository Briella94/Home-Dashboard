const weatherKey='thuis.weather.v1'
function validPlace(p){
 return p&&typeof p.name==='string'&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180
}
function placeId(p){return p.lat+','+p.lon}
function savedWeather(){
 try{
  const data=JSON.parse(localStorage.getItem(weatherKey))
  const places=Array.isArray(data?.places)?data.places.filter(validPlace):[]
  const active=validPlace(data)?{name:data.name,lat:data.lat,lon:data.lon}:null
  if(active&&!places.some(p=>placeId(p)===placeId(active)))places.push(active)
  return {active,places}
 }catch{return {active:null,places:[]}}
}
function weatherPlace(){return savedWeather().active}
function weatherSettings(){
 const {active,places}=savedWeather()
 weatherCurrent.textContent=active?'Weer voor '+active.name:'Kies een Nederlandse plaats.'
 weatherOff.hidden=!active
 weatherResults.textContent=''
 savedPlaces.innerHTML=places.map((p,i)=>'<div><button type="button" aria-pressed="'+(!!active&&placeId(active)===placeId(p))+'" onclick="selectPlace(savedWeather().places['+i+'])">'+esc(p.name)+'</button><button type="button" onclick="removePlace('+i+')">Verwijderen</button></div>').join('')
}
function selectPlace(p,places=savedWeather().places){
 if(p!==null&&!validPlace(p))return false
 if(p&&!places.some(x=>placeId(x)===placeId(p)))places.push(p)
 try{
  if(places.length)localStorage.setItem(weatherKey,JSON.stringify({...p,places}))
  else localStorage.removeItem(weatherKey)
 }catch{notice('Opslaan van de weerlocatie is niet gelukt.');return false}
 weatherQuery.value=''
 weatherSettings()
 window.dashboardAlerts?.()
 scheduleCloud()
 return true
}
function removePlace(i){
 const {active,places}=savedWeather()
 const removed=places.splice(i,1)[0]
 if(!removed)return
 selectPlace(active&&placeId(removed)===placeId(active)?places[0]||null:active,places)
}
let placeAnchor=null
function closePlaceMenu(){
 document.getElementById('placeMenu')?.remove()
 placeAnchor?.setAttribute('aria-expanded','false')
 placeAnchor=null
}
function togglePlaces(anchor){
 if(placeAnchor===anchor){closePlaceMenu();return}
 closePlaceMenu()
 placeAnchor=anchor
 const menu=document.createElement('div')
 menu.id='placeMenu'
 menu.setAttribute('role','group')
 menu.setAttribute('aria-label','Weerlocatie')
 menu.innerHTML='<small>Weerlocatie</small>'
 const {active,places}=savedWeather()
 function option(name,selected,action){
  const button=document.createElement('button')
  button.type='button'
  button.textContent=name
  if(selected)button.setAttribute('aria-current','true')
  button.onclick=()=>{closePlaceMenu();action()}
  menu.appendChild(button)
 }
 for(const p of places){
  const selected=!!active&&placeId(active)===placeId(p)
  option(p.name,selected,()=>{
   if(!selected&&selectPlace(p))redraw()
   document.getElementById('dayWeather')?.focus({preventScroll:true})
  })
 }
 option('+ Plaats toevoegen',false,()=>{editNames();weatherPanel.open=true;weatherQuery.focus()})
 document.body.appendChild(menu)
 anchor.setAttribute('aria-expanded','true')
 const r=anchor.getBoundingClientRect()
 const nav=document.querySelector('nav').getBoundingClientRect()
 const bottom=nav.width>innerWidth*.8&&nav.top>0?nav.top:innerHeight
 const below=bottom-r.bottom-20,above=r.top-20
 const up=below<menu.offsetHeight&&above>below
 menu.style.maxHeight=Math.max(90,up?above:below)+'px'
 menu.style.left=Math.max(12,Math.min(innerWidth-menu.offsetWidth-12,r.right-menu.offsetWidth))+'px'
 menu.style.top=Math.max(8,up?r.top-menu.offsetHeight-8:r.bottom+8)+'px'
 menu.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();closePlaceMenu();anchor.focus();return}
  if(!['ArrowDown','ArrowUp'].includes(e.key))return
  e.preventDefault()
  const buttons=[...menu.querySelectorAll('button')]
  buttons[(buttons.indexOf(document.activeElement)+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus()
 }
 ;(menu.querySelector('[aria-current]')||menu.querySelector('button')).focus({preventScroll:true})
}
function outsidePlaceMenu(e){
 if(placeAnchor&&!placeAnchor.contains(e.target)&&!document.getElementById('placeMenu')?.contains(e.target))closePlaceMenu()
}
document.addEventListener('pointerdown',outsidePlaceMenu)
document.addEventListener('focusin',outsidePlaceMenu)
window.addEventListener('resize',closePlaceMenu)
function fitPlace(){
 const el=document.querySelector('.forecastPlace>span')
 if(!el||!el.clientWidth)return
 el.style.fontSize=''
 const size=parseFloat(getComputedStyle(el).fontSize)
 if(el.scrollWidth>el.clientWidth)el.style.fontSize=Math.max(12,Math.floor(size*el.clientWidth/el.scrollWidth))+'px'
}
const placeSizer=window.ResizeObserver?new ResizeObserver(fitPlace):null
function locationPicker(active){return '<span class="forecastPlace"><span>'+esc(active.name)+'</span></span>'}
async function findPlace(e){
 e.preventDefault()
 const q=weatherQuery.value.trim()
 if(q.length<2)return
 weatherResults.textContent='Zoeken…'
 try{
  const params=new URLSearchParams({name:q,language:'nl',countryCode:'NL',count:'8'})
  const response=await fetch('https://geocoding-api.open-meteo.com/v1/search?'+params,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)})
  if(!response.ok)throw Error()
  const data=await response.json()
  if(q!==weatherQuery.value.trim())return
  weatherResults.textContent=data.results?.length?'':'Geen plaats gevonden.'
  for(const item of data.results||[]){
   const p={name:[item.name,item.admin2!==item.name?item.admin2:'',item.admin1].filter(Boolean).join(', '),lat:item.latitude,lon:item.longitude}
   const b=document.createElement('button')
   b.type='button';b.textContent=p.name;b.onclick=()=>selectPlace(p)
   weatherResults.appendChild(b)
  }
 }catch{weatherResults.textContent='Zoeken lukt nu niet. Probeer het later opnieuw.'}
}
function weatherSymbol(code){
 const cloud='M5 16a4 4 0 0 1 0-8A6 6 0 0 1 16.7 7 4.5 4.5 0 1 1 18 16Z'
 const sun='M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0'
 if(code===0)return ['Zonnig',sun]
 if(code<=2)return ['Licht bewolkt','M7 11a4 4 0 0 1 8 0M11 2v2M2 11h2M4 4l2 2m12-2-2 2M8 21a4 4 0 0 1 0-8 5 5 0 0 1 9.5 1A3.5 3.5 0 1 1 18 21Z']
 if(code===3)return ['Bewolkt',cloud]
 if(code<=48)return ['Mist','M3 6h14M7 10h14M3 14h14M7 18h14']
 if(code>=95)return ['Onweer',cloud+'M12 11l-3 7h5l-3 5']
 if(code>=71&&code<=77||code===85||code===86)return ['Sneeuw','M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3']
 return ['Regen',cloud+'M7 19l-1 3m6-3-1 3m6-3-1 3']
}
function currentReading(current){
 if(!Number.isFinite(current?.temperature_2m)||!Number.isFinite(current?.weather_code))return ''
 const code=current.weather_code,night=current.is_day===0
 let [name,path]=weatherSymbol(code)
 if(night&&code===0){
  name='Helder'
  path='M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z'
 }else if(night&&code<=2){
  path='M4 13A7 7 0 0 1 10 2a6 6 0 0 0 7 7M8 21a4 4 0 0 1 0-8 5 5 0 0 1 9.5 1A3.5 3.5 0 1 1 18 21Z'
 }
 // Align the bottom of shorter symbols with the caption.
 const iconHeight=code===3?18:code===45||code===48?20:24
 return '<span class="liveReading"><svg class="'+(!night&&code===0?'sunny':'')+'" aria-hidden="true" viewBox="0 0 24 '+iconHeight+'"><path d="'+path+'"/></svg><span><span class="srKind">Nu '+esc(name)+' </span><strong>'+Math.round(current.temperature_2m)+'°</strong></span></span>'
}
function weatherHTML(d,day,interactive=false){
 const i=d.time.indexOf(day)
 if(i<0)return ''
 const [code,lo,hi,rain]=['weather_code','temperature_2m_min','temperature_2m_max','precipitation_probability_max'].map(k=>d[k]?.[i])
 if(![code,lo,hi].every(Number.isFinite))return ''
 const [name,path]=weatherSymbol(code)
 const svg=p=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+p+'"/></svg>'
 const temperatures=svg(path)+'<span>'+Math.round(lo)+'° / '+Math.round(hi)+'°</span>'
 const rainIcon=svg('M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13Z')
 const rainValue=Number.isFinite(rain)?rainIcon+Math.round(rain)+'%':interactive?rainIcon+'—':''
 const rainMarkup=!rainValue?'':interactive?'<button type="button" class="rain rainToggle" aria-label="Neerslagkans vandaag'+(Number.isFinite(rain)?', '+Math.round(rain)+' procent':'')+'; bekijk komende 24 uur" aria-expanded="'+hourlyRainOpen+'" aria-controls="hourlyRain" onclick="toggleHourlyRain(this)">'+rainValue+'</button>':'<span class="rain">'+rainValue+'</span>'
 return '<span class="srKind">'+name+' </span><span class="rangeTemps">'+temperatures+'</span>'+rainMarkup
}
let forecastCache,weekWeatherOpen=false,hourlyRainOpen=false
function toggleWeekWeather(details){
 weekWeatherOpen=details.open
 if(details.open&&hourlyRainOpen){
  hourlyRainOpen=false
  const panel=document.getElementById('hourlyRain')
  if(panel)panel.hidden=true
  document.querySelector('.rainToggle')?.setAttribute('aria-expanded','false')
 }
}
function toggleHourlyRain(button){
 hourlyRainOpen=!hourlyRainOpen
 const panel=document.getElementById('hourlyRain')
 if(!panel)return
 if(hourlyRainOpen){
  const week=document.querySelector('.weekWeather')
  if(week)week.open=false
  weekWeatherOpen=false
  renderWeather()
 }
 panel.hidden=!hourlyRainOpen
 button.setAttribute('aria-expanded',String(hourlyRainOpen))
}
document.addEventListener('pointerdown',event=>{
 const week=document.querySelector('.weekWeather')
 if(week?.open&&!week.contains(event.target))week.open=false
 const panel=document.getElementById('hourlyRain'),button=document.querySelector('.rainToggle')
 if(hourlyRainOpen&&panel&&!panel.contains(event.target)&&!button?.contains(event.target)){
  hourlyRainOpen=false;panel.hidden=true;button?.setAttribute('aria-expanded','false')
 }
})
function hourlyRainRows(hourly,now=new Date()){
 if(!Array.isArray(hourly?.time))return []
 const parts=Object.fromEntries(new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]))
 const start=parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':00'
 const first=hourly.time.indexOf(start)
 if(first<0)return []
 // Open-Meteo precipitation values describe the hour preceding their timestamp.
 return hourly.time.slice(first,first+24).flatMap((time,offset)=>{
  const i=first+offset+1
  if(typeof time!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:00$/.test(time)||i>=hourly.time.length)return []
  const chance=hourly.precipitation_probability?.[i],amount=hourly.precipitation?.[i]
  const probability=Number.isFinite(chance)?Math.max(0,Math.min(100,Math.round(chance))):null
  return [{date:time.slice(0,10),hour:time.slice(11,16),chance:probability,amount:Number.isFinite(amount)?Math.max(0,amount):null}]
 })
}
function renderHourlyRain(rows){
 if(!rows.length)return '<p>Neerslagverwachting tijdelijk niet beschikbaar.</p>'
 return '<div class="rainHours" role="table" aria-label="Neerslag komende 24 uur"><div class="rainSticky" role="rowgroup"><h3>Komende 24 uur</h3><div class="rainHour rainHourHead" role="row"><span role="columnheader">Vanaf</span><span role="columnheader">Kans</span><span role="columnheader">mm</span></div></div>'+rows.map((r,i)=>{
  const dayLabel=i===0?'Vandaag':r.date!==rows[i-1].date?'Morgen':''
  return '<div class="rainHour" role="row"><span role="cell">'+(dayLabel?'<small class="rainDay">'+dayLabel+'</small>':'')+r.hour+'</span><span role="cell" class="rainChance"><span class="rainTrack"><span style="width:'+(r.chance??0)+'%"></span></span><strong>'+(r.chance===null?'—':r.chance+'%')+'</strong></span><span role="cell">'+(r.amount===null?'—':r.amount.toLocaleString('nl-NL',{maximumFractionDigits:1}))+'</span></div>'
 }).join('')+'</div>'
}
function renderWeekWeather(daily){
 const entries=Array.from({length:7},(_,i)=>{
  const weather=weatherHTML(daily,key(i))
  return weather?'<li><span>'+fmt(i,{weekday:'short',day:'numeric',month:'short'})+'</span><span class="weekWeatherReading">'+weather+'</span></li>':''
 }).join('')
 return entries?'<ul>'+entries+'</ul>':'<p>Weekverwachting tijdelijk niet beschikbaar.</p>'
}
async function renderWeather(){
 if(!isHome)return
 const p=weatherPlace()
 if(!p)return
 const target=document.querySelector('.todayForecast')
 if(!target)return
 const day=key(0),id=[p.lat,p.lon,day].join('/')
 const weekTarget=document.getElementById('weekWeatherDays')
 try{
  if(!forecastCache||forecastCache.id!==id||Date.now()>=forecastCache.until){
   const params=new URLSearchParams({latitude:p.lat,longitude:p.lon,timezone:'Europe/Amsterdam',forecast_days:'8',current:'temperature_2m,weather_code,is_day',daily:'weather_code,temperature_2m_min,temperature_2m_max,precipitation_probability_max',hourly:'precipitation_probability,precipitation'})
   const result=fetch('https://api.open-meteo.com/v1/forecast?'+params,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)}).then(r=>{if(!r.ok)throw Error();return r.json()})
   forecastCache={id,result,until:Date.now()+900000}
  }
  const {daily,current,hourly}=await forecastCache.result
  if(!target.isConnected)return
  const range=target.querySelector('.dailyRange')
  const rainRows=hourlyRainRows(hourly)
  range.innerHTML=weatherHTML(daily,day,true)
  const hourlyPanel=target.querySelector('#hourlyRain')
  if(hourlyPanel)hourlyPanel.innerHTML=renderHourlyRain(rainRows)
  if(!range.innerHTML)throw Error()
  target.querySelector('.liveReading')?.remove()
  target.insertAdjacentHTML('afterbegin',currentReading(current))
  if(weekTarget)weekTarget.innerHTML=renderWeekWeather(daily)
  range.title=p.name+' · '+weatherSymbol(daily.weather_code[daily.time.indexOf(day)])[0]+' · Minimum / maximum · Hoogste neerslagkans per uur vandaag; klik voor de komende 24 uur'
 }catch{
  if(forecastCache?.id===id)forecastCache.until=Math.min(forecastCache.until,Date.now()+60000)
  if(!target.isConnected)return
  if(weekTarget)weekTarget.textContent='Weekverwachting tijdelijk niet beschikbaar.'
  const hourlyPanel=target.querySelector('#hourlyRain')
  if(hourlyPanel)hourlyPanel.textContent='Neerslagverwachting tijdelijk niet beschikbaar.'
  target.querySelector('.liveReading')?.remove()
  const range=target.querySelector('.dailyRange')
  range.textContent='Weer —';range.title='Weer tijdelijk niet beschikbaar'
 }
}
setInterval(()=>{if(!document.hidden&&!busy()&&namesDialog.hidden)renderWeather()},900000)

