const energyMeterKey='dashboard.energy.p1.v1'
let energyPending=false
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
async function readEnergyPower(ip){
 if(!validEnergyMeterAddress(ip))throw Error('IP')
 const address=ip.split('.').map(Number).join('.')
 const response=await fetch('http://'+address+'/api/v1/data',{
  cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(6000)
 })
 if(!response.ok)throw Error('Meter')
 const data=await response.json()
 if(typeof data.active_power_w!=='number'||!Number.isFinite(data.active_power_w))throw Error('Meting')
 return data.active_power_w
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
 if(!ip){energyMeterStatus.textContent='Energiekaart uitgezet.';return}
 energyMeterStatus.textContent='Meter testen…'
 try{
  const watts=await readEnergyPower(ip)
  if(energyMeterAddress()===ip)energyMeterStatus.textContent='Meter bereikbaar · '+energyPowerLabel(watts)
 }catch{
  if(energyMeterAddress()===ip)energyMeterStatus.textContent='Thuis kan de meter niet uitlezen. Controleer thuiswifi en Chrome-toestemming voor lokaal netwerk.'
 }
}
async function refreshEnergyCard(){
 const target=document.getElementById('energyMeterReading')
 const ip=energyMeterAddress()
 if(!target||!ip||document.hidden||!namesDialog.hidden||energyPending)return
 energyPending=true
 try{
  const watts=await readEnergyPower(ip)
  if(target.isConnected&&energyMeterAddress()===ip)target.textContent=energyPowerLabel(watts)
 }catch{
  if(target.isConnected&&energyMeterAddress()===ip)target.textContent='Meter niet bereikbaar'
 }finally{energyPending=false}
}
function energyCardMarkup(){
 return energyMeterAddress()?'<section class="energyMeterCard"><h2>Energie</h2><p id="energyMeterReading">Meter ophalen…</p></section>':''
}
setInterval(refreshEnergyCard,10000)
