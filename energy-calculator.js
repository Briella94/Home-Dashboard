const energyCalculatorKey='dashboard.energy.calculator.v1'
const energyUsageRows=[
 ['normal1','Stroom normaal','kWh'],['offPeak1','Stroom dal','kWh'],['gas1','Gas','m³']
]
const energyOtherRows=[
 ['electricFixed','Vaste levering stroom','€/dag'],['electricNetwork','Netbeheer stroom','€/dag'],
 ['taxCredit','Vermindering energiebelasting','€/dag'],
 ['gasFixed','Vaste levering gas','€/dag'],['gasNetwork','Netbeheer gas','€/dag'],
 ['exportCredit','Vergoeding voor overschot t/m 2026','€/kWh'],
 ['exportDailyFee','Vaste terugleverkosten t/m 2026 volgens je staffel','€/dag'],
 ['exportCredit2027','Terugleververgoeding vanaf 2027','€/kWh'],
 ['exportFee','Variabele terugleverkosten vanaf 2027','€/kWh'],
 ['discount','Korting op variabele stroomlevering','%']
]
const energyEuro=new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'})
function energyValues(){
 try{return JSON.parse(localStorage.getItem(energyCalculatorKey))||{}}catch{return {}}
}
function energyNumber(value){
 const raw=String(value??'').trim()
 if(!raw)return null
 if(!/^-?\d+(?:[,.]\d+)?$/.test(raw))throw Error('Gebruik bijvoorbeeld 0,25605. Gebruik geen duizendtallenpunten.')
 const number=Number(raw.replace(',','.'))
 if(!Number.isFinite(number))throw Error('Vul een geldig getal in.')
 return number
}
function energyRate(values,key){
 const total=energyNumber(values[key+'Total'])
 const supply=energyNumber(values[key+'Supply'])
 const tax=energyNumber(values[key+'Tax'])
 return {total:total??(supply!==null&&tax!==null?supply+tax:null),supply:supply??(total!==null&&tax!==null?total-tax:null)}
}
function calculateMeasuredEnergy(values,first,last,saldering){
 const delta=(key)=>energyDifference(first,last,[key])
 let normal=delta('total_power_import_t2_kwh'),offPeak=delta('total_power_import_t1_kwh')
 const gross=delta('total_power_export_kwh')??energyDifference(first,last,['total_power_export_t1_kwh','total_power_export_t2_kwh'])
 const gas=delta('total_gas_m3')
 if(normal===null||offPeak===null||gross===null)throw Error('Er zijn twee metingen nodig met de standen voor normaal, dal en teruglevering.')
 const normalRate=energyRate(values,'normal1'),offPeakRate=energyRate(values,'offPeak1'),gasRate=energyRate(values,'gas1')
 if(normalRate.total===null||offPeakRate.total===null||(gas>0&&gasRate.total===null))throw Error('Vul de ontbrekende stroom- of gastarieven in.')
 const amount=key=>energyNumber(values[key])??0
 const days=(last.at-first.at)/86400000
 const fixed=days*(amount('electricFixed')+amount('electricNetwork')+amount('gasFixed')+amount('gasNetwork')-amount('taxCredit'))
 const imported=normal+offPeak
 const netShare=saldering&&imported?(imported-Math.min(imported,gross))/imported:1
 normal*=netShare
 offPeak*=netShare
 const electricity=normal*normalRate.total+offPeak*offPeakRate.total
 const gasCost=gas===null?null:gas*(gasRate.total??0)
 const exportCost=saldering
  ?days*amount('exportDailyFee')-Math.max(0,gross-imported)*amount('exportCredit')
  :gross*(amount('exportFee')-amount('exportCredit2027'))
 const percentage=amount('discount')
 const discountMissing=percentage>0&&(normalRate.supply===null||offPeakRate.supply===null)
 const discount=discountMissing?0:(normal*(normalRate.supply??0)+offPeak*(offPeakRate.supply??0))*percentage/100
 return {electricity,gas:gasCost,fixed,exportCost,discount,discountMissing,total:electricity+(gasCost??0)+fixed+exportCost-discount}
}
function renderEnergyTab(){
 head.innerHTML='<div class="refreshTitle"><h1>Energie</h1>'+refreshIcon+'</div>'
 board.innerHTML=`<div class="energyPage energyMonitor">
  <style>
   .energyMonitor{grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:16px;align-items:start}
   .energyMonitor .energyMeterCard{padding:20px;box-shadow:0 3px 14px #18394b0d}
   .energyMonitor .energyLive{background:#e8f4fb;color:#123e57}
   .energyMonitor .energyHeadline{font-size:clamp(1.35rem,4vw,2rem);font-weight:750;margin:12px 0}
   .energyMonitor .energyDaily{grid-column:1/-1}
   .energyMonitor .energyRows{list-style:none;padding:0;margin:8px 0 0}
   .energyMonitor .energyRows li{padding:12px 0;border-bottom:1px solid var(--ui-line)}
   .energyMonitor .energyRows li:last-child{border-bottom:0}
   .energyMonitor dl{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;margin:10px 0 0}
   .energyMonitor dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}
   .energyMonitor small{color:inherit;opacity:.78}
  </style>
  ${energyMeterAddress()?'<section class="energyMeterCard energyLive"><h2>Stroom op dit moment</h2><p class="energyHeadline" id="energyMeterReading">Meter ophalen…</p><details><summary>Meterstanden</summary><div id="energyRegisterReadings">Meterstanden ophalen…</div></details></section>':'<section class="energyMeterCard"><h2>Stroom op dit moment</h2><button class="border" onclick="editNames();energyMeterPanel.open=true">P1-meter instellen</button></section>'}
  ${energyCostCard()}
  ${energyMeterAddress()?'<section class="energyMeterCard energyDaily"><h2>Per dag</h2><small>Gemeten tussen de tijden bij elke dag.</small><ul class="energyRows" id="energyHistory"><li>Historie ophalen…</li></ul></section>':''}
 </div>`
 if(energyMeterAddress())showEnergyDays(energyMeterAddress())
 else document.getElementById('energyMeasuredCosts').textContent='Stel je P1-meter in om kosten te kunnen schatten.'
 refreshEnergyCard()
}
function energyCostBreakdown(c){
 return [['Stroom',c.electricity],['Gas',c.gas],['Vaste kosten na belastingvermindering',c.fixed],
  ['Netto terugleverkosten',c.exportCost],['Korting',-c.discount]]
}
function energyCostRows(rows){
 return '<dl>'+rows.map(([name,value])=>'<dt>'+name+'</dt><dd>'+(value===null?'Geen meting':energyEuro.format(value||0))+'</dd>').join('')+'</dl>'
}
function energyCostCard(){
 return '<section class="energyMeterCard"><h2>Geschatte energiekosten</h2><div id="energyMeasuredCosts"><p>Wachten op meterstanden…</p></div><button class="border" onclick="editNames();document.getElementById(\'energyCostSettings\').open=true">Tarieven instellen</button></section>'
}
function showMeasuredEnergyCosts(days){
 const target=document.getElementById('energyMeasuredCosts')
 if(!target)return
 const latest=days.at(-1)
 const first=latest&&days.find(row=>row.day.slice(0,7)===latest.day.slice(0,7)).first
 const last=latest?.last
 if(!first||first.at===last.at){target.textContent='Er zijn nog te weinig metingen voor deze maand.';return}
 try{
  const saldering=latest.day<'2027-01-01'
  const costs=calculateMeasuredEnergy(energyValues(),first,last,saldering)
  const date=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',dateStyle:'medium',timeStyle:'short'})
  target.innerHTML='<p class="energyHeadline">'+energyEuro.format(costs.total||0)+'</p><small>'+date.format(first.at)+' – '+date.format(last.at)+'</small>'+
   energyCostRows(energyCostBreakdown(costs))+
   (saldering?'<small>Saldering is geschat over deze meetperiode en naar verhouding verdeeld over normaal en dal.</small>':'')+
   (costs.discountMissing?'<p><small>Voor korting zijn ook de leveringstarieven nodig.</small></p>':'')
 }catch(error){target.textContent=error.message}
}
function saveEnergyCalculation(event){
 event.preventDefault()
 const values=Object.fromEntries(new FormData(event.currentTarget))
 const status=document.getElementById('energyCalculationResult')
 try{
  for(const key of Object.keys(values))energyNumber(values[key])
  const discount=energyNumber(values.discount)??0
  if(discount<0||discount>100)throw Error('Vul een korting tussen 0 en 100% in.')
  localStorage.setItem(energyCalculatorKey,JSON.stringify({...energyValues(),...values}))
  status.textContent='Tarieven opgeslagen.'
 }catch(error){status.textContent=error.message}
}

function mountEnergySettings(){
 const meterPanel=document.getElementById('energyMeterPanel')
 if(!meterPanel)return
 const panel=document.createElement('details')
 panel.className='settingsBox'
 panel.id='energyCostSettings'
 const saved=energyValues()
 const field=(key,label)=>'<label>'+label+'<input name="'+key+'" type="text" inputmode="decimal" autocomplete="off"></label>'
 const usage=energyUsageRows.map(([key,label,unit])=>'<fieldset><legend>'+label+'</legend>'+
  field(key+'Total','Totaaltarief €/'+unit)+
  '<details><summary>Levering en belasting</summary>'+field(key+'Supply','Levering €/'+unit)+field(key+'Tax','Belasting €/'+unit)+'</details></fieldset>').join('')
 const extra=energyOtherRows.map(([key,label,unit])=>field(key,label+' ('+unit+')')).join('')
 panel.innerHTML='<summary>Energie · tarieven en kosten</summary>'+
  '<form class="energyMeterCard" id="energyCalculator" onsubmit="saveEnergyCalculation(event)"><h2>Contracttarieven</h2>'+
  '<p>Thuis schat je kosten automatisch op basis van de gemeten afname en teruglevering.</p>'+
  '<div class="energyFields">'+usage+'</div><h3>Vaste kosten, teruglevering en korting</h3><div class="energyFields">'+extra+'</div>'+
  '<p><small>Gebruik bedragen inclusief btw waar van toepassing. Vul het totaaltarief in, of levering plus belasting. De schatting rekent met één tarief per soort afname. Lege overige posten tellen als nul.</small></p>'+
  '<button class="primary" type="submit">Tarieven opslaan</button><div id="energyCalculationResult" aria-live="polite"></div></form>'
 const form=panel.querySelector('form')
 meterPanel.after(panel)
 for(const field of form.querySelectorAll('input'))field.value=saved[field.name]??''
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountEnergySettings,{once:true})
else mountEnergySettings()
