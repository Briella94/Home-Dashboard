function workIndex(d){return (new Date(d+'T12:00').getDay()+6)%7}
function partsFor(plan,d){
 const j=workIndex(d)
 return j<5?(plan?.changes?.[d]??scheduled(plan,d)):[]
}
function workItems(n,i){
 const d=key(n)
 return people.flatMap(([name],col)=>{
  if(i!=null&&i!==col)return []
  const parts=partsFor(activePlan(col),d)
  if(isCareRoster(rosterTypes[col])){
   const visits=parts.map(([a,b])=>({date:d,a,b,place:'daycare',t:rosterLabels[rosterTypes[col]]+(i==null?' · '+name:''),col}))
   const rides=(careRouteInfo(parts).rides||[]).map(([a,b,place])=>({date:d,a,b,place,t:'Onderweg'+(i==null?' · '+name:''),col}))
   return [...visits,...rides]
  }
  const sick=!!work[col]?.sick?.[d]
  const rides=sick?[]:routeInfo(parts).rides||[]
  return [...parts,...rides].sort((a,b)=>a[0].localeCompare(b[0])).map(([a,b,place])=>({date:d,a,b,place,sick,t:(place==='car'?'Onderweg':'Werk')+(i==null?' · '+name:''),col}))
 })
}
function openShift(n,col){
 const d=key(n)
 if(workIndex(d)>=5||!partsFor(activePlan(col),d).length)return
 selectedShift={date:d,col}
 const plan=activePlan(col)
 const care=isCareRoster(rosterTypes[col])
 shiftTitle.textContent=care?careName(plan)+' aanpassen':'Werk aanpassen'
 document.getElementById('sickDay').hidden=!!care
 skipDay.textContent=care?'Geen '+careName(plan).toLowerCase()+' deze dag':'Hele dag vrij'
 if(dateParts.dataset){
  dateParts.dataset.name=care?careName(plan):'Werk'
  dateParts.dataset.care=care?'yes':'no'
 }
 const label=people[col][0]
 shiftInfo.textContent=label+' · '+new Date(d+'T12:00').toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
 dateParts.innerHTML=renderParts(dateParts,partsFor(plan,d))
 refreshRides(dateParts)
 resetDay.hidden=!Object.hasOwn(plan.changes,d)
 saveDay.textContent='Opslaan'
 dateHint.textContent='Alleen voor deze datum. Je vaste weekschema blijft hetzelfde.'
 shiftError.textContent=''
 workDialog.showModal()
}
function saveShift(mode){
 const {date:d,col}=selectedShift
 const type=rosterTypes[col],care=isCareRoster(type)
 const plans=type==='school'?school.map(p=>readCarePlan(p,'School')):care?daycare.map(p=>readCarePlan(p)):work.map(readWork)
 if(care&&mode==='sick')return
 const parts=mode==='sick'?partsFor(plans[col],d):mode==='save'?getParts(dateParts):[]
 const error=shiftErrorText(parts,care)
 if(error){shiftError.textContent=error;return}
 if(!care){
  if(mode==='sick')plans[col].sick[d]=true
  else delete plans[col].sick[d]
 }
 if(mode==='reset')delete plans[col].changes[d]
 else plans[col].changes[d]=parts
 try{localStorage.setItem(namesKey,JSON.stringify({names:people.map(p=>p[0]),colors:profileColors,activityColors,sharedRide,sharedPattern,profilePatterns,extras,work:care?work:plans,daycare:type==='daycare'?plans:daycare,childProfiles,...profileOptions(),school:type==='school'?plans:school}))}
 catch{shiftError.textContent='Opslaan is niet gelukt.';return}
 if(type==='school')school=plans
 else if(care)daycare=plans
 else work=plans
scheduleCloud(); workDialog.close();redraw();notice(mode==='reset'?'Weekschema hersteld':mode==='sick'?'Ziek gemeld voor deze dag':care?careName(plans[col])+' aangepast':'Werkdag aangepast')
}
function list(n,i){const day=key(n);return agendaItems().filter(x=>x.date===day&&!isBand(x)&&group(x).length&&(i==null||group(x).includes(i))).concat(workItems(n,i)).sort((a,b)=>a.a.localeCompare(b.a))}
