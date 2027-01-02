const energyMeterKey='dashboard.energy.p1.v1'
let energyPending=false
const exportThreshold=300
const exportHoldMs=30000
let exportState=null
function updateDashboardExport(ip,sample,now=Date.now()){
 const badge=document.getElementById('homeExport')
 // Never keep a stale reading across a different meter or a long interruption.
 if(!ip||exportState&&(exportState.ip!==ip||now-exportState.lastSeen>=exportHoldMs))exportState=null
 if(ip&&sample&&sample.watts<=-exportThreshold){
  exportState={ip,lastSeen:now,belowSince:null}
 }else if(exportState){
  if(sample)exportState.lastSeen=now
  if(exportState.belowSince===null)exportState.belowSince=now
  if(now-exportState.belowSince>=exportHoldMs)exportState=null
 }
 if(!badge)return
 badge.hidden=!exportState
 if(!badge.hidden)badge.querySelector('span').textContent=sample&&sample.watts<0
  ?energyReadingFormat.format(Math.round(-sample.watts))+' W teruglevering'
  :'Teruglevering controleren…'
}
function energyMeterAddress(){
 try{return localStorage.getItem(energyMeterKey)||''}catch{return ''}
}
function validEnergyMeterAddress(value){
 if(!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value))return false
 const [a,b,...rest]=value.split('.').map(Number)
 return [a,b,...rest].every(n=>n<=255)&&
  (a===10||(a===172&&b>=16&&b<=31)||(a===192&&b===168))
}
function prepareEnergyMeter(){
 energyMeterIp.value=energyMeterAddress()
 energyMeterStatus.textContent=energyMeterIp.value?'Meter ingesteld op dit apparaat.':''
}
async function readEnergySample(ip){
 if(!validEnergyMeterAddress(ip))throw Error('IP')
 const address=ip.split('.').map(Number).join('.')
 const response=await fetch('http://'+address+'/api/v1/data',{
  cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(6000)
 })
 if(!response.ok)throw Error('Meter')
 const data=await response.json()
 if(typeof data.active_power_w!=='number'||!Number.isFinite(data.active_power_w))throw Error('Meting')
 const counters=Object.fromEntries(energyRegisters.map(([key])=>[key,Number.isFinite(data[key])?data[key]:null]))
 return {at:Date.now(),watts:data.active_power_w,counters}
}
function energyPowerLabel(watts){
 const power=Math.round(watts)
 const label=power>0?'Nu afnemen':power<0?'Nu terugleveren':'Geen netto stroom'
 return label+' · '+Math.abs(power).toLocaleString('nl-NL')+' W'
}
async function saveEnergyMeter(event){
 event.preventDefault()
 const ip=energyMeterIp.value.trim()
 if(ip&&!validEnergyMeterAddress(ip)){
  energyMeterStatus.textContent='Vul een lokaal IP-adres in, bijvoorbeeld 192.168.1.13.'
  return
 }
 try{
  if(ip)localStorage.setItem(energyMeterKey,ip)
  else localStorage.removeItem(energyMeterKey)
 }catch{energyMeterStatus.textContent='Opslaan mislukt.';return}
 if(!ip){updateDashboardExport('',null);energyMeterStatus.textContent='Energiekaart uitgezet.';return}
 energyMeterStatus.textContent='Meter testen…'
 try{
  const sample=await readEnergySample(ip)
  if(energyMeterAddress()===ip){
   energyMeterStatus.textContent='Meter bereikbaar · '+energyPowerLabel(sample.watts)
   showAndStoreEnergy(ip,sample)
  }
 }catch{
  if(energyMeterAddress()===ip)energyMeterStatus.textContent='Thuis kan de meter niet uitlezen. Controleer thuiswifi en Chrome-toestemming voor lokaal netwerk.'
 }
}
async function refreshEnergyCard(){
 const target=document.getElementById('energyMeterReading')
 const ip=energyMeterAddress()
 if(!ip)updateDashboardExport(ip,null)
 if(!ip||document.hidden||!namesDialog.hidden||energyPending)return
 energyPending=true
 try{
  const sample=await readEnergySample(ip)
  if(target?.isConnected&&energyMeterAddress()===ip)target.textContent=energyPowerLabel(sample.watts)
  if(energyMeterAddress()===ip){
   updateDashboardExport(ip,sample)
   showAndStoreEnergy(ip,sample)
  }
 }catch{
  if(energyMeterAddress()===ip)updateDashboardExport(ip,null)
  if(target?.isConnected&&energyMeterAddress()===ip)target.textContent='Meter niet bereikbaar'
 }finally{energyPending=false}
}
function energyCardMarkup(){
 return energyMeterAddress()?'<section class="energyMeterCard"><h2>Energie</h2><p id="energyMeterReading">Meter ophalen…</p></section>':''
}
setInterval(refreshEnergyCard,10000)

const energyRegisters=[
 ['total_power_import_t1_kwh','Afname T1','kWh'],
 ['total_power_import_t2_kwh','Afname T2','kWh'],
 ['total_power_export_t1_kwh','Teruglevering T1','kWh'],
 ['total_power_export_t2_kwh','Teruglevering T2','kWh'],
 ['total_power_import_kwh','Totale afname','kWh'],
 ['total_power_export_kwh','Totale teruglevering','kWh'],
 ['total_gas_m3','Gas','m³']
]
const energyDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'})
const energyDateLabel=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',weekday:'long',day:'numeric',month:'long',year:'numeric'})
const energyTime=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit'})
const energyReadingFormat=new Intl.NumberFormat('nl-NL',{maximumFractionDigits:3})
let energyDatabase
function openEnergyDatabase(){
 if(!energyDatabase)energyDatabase=new Promise((resolve,reject)=>{
  const request=indexedDB.open('thuis-energy',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('days',{keyPath:['ip','day']})
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 }).catch(error=>{energyDatabase=null;throw error})
 return energyDatabase
}
async function recordEnergyDay(ip,sample){
 const database=await openEnergyDatabase()
 const day=energyDay.format(sample.at)
 return new Promise((resolve,reject)=>{
  const transaction=database.transaction('days','readwrite')
  const days=transaction.objectStore('days')
  const request=days.get([ip,day])
  request.onsuccess=()=>{
   const stored=request.result
   if(!stored){days.put({ip,day,first:sample,last:sample});return}
   if(sample.at<stored.first.at)days.put({...stored,first:sample})
   else if(sample.at-stored.last.at>=60000)days.put({...stored,last:sample})
  }
  transaction.oncomplete=()=>resolve()
  transaction.onabort=()=>reject(transaction.error)
 })
}
async function readEnergyDays(ip){
 const database=await openEnergyDatabase()
 return new Promise((resolve,reject)=>{
  const request=database.transaction('days').objectStore('days').getAll(IDBKeyRange.bound([ip,''],[ip,'9999-12-31']))
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 })
}
function energyDifference(first,last,keys){
 const differences=keys.map(key=>{
  const a=first.counters[key],b=last.counters[key]
  return !Number.isFinite(a)||!Number.isFinite(b)||b<a?null:b-a
 })
 return differences.every(value=>value!==null)?differences.reduce((sum,value)=>sum+value,0):null
}
async function showAndStoreEnergy(ip,sample){
 const readings=document.getElementById('energyRegisterReadings')
 if(readings){
  const registers=energyRegisters.filter(([key])=>Number.isFinite(sample.counters[key]))
  if(!registers.length)readings.textContent='Geen meterstanden beschikbaar.'
  else{
   const list=document.createElement('dl')
   registers.forEach(([key,label,unit])=>{
    const term=document.createElement('dt'),value=document.createElement('dd')
    term.textContent=label
    value.textContent=energyReadingFormat.format(sample.counters[key])+' '+unit
    list.append(term,value)
   })
   readings.replaceChildren(list)
  }
 }
 try{
  await recordEnergyDay(ip,sample)
  await showEnergyDays(ip)
 }catch{
  const history=document.getElementById('energyHistory')
  if(history)history.textContent='Meterhistorie opslaan is mislukt.'
 }
}
async function showEnergyDays(ip){
 const history=document.getElementById('energyHistory')
 if(!history||!ip)return
 try{
  const days=await readEnergyDays(ip)
  if(!history.isConnected||energyMeterAddress()!==ip)return
  if(typeof showMeasuredEnergyCosts==='function')showMeasuredEnergyCosts(days)
  if(!days.length){history.textContent="Nog geen meterstanden opgeslagen.";return}
  const groups=[
   [['total_power_import_kwh'],['total_power_import_t1_kwh','total_power_import_t2_kwh']],
   [['total_power_export_kwh'],['total_power_export_t1_kwh','total_power_export_t2_kwh']],
   [['total_gas_m3']]
  ]
  history.replaceChildren(...days.reverse().map(({first,last})=>{
   const row=document.createElement('li')
   const title=document.createElement('strong')
   title.textContent=energyDateLabel.format(first.at)
   const times=document.createElement('small')
   times.textContent=' · '+energyTime.format(first.at)+(first.at===last.at?'':'–'+energyTime.format(last.at))
   const totals=document.createElement('dl')
   groups.forEach(([primary,fallback],index)=>{
    const difference=first.at===last.at?null:energyDifference(first,last,primary)??(fallback?energyDifference(first,last,fallback):null)
    const label=document.createElement('dt'),value=document.createElement('dd')
    label.textContent=['Stroom afgenomen','Teruggeleverd','Gas'][index]
    value.textContent=difference===null?'—':energyReadingFormat.format(difference)+(index===2?' m³':' kWh')
    totals.append(label,value)
   })
   row.append(title,times,totals)
   return row
  }))
 }catch{
  if(history?.isConnected)history.textContent='Meterhistorie opslaan of lezen is mislukt.'
 }
}

