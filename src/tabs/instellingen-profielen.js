const templates=[['Mama','#f5e6df','#f3b49b'],['Papa','#e1ecef','#a9d2e3'],['Kind','#eae6f5','#c6b7ed']]
const people=[['Mijn agenda',...templates[0].slice(1)]]
let offset=0,week=false,items=[],isHome=false,extraTab=''
const viewStorageKey='thuis.view'
const base=new Date();base.setHours(12,0,0,0)
function date(n){let d=new Date(base);d.setDate(d.getDate()+n);return d}
const fmt=(n,opt)=>date(n).toLocaleDateString('nl-NL',opt), key=n=>fmt(n,{year:'numeric',month:'2-digit',day:'2-digit'}).split('-').reverse().join('-')
const reserved=new Set(['#afval','#verjaardag','#jubileum','#trouwdag','#verberg'])
const namesKey='thuis.columns.v2'
const patterns={plain:'Effen',stripe:'Strepen',dot:'Stippen',grid:'Ruitjes',pin:'Krijtstreep',linen:'Linnen',diamond:'Diamant',offset:'Rasterpunten',cross:'Kruissteek',band:'Brede banen'}
const patternKeys=['profile','work','ride','care','home']
function cleanPatterns(values){
 return patternKeys.map((_,j)=>Object.hasOwn(patterns,values?.[j])?values[j]:j===4&&Object.hasOwn(patterns,values?.[1])?values[1]:'plain')
}
let profilePatterns=people.map(()=>cleanPatterns()),sharedRide=null,sharedPattern='plain'
const safePattern=v=>Object.hasOwn(patterns,v)?v:'plain'
const patternDraft=()=>sameRide.checked?safePattern(commonPattern.value):sharedPattern
const rideSetting=v=>/^#[a-f0-9]{6}$/i.test(v)?v:null
function sharedDraft(){return sameRide.checked?rideSetting(commonRide.value):null}
function textureOptions(selected){
 return Object.entries(patterns).map(([v,t])=>'<option value="'+v+'" '+(v===selected?'selected':'')+'>'+t+'</option>').join('')
}
function textureTiles(color,selected){
 return Object.entries(patterns).map(([id,name])=>'<button type="button" value="'+id+'" aria-pressed="'+(selected===id)+'"><span style="'+paint(color,id)+'"></span>'+name+'</button>').join('')
}
let textureTarget
function setupTexture(field){
 if(!field?.parentElement||field.hidden)return
 const trigger=document.createElement('button')
 trigger.type='button'
 trigger.className='textureTrigger'
 trigger.setAttribute('aria-haspopup','dialog')
 const color=field.parentElement.querySelector('input[type=color]')
 const base=()=>color?.value||'#e8e1f7'
 function update(){
  const id=safePattern(field.value)
  trigger.innerHTML='<span style="'+paint(base(),id)+'"></span>'+patterns[id]
  trigger.setAttribute('aria-label',field.getAttribute('aria-label')+' · '+patterns[id])
 }
 trigger.onclick=()=>{
  textureTarget=field
  textureTitle.textContent=field.getAttribute('aria-label')
  textureGrid.innerHTML=textureTiles(base(),field.value)
  texturePicker.showModal()
 }
 field.hidden=true
 field.after(trigger)
 field.addEventListener('change',update)
 color?.addEventListener('input',update)
 field.updateTexture=update
 update()
}
textureGrid.onclick=e=>{
 const button=e.target.closest('button')
 if(!button||!textureTarget?.isConnected)return
 textureTarget.value=button.value
 textureTarget.dispatchEvent(new Event('input',{bubbles:true}))
 textureTarget.dispatchEvent(new Event('change',{bubbles:true}))
 texturePicker.close()
}

function patternMenu(key,name,picked){
 return '<select class="'+key+'Pattern" aria-label="Patroon '+name+'">'+Object.entries(patterns).map(([v,t])=>'<option value="'+v+'" '+(v===picked?'selected':'')+'>'+t+'</option>').join('')+'</select>'
}
function appearance(rows,i){
 const [work,ride,care]=activityPaletteValues(rows[i][6])
 const values=cleanPatterns(rows[i][7])
 const fields=[['Profielkleur',rows[i][5]||templates[i%templates.length][1]],['Werk',work],['Onderweg',ride],[careName(rows[i][4]),care]]
 return fields.map(([name,color],j)=>{
  const k=patternKeys[j]
  if(k==='work')return '<div class="workSwatch"><label>Werk<input type="color" class="workColor" value="'+color+'"></label><div class="workTextures"><div>Thuis'+patternMenu('home','thuiswerken',values[4])+'</div><div>Kantoor'+patternMenu('work','kantoor',values[1])+'</div></div></div>'
  return '<div class="'+k+'Swatch"><label>'+name+'<input type="color" class="'+k+'Color" value="'+color+'">'+'</label>'+patternMenu(k,name,values[j])+'</div>'
 }).join('')
}
function activityPaletteValues(pair){
 return ['#dceee4','#d6eafc','#e8e1f7'].map((fallback,i)=>/^#[0-9a-f]{6}$/i.test(pair?.[i])?pair[i]:fallback)
}
let activityColors=people.map(()=>activityPaletteValues())
let profileColors=people.map(()=>null)
let childProfiles=people.map(()=>false)
let agendaProfiles=people.map(()=>true),rosterTypes=people.map(()=>'none'),childOptions=false
const rosterLabels={none:'Geen werk- of opvangrooster',work:'Werk',daycare:'Opvang',school:'School'}
const isCareRoster=type=>type==='daycare'||type==='school'
const agendaColumns=()=>people.flatMap((_,i)=>agendaProfiles[i]===false?[]:[i])
let extras=people.map(()=>[])
const hasChildProfiles=()=>childProfiles.some(Boolean)
function updateChildNavigation(){applyTabVisibility()}
function loadProfileOptions(saved){
 agendaProfiles=people.map((_,i)=>saved?.agendaProfiles?.[i]!==false)
 rosterTypes=people.map((_,i)=>{
  const type=saved?.rosterTypes?.[i]
  if(typeof type==='string'&&Object.hasOwn(rosterLabels,type))return type
  return childProfiles[i]?saved?.daycare?.[i]?.label==='School'?'school':'daycare':'work'
 })
 childOptions=typeof saved?.childOptions==='boolean'?saved.childOptions:hasChildProfiles()
 daycare=people.map((_,i)=>readCarePlan(saved?.daycare?.[i]?.label==='School'&&!saved?.school?null:saved?.daycare?.[i],'Opvang'))
 school=people.map((_,i)=>readCarePlan(saved?.school?.[i]??(saved?.daycare?.[i]?.label==='School'?saved.daycare[i]:null),'School'))
}
function profileOptions(){return {agendaProfiles,rosterTypes,childOptions,school}}
const workDays=['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag' ]
const blankWork=()=>({days:Array(7).fill(null),changes:{},sick:{}})
let daycare=people.map(()=>readCarePlan()),school=people.map(()=>readCarePlan(null,'School')),careDraft=[],schoolDraft=[]
let work=people.map(blankWork),workDraft=[],selectedShift
const defaults=templates.map(p=>p[0])
const tagFor=name=>'#'+name.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}_]/gu,'')
const tag=i=>tagFor(people[i][0])
function nameError(names){
 if(!Array.isArray(names)||!names.length||names.some(n=>typeof n!=='string'||n.length>32||tagFor(n)==='#'))return 'Geef elk profiel een naam met letters of cijfers.'
 const tags=names.map(tagFor)
 if(tags.some(t=>reserved.has(t)))return 'De tags #afval, #verjaardag, #jubileum, #trouwdag en #verberg zijn gereserveerd. Kies een andere naam.'
 if(new Set(tags).size!==names.length)return 'Kies voor elk profiel een andere tag.'
 return ''
}
function useNames(names){
 people.length=0
 names.forEach((name,i)=>{
  const [,bg,accent]=templates[i%templates.length]
  const hue=(i*137)%360
  people.push([name,i<3?bg:'hsl('+hue+' 50% 92%)',i<3?accent:'hsl('+hue+' 55% 78%)'])
 })
}
function parseExtras(text){
 return [...new Set(text.normalize('NFC').toLowerCase().split(/[,;\s]+/u).filter(Boolean).map(t=>t.startsWith('#')?t:'#'+t))]
}
function validExtra(t){return /^#[\p{L}\p{N}_-]+$/u.test(t)&&!reserved.has(t)}
try{
 const saved=JSON.parse(localStorage.getItem(namesKey)||'null')
 const names=saved?.names??JSON.parse(localStorage.getItem('thuis.columns.v1'))
 if(!nameError(names)){
  useNames(names)
  sharedRide=rideSetting(saved?.sharedRide)
  sharedPattern=safePattern(saved?.sharedPattern)
  profilePatterns=names.map((_,i)=>cleanPatterns(saved?.profilePatterns?.[i]))
  activityColors=names.map((_,i)=>activityPaletteValues(saved?.activityColors?.[i]))
  profileColors=names.map((_,i)=>/^#[0-9a-f]{6}$/i.test(saved?.colors?.[i])?saved.colors[i]:null)
  childProfiles=names.map((_,i)=>saved?.childProfiles?.[i]===true)
  loadProfileOptions(saved)
  work=names.map((_,i)=>readWork(saved?.work?.[i]))
  extras=names.map((_,i)=>Array.isArray(saved?.extras?.[i])?saved.extras[i].filter(t=>typeof t==='string'&&validExtra(t)):[])
 }
}catch{}
const workIcon=place=>place==='daycare'?'':uiIcon(place==='car'?'car':place==='office'?'building-2':'house','workIcon')
const placeName=x=>x.place==='car'?'Onderweg':x.place==='office'?'Kantoor':'Thuis'
function routeOptions(parts){
 const data=parts?.[0]?.[3]||{}
 const duration=v=>Number.isInteger(v)&&v>=0?v:0
 return {before:duration(data.before),after:duration(data.after),gap:data.gap==null?'auto':['auto','off'].includes(data.gap)?data.gap:duration(data.gap)}
}
function routeInfo(parts){
 if(!parts?.length)return {rides:[]}
 const route=routeOptions(parts),rides=[]
 const first=parts[0],last=parts.at(-1)
 const add=(start,end)=>{
  const clock=m=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0')
  if(start<end)rides.push([clock(start),clock(end),'car'])
 }
 if(first[2]==='office'&&route.before){
  const end=minutes(first[0])
  if(end-route.before<360)return {error:'De heenreis begint vóór 06.00. Kies een kortere rit of een latere begintijd.'}
  add(end-route.before,end)
 }
 if(first[2]!==last[2]&&route.gap!=='off'){
  const a=minutes(first[1]),b=minutes(last[0])
  let length=route.gap==='auto'?b-a:route.gap
  if(length>b-a)return {error:'De rit past niet tussen de twee werkblokken.'}
  if(first[2]==='office')add(a,a+length)
  else add(b-length,b)
 }
 if(last[2]==='office'&&route.after){
  const start=last[1]==='00:00'?1440:minutes(last[1])
  if(start+route.after>1440)return {error:'De terugreis eindigt na middernacht.'}
  add(start,start+route.after)
 }
 return {rides}
}
function careRouteInfo(parts){
 if(!parts?.length)return {rides:[]}
 const route=routeOptions(parts)
 const visits=parts.map(([a,b])=>[a,b,'office'])
 visits[0].push({...route,gap:'off'})
 return routeInfo(visits)
}
function careTravelFields(parts){
 const {before,after}=routeOptions(parts)
 return '<div class="careTravel"><label>Heen (min)<input type="number" min="0" step="1" inputmode="numeric" class="before" value="'+before+'"></label><label>Terug (min)<input type="number" min="0" step="1" inputmode="numeric" class="after" value="'+after+'"></label></div>'
}
function travelFields(parts){
 const {before,after,gap}=routeOptions(parts)
 return '<div class="travel"><b>'+workIcon('car')+' Onderweg</b><div class="rideOptions"><label>Heen (min)<input type="number" inputmode="numeric" min="0" step="1" class="before" value="'+before+'"></label><label>Tussen de blokken<select class="gapMode"><option value="auto" '+(gap==='auto'?'selected':'')+'>Hele tussenruimte</option><option value="custom" '+(typeof gap==='number'?'selected':'')+'>Aantal minuten</option><option value="off" '+(gap==='off'?'selected':'')+'>Geen rit</option></select></label><label>Rit (min)<input type="number" class="gapLength" inputmode="numeric" min="0" step="1" value="'+(typeof gap==='number'?gap:30)+'"></label><label>Terug (min)<input type="number" class="after" inputmode="numeric" min="0" step="1" value="'+after+'"></label></div><small class="rideHint"></small></div>'
}
function refreshRides(box){
 const panel=box.querySelector('.travel')
 if(!panel)return
 const parts=getParts(box)
 const first=parts[0],last=parts.at(-1)
 panel.hidden=!parts.some(p=>p[2]==='office')
 const between=first?.[2]!==last?.[2]
 const visible={before:first?.[2]==='office',after:last?.[2]==='office',gapMode:between,gapLength:between&&panel.querySelector('.gapMode').value==='custom'}
 for(const [cls,show] of Object.entries(visible)){
  const input=panel.querySelector('.'+cls)
  input.parentElement.hidden=!show
  input.disabled=!show||box.hidden
 }
 const error=shiftErrorText(parts)
 panel.querySelector('.rideHint').textContent=error||routeInfo(parts).rides.map(([a,b])=>a+' – '+b).join('  ·  ')||(between&&first[1]===last[0]?'Laat ruimte tussen de werkblokken voor reistijd.':'Geen reistijd ingepland.')
}
function shiftErrorText(parts,care=false){
 if(parts?.length){
  const data=parts[0][3]
  if(data&&[data.before,data.after,data.gap].some(v=>typeof v==='number'&&(!Number.isInteger(v)||v<0)))return 'Vul hele, positieve minuten of 0 in.'
 }
 let last=0
 for(const [a,b] of parts||[]){
  if(!a||!b||a<'06:00'||(b!=='00:00'&&b<=a))return 'Kies een begintijd vanaf 06.00 en een latere eindtijd. Gebruik 00.00 voor middernacht.'
  if(minutes(a)<last)return 'Laat het tweede blok beginnen na afloop van het eerste blok.'
  last=b==='00:00'?1440:minutes(b)
 }
 const result=care?careRouteInfo(parts):routeInfo(parts)
 if(result.error)return result.error
 return ''
}
function readWork(value){
 const row=blankWork()
 function clean(data){
  if(!Array.isArray(data))return []
  const parts=typeof data[0]==='string'?[data]:data
  const valid=parts.slice(0,2).filter(p=>Array.isArray(p)&&[p[0],p[1]].every(t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t))).map(([a,b,place])=>[a,b,place==='office'?'office':'home'])
  if(valid.length)valid[0].push(routeOptions(parts))
  return valid
 }
 const validDate=d=>/^\d{4}-\d\d-\d\d$/.test(d)
 row.days=row.days.map((_,j)=>{const parts=clean(value?.days?.[j]);return parts.length?parts:null})
 for(const [d,parts] of Object.entries(value?.changes||{}))if(validDate(d))row.changes[d]=clean(parts)
 if(Array.isArray(value?.skip))for(const d of value.skip)if(validDate(d))row.changes[d]=[]
 row.sick=Object.fromEntries(Object.keys(value?.sick||{}).filter(d=>validDate(d)&&value.sick[d]===true&&row.changes[d]?.length).map(d=>[d,true]))
 return row
}
function segments(parts,name){
 return parts.map(([a,b,place],k)=>{
  const label=name+' blok '+(k+1)
  return '<div class="segment"><div class="times">'+[a,b].map((t,j)=>'<label>'+(j?'Tot':'Van')+'<input type="time" aria-label="'+label+(j?' tot':' van')+'" value="'+t+'"></label>').join('')+'</div><div class="places">'+['home','office'].map(p=>'<button type="button" aria-pressed="'+(place===p)+'" onclick="pickPlace(this,\''+p+'\')">'+workIcon(p)+(p==='home'?'Thuis':'Kantoor')+'</button>').join('')+'</div>'+(parts.length===2?'<button type="button" class="cut" aria-label="Verwijder '+label+'" onclick="alterParts(this,'+k+')">×</button>':'')+'</div>'
 }).join('')+(parts.length<2?'<button type="button" class="plusPart" onclick="alterParts(this,-1)">＋ '+(parts.length?'Tweede blok':'Werkblok')+'</button>' :'')+travelFields(parts)
}
function isoWeek(d){
 const thursday=new Date(d+'T00:00:00Z')
 thursday.setUTCDate(thursday.getUTCDate()+3-(thursday.getUTCDay()+6)%7)
 return 1+Math.floor((thursday-Date.UTC(thursday.getUTCFullYear(),0,1))/604800000)
}
function careName(plan){return plan?.label==='School'?'School':'Opvang'}
function readCarePlan(data,label='Opvang'){
 const plan=readWork(data)
 for(const parts of [...plan.days,...Object.values(plan.changes)])for(const part of parts||[])part[2]='home'
 plan.label=label
 plan.frequency=workDays.map((_,j)=>['odd','even'].includes(data?.frequency?.[j])?data.frequency[j]:'all')
 return plan
}
function activePlan(i){
 const type=rosterTypes[i]
 return type==='work'?work[i]:type==='daycare'?daycare[i]:type==='school'?school[i]:null
}
function draftPlan(i,type){return type==='school'?schoolDraft[i]:type==='daycare'?careDraft[i]:workDraft[i]}
function scheduled(plan,d){
 const j=workIndex(d)
 if(j>=5||!plan?.days[j])return []
 const frequency=plan.frequency?.[j]
 if(frequency==='odd'&&isoWeek(d)%2===0||frequency==='even'&&isoWeek(d)%2===1)return []
 return plan.days[j]
}
function daycareSegments(parts,name){
 return parts.map(([a,b],k)=>{
  const label=name+' blok '+(k+1)
  return '<div class="segment"><div class="times">'+[a,b].map((t,j)=>'<label>'+(j?'Tot':'Van')+'<input type="time" aria-label="'+label+(j?' tot':' van')+'" value="'+t+'"></label>').join('')+'</div>'+(parts.length===2?'<button type="button" class="cut" aria-label="Verwijder '+label+'" onclick="alterParts(this,'+k+')">×</button>':'')+'</div>'
 }).join('')+(parts.length<2?'<button type="button" class="plusPart" onclick="alterParts(this,-1)">＋ '+(parts.length?'Tweede blok':'Eerste blok')+'</button>':'')+careTravelFields(parts)
}
function dayFrequency(i,j,name,type){
 const value=draftPlan(i,type).frequency[j]
 return '<div class="repeatCare"><label><input type="checkbox" aria-label="'+name+' om de week" '+(value==='all'?'':'checked')+' onchange="setFrequency(this,'+i+','+j+')">Om de week</label><select aria-label="Weekkeuze '+name+'" '+(value==='all'?'hidden':'')+' onchange="setFrequency(this,'+i+','+j+')"><option value="even">Even weken</option><option value="odd" '+(value==='odd'?'selected':'')+'>Oneven weken</option></select></div>'
}
function setFrequency(el,i,j){
 const row=el.closest('.repeatCare'),select=row.querySelector('select')
 select.hidden=!row.querySelector('input').checked
 draftPlan(i,row.closest('.shiftLine').querySelector('.parts').dataset.roster).frequency[j]=select.hidden?'all':select.value
}
function switchProfile(el,i){
 const entry=el.closest('.columnEntry')
 const old=entry.querySelector('.rosterSlot'),expanded=old.querySelector('details')?.open
 old.innerHTML=workFields(i,el.value)
 const roster=old.querySelector('details')
 if(roster)roster.open=expanded??true
 entry.querySelectorAll('.parts').forEach(refreshRides)
}
function renderParts(box,parts){
 return box.dataset?.care==='yes'?daycareSegments(parts,box.dataset.name):segments(parts,box.dataset?.name||'Werk')
}
function getParts(box){
 if(box.dataset?.care==='yes'){
  const parts=Array.from(box.querySelectorAll('.segment'),el=>[...Array.from(el.querySelectorAll('input'),input=>input.value),'home'])
  if(parts.length)parts[0].push({before:Number(box.querySelector('.careTravel .before')?.value||0),after:Number(box.querySelector('.careTravel .after')?.value||0),gap:'off'})
  return parts
 }
 const parts=[...box.querySelectorAll('.segment')].map(el=>[...Array.from(el.querySelectorAll('input'),input=>input.value),el.querySelector('.places button').getAttribute('aria-pressed')==='true'?'home':'office'])
 const panel=box.querySelector?.('.travel')
 if(panel&&parts.length){
  const value=cls=>panel.querySelector('.'+cls).value
  const gap=value('gapMode')
  parts[0].push({before:Number(value('before')),after:Number(value('after')),gap:gap==='custom'?Number(value('gapLength')):gap})
 }
 return parts
}
function pickPlace(button,place){
 const box=button.closest('.parts')
 const buttons=button.parentElement.querySelectorAll('button')
 buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String((k===0)===(place==='home'))))
 syncParts(box)
}
function alterParts(button,index){
 const box=button.closest('.parts'),parts=getParts(box)
 if(index>=0){
  const options=routeOptions(parts)
  parts.splice(index,1)
  if(parts.length)parts[0][3]=options
 }
 else if(!parts.length)parts.push(['09:00','17:00','home'])
 else{
  const end=parts[0][1]
  parts.push([end==='00:00'?'':end,end<'17:00'?'17:00':end<'21:00'?'21:00':'00:00',parts[0][2]==='home'?'office':'home'])
 }
 box.innerHTML=renderParts(box,parts)
 syncParts(box)
}
function syncParts(box){
 refreshRides(box)
 if(box===dateParts){shiftError.textContent='';return}
 const {col,day}=box.dataset
 const isChild=box.dataset.care==='yes'
 const plan=draftPlan(col,box.dataset.roster)
 if(isChild)box.closest('.shiftLine').querySelector('.frequency').hidden=box.hidden
 plan.days[day]=box.hidden?null:getParts(box)
 const count=plan.days.slice(0,5).filter(Boolean).length
 box.closest('details').querySelector('summary').textContent=(isChild?careName(plan)+' · ':'Werk · ')+(count?count+(count===1?' dag':' dagen'):'uit')
 namesError.textContent=''
}
function toggleDay(el){
 const box=el.closest('.shiftLine').querySelector('.parts')
 box.hidden=!el.checked
 if(!box.hidden&&!box.innerHTML)box.innerHTML=renderParts(box,[['09:00','17:00','home']])
 syncParts(box)
}
function workFields(i,type){
 if(type==='none')return ''
 const isChild=isCareRoster(type)
 const title=rosterLabels[type]
 const plan=draftPlan(i,type),count=plan.days.slice(0,5).filter(Boolean).length
 const lines=workDays.map((name,j)=>{
  const parts=plan.days[j]
  return '<div class="shiftLine"><label><input type="checkbox" '+(parts?'checked':'')+' onchange="toggleDay(this)">'+name+'</label>'+(isChild?'<div class="frequency" '+(parts?'':'hidden')+'>'+dayFrequency(i,j,name,type)+'</div>':'')+'<div class="parts" data-care="'+(isChild?'yes':'no')+'" data-col="'+i+'" data-day="'+j+'" data-roster="'+type+'" data-name="'+name+'" oninput="syncParts(this)" '+(parts?'':'hidden')+'>'+(parts?(isChild?daycareSegments:segments)(parts,name):'')+'</div></div>'
 }).join('')
 return '<details class="roster"><summary>'+title+' · '+(count?count+(count===1?' dag':' dagen'):'uit')+'</summary><small>Maximaal twee blokken per dag tussen 06.00 en middernacht. Tik in de dagweergave op '+title+' om alleen die datum te wijzigen.'+(isChild?' Het is nu week '+isoWeek(key(0))+' ('+(isoWeek(key(0))%2?'oneven':'even')+').':'')+'</small>'+lines+'</details>'
}
function inputs(){return Array.from(columnRows.querySelectorAll('.colName'))}
function extraInputs(){return Array.from(columnRows.querySelectorAll('.extraTags'))}
function draftActivities(i){
 return ['.workColor','.rideColor','.careColor'].map((selector,j)=>{
  const field=columnRows.querySelectorAll(selector)[i]
  return field?.type==='color'?field.value:activityPaletteValues(activityColors[i])[j]
 })
}
function draft(){
 const flags=columnRows.querySelectorAll('.isChild')
 const fields=extraInputs()
 return inputs().map((el,i)=>[el.value,fields[i].value,workDraft[i]||blankWork(),flags[i]?.checked===true,careDraft[i]||readCarePlan(),columnRows.querySelectorAll(".profileColor")[i]?.type==="color"?columnRows.querySelectorAll(".profileColor")[i].value:profileColors[i]||templates[i%templates.length][1],draftActivities(i),cleanPatterns(patternKeys.map(k=>columnRows.querySelectorAll('.'+k+'Pattern')[i]?.value)),columnRows.querySelectorAll('.inAgenda')[i].checked,columnRows.querySelectorAll('.rosterType')[i].value,schoolDraft[i],el.dataset.originalName||''])
}
function currentRows(){return people.map((p,i)=>[p[0],(extras[i]||[]).join(' '),work[i]||blankWork(),childProfiles[i]===true,daycare[i]||readCarePlan(),profileColors[i]||templates[i%templates.length][1],activityPaletteValues(activityColors[i]),cleanPatterns(profilePatterns[i]),agendaProfiles[i]!==false,rosterTypes[i],school[i],p[0]])}
function dirty(){return document.getElementById('showChildOptions').checked!==childOptions||sharedDraft()!==sharedRide||patternDraft()!==sharedPattern||JSON.stringify(draft())!==JSON.stringify(currentRows())}
function fillRows(rows){
 careDraft=rows.map(r=>readCarePlan(r[4]))
 schoolDraft=rows.map(r=>readCarePlan(r[10],'School'))
 workDraft=rows.map(r=>readWork(r[2]))
 columnRows.innerHTML=rows.map((_,i)=>'<details class="profileBox"><summary><span class="profileCaption"></span><small class="profileType"></small></summary><div class="columnEntry"><div class="row"><label>Profiel '+(i+1)+'<input class="colName" maxlength="32" required autocomplete="off"></label><button type="button" aria-label="Verwijder profiel '+(i+1)+'" onclick="removeColumn('+i+')" '+(rows.length===1?'disabled':'')+'>Verwijder</button></div><label class="childFlag childrenProfileOption"><input type="checkbox" class="isChild" aria-label="Profiel '+(i+1)+' tonen in Kinderen" '+(rows[i][3]?'checked':'')+'>Toon in Kinderen</label><label class="childFlag"><input type="checkbox" class="inAgenda" '+(rows[i][8]!==false?'checked':'')+'>Toon in agenda</label><label>Rooster<select class="rosterType" onchange="switchProfile(this,'+i+')">'+Object.entries(rosterLabels).map(([v,label])=>'<option value="'+v+'" '+(v===(rows[i][9]||'none')?'selected':'')+'>'+label+'</option>').join('')+'</select></label><div class="activityPalette">'+appearance(rows,i)+'</div><label>Extra tags<input class="extraTags" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="#werk, #ouders"></label><output></output><div class="rosterSlot">'+workFields(i,rows[i][9]||'none')+'</div></div></details>').join('')
 const fields=extraInputs()
 inputs().forEach((el,i)=>{el.value=rows[i][0];el.dataset.originalName=rows[i][11]||'';fields[i].value=rows[i][1]})
 columnRows.querySelectorAll(".parts").forEach(refreshRides)
 columnRows.querySelectorAll('.activityPalette select').forEach(setupTexture)
 namesForm.oninput()
}
function removeColumn(i){fillRows(draft().filter((_,j)=>j!==i))}
function addColumn(){fillRows([...draft(),['','']]);const el=inputs().at(-1);el.closest('.profileBox').open=true;el.focus()}
function leaveSettings(action){
 if(!namesDialog.hidden){
  if(dirty()&&!confirm('Wijzigingen in profielen weggooien?'))return
  cancelNames()
 }
 action()
}
function cancelNames(){
 namesDialog.hidden=true;dashboard.hidden=false;settingsTab.className=''
 if(!ensureVisibleView())redraw()
 if(oneDriveSession()){scheduleCloud();scheduleAddressSync()}
}
function editNames(i=0){
 if(!namesDialog.hidden)return
 namesDialog.hidden=false;dashboard.hidden=true;settingsTab.className='on';kidsTab.className=recipesTab.className=addressTab.className=energyTab.className=cleaningTab.className=''
 agenda.className='';overview.className=''
 commonPattern.innerHTML=textureOptions(sharedPattern)
 commonPattern.value=sharedPattern
 sameRide.checked=!!sharedRide
 commonRide.value=sharedRide||activityPaletteValues(activityColors[0])[1]
 setupTexture(commonPattern)
 commonPattern.updateTexture?.()
 renderTabSettings()
 document.getElementById('showChildOptions').checked=childOptions
 document.getElementById('showTomorrowCard').checked=tomorrowCardEnabled()
 fillRows(currentRows())
 document.getElementById('defaultRecipePortions').value=readDefaultRecipePortions()||''
 document.getElementById("connection").open=!token
 zoneFilter.value='';zoneOptions();weatherSettings();prepareGoogle();prepareOutlook();prepareOneDrive();prepareAgendaLayout();updateCalendarProviderOptions();prepareSpotify();prepareEnergyMeter();window.scrollTo(0,0);saveCurrentView()
}
namesForm.oninput=()=>{
 namesError.textContent=''
 const outputs=columnRows.querySelectorAll('output')
 columnRows.querySelectorAll('.profileBox').forEach((box,i)=>{
  box.querySelector('.profileCaption').textContent=box.querySelector('.colName').value.trim()||'Profiel '+(i+1)
  box.querySelector('.profileType').textContent=rosterLabels[box.querySelector('.rosterType').value]
 })
 draft().forEach(([name,text],i)=>outputs[i].textContent=[...new Set([tagFor(name),...parseExtras(text)])].join(' · '))
}
namesForm.oninvalid=e=>{const box=e.target.closest('.profileBox');if(box)box.open=true}
namesForm.onsubmit=e=>{
 e.preventDefault()
 const names=inputs().map(f=>f.value.trim())
 const error=nameError(names)
 if(error){namesError.textContent=error;return}
 const tags=extraInputs().map(el=>parseExtras(el.value))
 if(tags.flat().includes('#verberg')){namesError.textContent='De tag #verberg is gereserveerd voor verborgen afspraken.';return}
 if(tags.flat().some(t=>reserved.has(t))){namesError.textContent='De tags #afval, #verjaardag, #jubileum, #trouwdag en #verberg zijn gereserveerd voor de dagweergave.';return}
 if(!tags.flat().every(validExtra)){namesError.textContent='Gebruik letters, cijfers, streepjes of underscores in een tag.';return}
 const profiles=draft()
 const plans=profiles.map(r=>r[2])
 const flags=profiles.map(r=>r[3])
 const carePlans=profiles.map(r=>r[4]),schoolPlans=profiles.map(r=>r[10])
 const nextTypes=profiles.map(r=>r[9]),nextAgenda=profiles.map(r=>r[8]),nextChildOptions=document.getElementById('showChildOptions').checked
 for(const [i,type] of nextTypes.entries()){
  if(type==='none')continue
  const plan=draftPlan(i,type),care=isCareRoster(type)
  const bad=plan.days.slice(0,5).findIndex(p=>shiftErrorText(p,care))
  if(bad!==-1){
   namesError.textContent=names[i]+' · '+workDays[bad]+' · '+shiftErrorText(plan.days[bad],care)
   columnRows.querySelectorAll('.profileBox')[i].open=true
   columnRows.querySelectorAll('.profileBox')[i].querySelector('.roster').open=true
   return
  }
 }
 try{localStorage.setItem(namesKey,JSON.stringify({names,colors:profiles.map(r=>r[5]),sharedRide:sharedDraft(),sharedPattern:patternDraft(),profilePatterns:profiles.map(r=>r[7]),activityColors:profiles.map(r=>r[6]),extras:tags,work:plans,daycare:carePlans,childProfiles:flags,school:schoolPlans,rosterTypes:nextTypes,agendaProfiles:nextAgenda,childOptions:nextChildOptions}))}
 catch{namesError.textContent='Opslaan is niet gelukt. Controleer de lokale opslag van je browser.';return}
 renameDriveOwners(people.map(([name])=>name),names,profiles.map(r=>r[11]))
 useNames(names)
sharedRide=sharedDraft()
 sharedPattern=patternDraft()
 profilePatterns=profiles.map(r=>r[7])
 activityColors=profiles.map(r=>r[6])
 scheduleCloud(); profileColors=profiles.map(r=>r[5])
 extras=tags
 daycare=carePlans
 school=schoolPlans
 rosterTypes=nextTypes
 agendaProfiles=nextAgenda
 childOptions=nextChildOptions
 childProfiles=flags
 updateChildNavigation()
 work=plans
 cancelNames()
}
