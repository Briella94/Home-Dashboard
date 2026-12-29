const energyCalculatorKey='dashboard.energy.calculator.v1'
const energyUsageRows=[
 ['normal1','Stroom normaal · schijf 1','kWh'],['normal2','Stroom normaal · schijf 2','kWh'],
 ['offPeak1','Stroom dal · schijf 1','kWh'],['offPeak2','Stroom dal · schijf 2','kWh'],
 ['gas1','Gas · schijf 1','m³'],['gas2','Gas · schijf 2','m³']
]
const energyOtherRows=[
 ['days','Aantal dagen','dagen'],
 ['electricFixed','Vaste levering stroom','€/dag'],['electricNetwork','Netbeheer stroom','€/dag'],
 ['taxCredit','Vermindering energiebelasting','€/dag, positief'],
 ['gasFixed','Vaste levering gas','€/dag'],['gasNetwork','Netbeheer gas','€/dag'],
 ['exportGross','Bruto teruggeleverd','kWh'],['exportPaid','Teruglevering met vergoeding','kWh'],
 ['exportCredit','Terugleververgoeding','€/kWh, positief'],['exportFee','Variabele terugleverkosten','€/kWh'],
 ['exportDailyFee','Vaste terugleverkosten in jouw staffel','€/dag'],
 ['discountBase','Leveringskosten waarop je korting krijgt','€'],
 ['discount','Korting','%']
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
function calculateEnergy(values){
 const get=key=>energyNumber(values[key])
 const amount=key=>{
  const n=get(key)??0
  if(n<0)throw Error('Aantallen, kortingen en vergoedingen moeten positief zijn.')
  return n
 }
 let electricity=0,gas=0
 for(const [key,label] of energyUsageRows){
  const qty=amount(key+'Qty')
  if(!qty)continue
  let rate=get(key+'Total')
  if(rate==null){
   const supply=get(key+'Supply'),tax=get(key+'Tax')
   if(supply==null||tax==null)throw Error('Vul het totaaltarief in, of levering én belasting voor '+label+'.')
   rate=supply+tax
  }
  if(key.startsWith('gas'))gas+=qty*rate
  else electricity+=qty*rate
 }
 const fixed=amount('days')*((get('electricFixed')??0)+(get('electricNetwork')??0)+(get('gasFixed')??0)+(get('gasNetwork')??0)-amount('taxCredit'))
 const gross=amount('exportGross'),paid=amount('exportPaid')
 if(paid>gross)throw Error('Teruglevering met vergoeding kan niet hoger zijn dan bruto teruglevering.')
 const exportCost=gross*(get('exportFee')??0)+amount('days')*(get('exportDailyFee')??0)-paid*amount('exportCredit')
 const percentage=amount('discount')
 if(percentage>100)throw Error('Korting kan maximaal 100% zijn.')
 const discount=amount('discountBase')*percentage/100
 return {electricity,gas,fixed,exportCost,discount,total:electricity+gas+fixed+exportCost-discount}
}
function renderEnergyTab(){
 head.innerHTML='<div class="refreshTitle"><h1>Energie</h1>'+refreshIcon+'</div>'
 board.innerHTML='<div class="energyPage">'+(energyCardMarkup()||'<section class="energyMeterCard"><h2>P1-meter</h2><button class="border" onclick="editNames();energyMeterPanel.open=true">Meter instellen</button></section>')+
  (energyMeterAddress()?'<section class="energyMeterCard"><h2>Meterstanden en historie</h2><p id="energyRegisterReadings">Meterstanden ophalen…</p>'+
  '<p>Per dag het verschil tussen de eerste en laatste opgeslagen stand. Thuis meet zolang de app zichtbaar is en de meter bereikbaar is. De historie blijft in deze browser bewaard.</p><ul id="energyHistory"><li>Historie ophalen…</li></ul></section>':'')+'</div>'
 showEnergyDays(energyMeterAddress())
 refreshEnergyCard()
}
function showEnergyCalculation(values){
 const target=document.getElementById('energyCalculationResult')
 try{
  const c=calculateEnergy(values)
  const rows=[['Stroom',c.electricity],['Gas',c.gas],['Vaste posten na belastingvermindering',c.fixed],
   ['Netto terugleverkosten',c.exportCost],['Korting',-c.discount],['Totaal voor deze invoer',c.total]]
  target.innerHTML='<dl>'+rows.map(([name,value])=>'<dt>'+name+'</dt><dd>'+energyEuro.format(value)+'</dd>').join('')+'</dl>'
  return true
 }catch(error){target.textContent=error.message;return false}
}
function saveEnergyCalculation(event){
 event.preventDefault()
 const values=Object.fromEntries(new FormData(event.currentTarget))
 if(!showEnergyCalculation(values))return
 try{localStorage.setItem(energyCalculatorKey,JSON.stringify(values))}
 catch{notice('Berekening gelukt. Opslaan op dit apparaat mislukt.')}
}

function mountEnergySettings(){
 const meterPanel=document.getElementById('energyMeterPanel')
 if(!meterPanel)return
 const panel=document.createElement('details')
 panel.className='settingsBox'
 const saved=energyValues()
 const field=(key,label)=>'<label>'+label+'<input name="'+key+'" type="text" inputmode="decimal" autocomplete="off"></label>'
 const usage=energyUsageRows.map(([key,label,unit])=>'<fieldset><legend>'+label+'</legend>'+
  field(key+'Qty','Gefactureerd ('+unit+')')+field(key+'Total','Totaaltarief €/'+unit)+
  '<details><summary>Of vul levering en belasting in</summary>'+field(key+'Supply','Levering €/'+unit)+field(key+'Tax','Belasting €/'+unit)+'</details></fieldset>').join('')
 const extra=energyOtherRows.map(([key,label,unit])=>field(key,label+' ('+unit+')')).join('')
 panel.innerHTML='<summary>Energie · tarieven en kosten</summary>'+
  '<form class="energyMeterCard" id="energyCalculator" onsubmit="saveEnergyCalculation(event)"><h2>Kosten berekenen</h2>'+
  '<p>Reken per periode met gelijke tarieven en regels. Vul de afgenomen hoeveelheden in die je leverancier na eventuele saldering factureert, verdeeld over de schijven van je contract. De live meterstand is cumulatief.</p>'+
  '<div class="energyFields">'+usage+'</div><h3>Vaste kosten, teruglevering en korting</h3><div class="energyFields">'+extra+'</div>'+
  '<p><small>Gebruik bedragen inclusief btw waar van toepassing. Vul óf het totaaltarief in óf levering plus belasting. Lege overige posten tellen als nul. Bereken periodes met verschillende tarieven apart.</small></p>'+
  '<button class="primary" type="submit">Berekenen en opslaan</button><div id="energyCalculationResult" aria-live="polite"></div></form>'
 const form=panel.querySelector('form')
 meterPanel.after(panel)
 for(const field of form.querySelectorAll('input'))field.value=saved[field.name]??''
 if(Object.keys(saved).length)showEnergyCalculation(saved)
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountEnergySettings,{once:true})
else mountEnergySettings()
