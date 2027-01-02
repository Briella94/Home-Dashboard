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
const energyTariffKey='dashboard.energy.tariffs.v2'
const energyTariffFields=[...energyUsageRows.flatMap(([key])=>['Total','Supply','Tax'].map(part=>key+part)),...energyOtherRows.map(([key])=>key)]
function validTariffDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false
 const date=new Date(value+'T00:00:00Z')
 return !Number.isNaN(date.valueOf())&&date.toISOString().slice(0,10)===value
}
function tariffValues(raw){
 return Object.fromEntries(energyTariffFields.filter(key=>typeof raw?.[key]==='string'||typeof raw?.[key]==='number').map(key=>[key,String(raw[key])]))
}
function energyTariffHistory(){
 try{
  const saved=JSON.parse(localStorage.getItem(energyTariffKey))
  if(saved&&Array.isArray(saved.periods))return {
   baseline:tariffValues(saved.baseline),
   periods:saved.periods.filter(p=>validTariffDate(p?.from)).map(p=>({from:p.from,values:tariffValues(p.values)})).sort((a,b)=>a.from.localeCompare(b.from))
  }
  return {baseline:tariffValues(JSON.parse(localStorage.getItem(energyCalculatorKey))),periods:[]}
 }catch{return {baseline:{},periods:[]}}
}
function tariffsAt(history,day,inclusive=true){
 const values={...history.baseline}
 for(const period of history.periods)if(inclusive?period.from<=day:period.from<day)Object.assign(values,period.values)
 return values
}
function energyValues(day=energyDay.format(Date.now())){
 return tariffsAt(energyTariffHistory(),day)
}
function tariffHistoryWithDate(history,from,values){
 if(!validTariffDate(from))throw Error('Kies een geldige ingangsdatum.')
 const previous=tariffsAt(history,from,false),changes={}
 for(const key of energyTariffFields){
  const next=energyNumber(values[key]),old=energyNumber(previous[key])
  if(next!==old)changes[key]=String(values[key]??'').trim()
 }
 const periods=history.periods.filter(p=>p.from!==from)
 periods.push({from,values:changes})
 return {baseline:history.baseline,periods:periods.sort((a,b)=>a.from.localeCompare(b.from))}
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
 return {total:supply!==null&&tax!==null?supply+tax:total,supply:supply??(total!==null&&tax!==null?total-tax:null)}
}
function calculateMeasuredEnergy(values,first,last,saldering,allocation=null){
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
 const netShare=saldering?(allocation?.netShare??(imported?(imported-Math.min(imported,gross))/imported:1)):1
 normal*=netShare
 offPeak*=netShare
 const electricity=normal*normalRate.total+offPeak*offPeakRate.total
 const gasCost=gas===null?null:gas*(gasRate.total??0)
 const exportCost=saldering
  ?days*amount('exportDailyFee')-(allocation?gross*allocation.excessShare:Math.max(0,gross-imported))*amount('exportCredit')
  :gross*(amount('exportFee')-amount('exportCredit2027'))
 const percentage=amount('discount')
 const discountMissing=percentage>0&&(normalRate.supply===null||offPeakRate.supply===null)
 const discount=discountMissing?0:(normal*(normalRate.supply??0)+offPeak*(offPeakRate.supply??0))*percentage/100
 return {electricity,gas:gasCost,fixed,exportCost,discount,discountMissing,total:electricity+(gasCost??0)+fixed+exportCost-discount}
}
// Dutch tariff changes take effect at local midnight, including summer time.
function tariffMidnight(day){
 const target=Date.parse(day+'T00:00:00Z')
 const format=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
 let instant=target
 for(let i=0;i<2;i++){
  const p=Object.fromEntries(format.formatToParts(instant).map(x=>[x.type,x.value]))
  instant+=target-Date.parse(p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':'+p.second+'Z')
 }
 return instant
}
function energySampleAt(samples,at){
 const exact=samples.find(sample=>sample.at===at)
 if(exact)return {sample:exact,estimated:false}
 const before=samples.filter(sample=>sample.at<at).at(-1)
 const after=samples.find(sample=>sample.at>at)
 if(!before||!after)throw Error('Geen metingen rond de tariefwijziging.')
 const fraction=(at-before.at)/(after.at-before.at)
 const counters=Object.fromEntries([...new Set([...Object.keys(before.counters),...Object.keys(after.counters)])].map(key=>{
  const a=before.counters[key],b=after.counters[key]
  return [key,Number.isFinite(a)&&Number.isFinite(b)&&b>=a?a+(b-a)*fraction:null]
 }))
 return {sample:{at,counters},estimated:true}
}
function calculateDatedEnergy(history,samples){
 const ordered=[...samples].sort((a,b)=>a.at-b.at)
 const first=ordered[0],last=ordered.at(-1)
 if(!first||!last||first.at===last.at)throw Error('Er zijn nog te weinig metingen voor deze maand.')
 const changes=[...new Set([...history.periods.filter(p=>Object.keys(p.values).length).map(p=>p.from),'2027-01-01'])].map(tariffMidnight).filter(t=>t>first.at&&t<last.at).sort((a,b)=>a-b)
 const points=[{sample:first,estimated:false},...changes.map(at=>energySampleAt(ordered,at)),{sample:last,estimated:false}]
 const total={electricity:0,gas:null,fixed:0,exportCost:0,discount:0,discountMissing:false,total:0,estimatedBoundary:points.some(p=>p.estimated),periodCount:points.length-1}
 // Keep the existing monthly proportional saldering estimate across rate changes before 2027.
 const oldPoints=points.filter(p=>p.sample.at<=tariffMidnight('2027-01-01'))
 let allocation=null
 if(oldPoints.length>1){
  const start=oldPoints[0].sample,end=oldPoints.at(-1).sample
  const imported=energyDifference(start,end,['total_power_import_t1_kwh','total_power_import_t2_kwh'])
  const gross=energyDifference(start,end,['total_power_export_kwh'])??energyDifference(start,end,['total_power_export_t1_kwh','total_power_export_t2_kwh'])
  if(imported!==null&&gross!==null)allocation={netShare:imported?(imported-Math.min(imported,gross))/imported:1,excessShare:gross?Math.max(0,gross-imported)/gross:0}
 }
 for(let i=0;i<points.length-1;i++){
  const start=points[i].sample,end=points[i+1].sample,day=energyDay.format(start.at),saldering=day<'2027-01-01'
  const costs=calculateMeasuredEnergy(tariffsAt(history,day),start,end,saldering,saldering?allocation:null)
  for(const key of ['electricity','fixed','exportCost','discount','total'])total[key]+=costs[key]
  if(costs.gas!==null)total.gas=(total.gas??0)+costs.gas
  total.discountMissing||=costs.discountMissing
 }
 return total
}
// Calendar ranges use Amsterdam midnight, never the first recorded day as a calendar start.
function energyMonthStart(day,offset=0){
 const date=new Date(day.slice(0,7)+'-01T00:00:00Z')
 date.setUTCMonth(date.getUTCMonth()+offset)
 return date.toISOString().slice(0,10)
}
function energyCalendarRanges(now=Date.now()){
 const day=energyDay.format(now)
 return {
  today:{from:tariffMidnight(day),to:now},
  month:{from:tariffMidnight(energyMonthStart(day)),to:now},
  previous:[1,2,3].map(offset=>({from:tariffMidnight(energyMonthStart(day,-offset)),to:tariffMidnight(energyMonthStart(day,1-offset))}))
 }
}
function energyRangeCosts(history,samples,range){
 const ordered=[...samples].filter(s=>Number.isFinite(s.at)).sort((a,b)=>a.at-b.at)
 if(!ordered.length)throw Error('Geen meterstanden.')
 const from=Math.max(range.from,ordered[0].at),to=Math.min(range.to,ordered.at(-1).at)
 if(from>=to)throw Error('Geen metingen voor deze periode.')
 const first=energySampleAt(ordered,from),last=energySampleAt(ordered,to)
 const costs=calculateDatedEnergy(history,[first.sample,...ordered.filter(s=>s.at>from&&s.at<to),last.sample])
 return {...costs,from,to,partial:from>range.from||to<range.to,estimatedBoundary:costs.estimatedBoundary||first.estimated||last.estimated}
}
function renderEnergyTab(){
 head.innerHTML='<div class="refreshTitle"><h1>Energie</h1>'+refreshIcon+'</div><button class="border" onclick="editNames();document.getElementById(\'energyCostSettings\').open=true">Tarieven instellen</button>'
 board.innerHTML=`<div class="energyPage energyMonitor">
  <div class="energyTop">
  ${energyMeterAddress()?'<section class="energyMeterCard energyLive"><h2>Stroom op dit moment</h2><p class="energyHeadline" id="energyMeterReading">Meter ophalen…</p><details><summary>Meterstanden</summary><div id="energyRegisterReadings">Meterstanden ophalen…</div></details></section>':'<section class="energyMeterCard energyLive"><h2>Stroom op dit moment</h2><button class="border" onclick="editNames();energyMeterPanel.open=true">P1-meter instellen</button></section>'}
  <section class="energyMeterCard energyCosts"><h2>Geschatte energiekosten vandaag</h2><div id="energyMeasuredCosts">Wachten op meterstanden…</div></section>
  <section class="energyMeterCard energyCosts"><h2>Geschatte energiekosten deze maand</h2><div id="energyMonthCosts">Wachten op meterstanden…</div><h3>Afgelopen 3 maanden</h3><div id="energyPastCosts">Wachten op meterstanden…</div></section>
  </div>
  ${energyMeterAddress()?'<section class="energyMeterCard energyDaily"><h2>Per dag</h2><small>Gemeten tussen de tijden bij elke dag.</small><ul class="energyRows" id="energyHistory"><li>Historie ophalen…</li></ul></section>':''}
 </div>`
 if(energyMeterAddress())showEnergyDays(energyMeterAddress())
 else showMeasuredEnergyCosts([])
 refreshEnergyCard()
}
function energyCostBreakdown(c){
 return [['Stroom',c.electricity],['Gas',c.gas],['Vaste kosten na belastingvermindering',c.fixed],
  ['Netto terugleverkosten',c.exportCost],['Korting',-c.discount]]
}
function energyCostRows(rows){
 return '<dl>'+rows.map(([name,value])=>'<dt>'+name+'</dt><dd>'+(value===null?'Geen meting':energyEuro.format(value||0))+'</dd>').join('')+'</dl>'
}
function energyCostPeriodMarkup(history,samples,range,showBreakdown=true,now=Date.now()){
 try{
  const c=energyRangeCosts(history,samples,range)
  const date=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',dateStyle:'short',timeStyle:'short'})
  const incomplete=c.from>range.from|| (range.to<now-60000&&c.to<range.to) || (range.to>=now-60000&&c.to<now-120000)
  const notes=[]
  if(incomplete)notes.push('Onvolledige meetperiode.')
  if(c.estimatedBoundary)notes.push('Verbruik bij periode- of tariefgrenzen geschat.')
  if(c.gas===null)notes.push('Gas niet gemeten.')
  if(c.discountMissing)notes.push('Korting niet berekend: leveringstarieven ontbreken.')
  if(energyDay.format(c.from)<'2027-01-01')notes.push('Saldering geschat over de meetperiode.')
  return '<p class="energyHeadline">'+energyEuro.format(c.total)+'</p><small>'+date.format(c.from)+' – '+date.format(c.to)+'</small>'+
   (showBreakdown?energyCostRows(energyCostBreakdown(c)):'')+
   (notes.length?'<p class="energyNote"><small>'+notes.join(' ')+'</small></p>':'')
 }catch(error){return '<p class="energyNote">'+error.message+'</p>'}
}
function showMeasuredEnergyCosts(days,now=Date.now()){
 const target=document.getElementById('energyMeasuredCosts'),month=document.getElementById('energyMonthCosts'),past=document.getElementById('energyPastCosts')
 if(!target||!month||!past)return
 const history=energyTariffHistory(),ranges=energyCalendarRanges(now)
 const samples=days.flatMap(row=>[row.first,row.last])
 target.innerHTML=energyCostPeriodMarkup(history,samples,ranges.today,true,now)
 month.innerHTML=energyCostPeriodMarkup(history,samples,ranges.month,false,now)
 const label=new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',month:'long',year:'numeric'})
 past.innerHTML='<ul class="energyMonthHistory">'+ranges.previous.map(range=>{
  let value='Geen gegevens',note=''
  try{
   const c=energyRangeCosts(history,samples,range)
   value=energyEuro.format(c.total)
   if(c.partial)note='Onvolledige meetperiode'
   else if(c.estimatedBoundary)note='Verbruik geschat'
   if(c.gas===null)note+=(note?' · ':'')+'Gas ontbreekt'
   if(c.discountMissing)note+=(note?' · ':'')+'Korting ontbreekt'
   if(energyDay.format(c.from)<'2027-01-01')note+=(note?' · ':'')+'Saldering geschat'
  }catch(error){if(!/Geen metingen|Geen meterstanden/.test(error.message))note=error.message}
  return '<li><span>'+label.format(range.from)+'</span><strong>'+value+'</strong>'+(note?'<small>'+note+'</small>':'')+'</li>'
 }).join('')+'</ul>'
}
function loadTariffForm(form,day){
 if(!validTariffDate(day))return
 const history=energyTariffHistory(),saved=tariffsAt(history,day)
 form.elements.tariffFrom.value=day
 for(const key of energyTariffFields)form.elements[key].value=saved[key]??''
 const select=form.elements.tariffHistory
 select.replaceChildren(new Option('Kies een opgeslagen ingangsdatum',''))
 for(const period of history.periods)select.add(new Option(period.from.split('-').reverse().join('-'),period.from))
 select.value=history.periods.some(p=>p.from===day)?day:''
 for(const [key] of energyUsageRows)syncTariffTotal(form,key)
}
function syncTariffTotal(form,key){
 try{
  const supply=energyNumber(form.elements[key+'Supply'].value),tax=energyNumber(form.elements[key+'Tax'].value)
  if(supply!==null&&tax!==null)form.elements[key+'Total'].value=String(Number((supply+tax).toFixed(8))).replace('.',',')
 }catch{}
}
function saveEnergyCalculation(event){
 event.preventDefault()
 const form=event.currentTarget,values=Object.fromEntries(energyTariffFields.map(key=>[key,form.elements[key].value]))
 const status=document.getElementById('energyCalculationResult')
 try{
  for(const key of energyTariffFields)energyNumber(values[key])
  const discount=energyNumber(values.discount)??0
  if(discount<0||discount>100)throw Error('Vul een korting tussen 0 en 100% in.')
  const from=form.elements.tariffFrom.value
  const history=tariffHistoryWithDate(energyTariffHistory(),from,values)
  localStorage.setItem(energyTariffKey,JSON.stringify(history))
  loadTariffForm(form,from)
  status.textContent='Tarieven opgeslagen vanaf '+from.split('-').reverse().join('-')+'.'
 }catch(error){status.textContent=error.message}
}
function mountEnergySettings(){
 const meterPanel=document.getElementById('energyMeterPanel')
 if(!meterPanel)return
 const panel=document.createElement('details')
 panel.className='settingsBox'
 panel.id='energyCostSettings'
 const field=(key,label)=>'<label>'+label+'<input name="'+key+'" type="text" inputmode="decimal" autocomplete="off"></label>'
 const usage=energyUsageRows.map(([key,label,unit])=>'<fieldset><legend>'+label+'</legend>'+
  field(key+'Total','Totaaltarief €/'+unit)+
  '<details><summary>Levering en belasting</summary>'+field(key+'Supply','Levering €/'+unit)+field(key+'Tax','Belasting €/'+unit)+'</details></fieldset>').join('')
 const extra=energyOtherRows.map(([key,label,unit])=>field(key,label+' ('+unit+')')).join('')
 panel.innerHTML='<summary>Energie · tarieven en kosten</summary>'+
  '<form class="energyMeterCard" id="energyCalculator" onsubmit="saveEnergyCalculation(event)"><h2>Contracttarieven</h2>'+
  '<p>Kies eerst de ingangsdatum. Tarieven die niet wijzigen worden overgenomen uit de vorige periode.</p>'+
  '<div class="energyFields"><label>Ingangsdatum<input type="date" name="tariffFrom" required></label><label>Opgeslagen ingangsdatums<select name="tariffHistory"></select></label></div>'+
  '<div class="energyFields">'+usage+'</div><h3>Vaste kosten, teruglevering en korting</h3><div class="energyFields">'+extra+'</div>'+
  '<p><small>Gebruik bedragen inclusief btw waar van toepassing. Vul het totaaltarief in, of levering plus belasting. Bij beide losse tarieven wordt het totaal automatisch berekend. De schatting rekent met één tarief per soort afname. Lege overige posten tellen als nul.</small></p>'+
  '<button class="primary" type="submit">Tarieven opslaan</button><div id="energyCalculationResult" aria-live="polite"></div></form>'
 const form=panel.querySelector('form')
 meterPanel.after(panel)
 loadTariffForm(form,energyDay.format(Date.now()))
 form.elements.tariffFrom.addEventListener('change',()=>loadTariffForm(form,form.elements.tariffFrom.value))
 form.elements.tariffHistory.addEventListener('change',()=>{if(form.elements.tariffHistory.value)loadTariffForm(form,form.elements.tariffHistory.value)})
 form.addEventListener('input',event=>{
  const name=event.target.name
  for(const [key] of energyUsageRows){
   if(name===key+'Supply'||name===key+'Tax')syncTariffTotal(form,key)
   else if(name===key+'Total'){
    try{
     const total=energyNumber(event.target.value),tax=energyNumber(form.elements[key+'Tax'].value)
     if(total!==null&&tax!==null&&form.elements[key+'Supply'].value!=='')form.elements[key+'Supply'].value=String(Number((total-tax).toFixed(8))).replace('.',',')
    }catch{}
   }
  }
 })
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountEnergySettings,{once:true})
else mountEnergySettings()

