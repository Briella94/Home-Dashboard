
// Keep the visible dashboard awake, including after app switches.
;(()=>{
 if(!navigator.wakeLock?.request)return
 let lock=null,pending=false,retry=0
 function schedule(){
  clearTimeout(retry)
  if(document.visibilityState==='visible')retry=setTimeout(acquire,60000)
 }
 async function acquire(){
  if(document.visibilityState!=='visible'||pending||(lock&&!lock.released))return
  clearTimeout(retry)
  pending=true
  try{
   const current=await navigator.wakeLock.request('screen')
   lock=current
   current.addEventListener('release',()=>{
    if(lock===current){lock=null;schedule()}
   },{once:true})
   if(current.released){lock=null;schedule()}
  }catch{schedule()}
  finally{pending=false}
 }
 document.addEventListener('visibilitychange',acquire)
 window.addEventListener('pageshow',acquire)
 window.addEventListener('focus',acquire)
 acquire()
})()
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
function profileColor(i){
 return hexColor(profileColors[i])?profileColors[i]:templates[i%templates.length][1]
}
function columnTint(i){
 const color=profileColor(i)
 const depth=255-Math.min(...color.slice(1).match(/../g).map(c=>parseInt(c,16)))
 return googleShade(color,100*(1-Math.min(.52,34/depth)))
}
function uncategorizedColor(i){
 const color=profileColor(i)
 const rgb=color.slice(1).match(/../g).map(c=>parseInt(c,16))
 // Deep colors get a softer fill. Give pale colors enough depth to stand out.
 if(Math.min(...rgb)>=180)return '#'+rgb.map(c=>Math.round(c*.88).toString(16)).join('')
 return googleShade(color,28)
}
const style=i=>'style="--bg:'+columnTint(i)+';--accent:'+profileColor(i)+'"'
function esc(s){let e=document.createElement('span');e.textContent=s;return e.innerHTML}
const isWaste=x=>/(?:^|[^#\p{L}\d_])#afval(?![\p{L}\d_-])/iu.test(x.notes)
const isBirthday=x=>/(?:^|[^#\p{L}\p{N}_])#verjaardag(?![\p{L}\p{N}_-])/iu.test(x.notes)
const featured=x=>x.holiday||isWaste(x)||isBirthday(x)||isAnniversary(x)
const isBand=x=>x.allDay||x.early||featured(x)
const binIcon=uiIcon('trash-2')
const balloons=uiIcon('party-popper')
const isAnniversary=x=>/(?:^|[^#\p{L}\p{N}_])#(?:jubileum|trouwdag)(?![\p{L}\p{N}_-])/iu.test(x.notes)
const rings=uiIcon('gem')
function highlightPaint(x,compact){
 if(x.holiday){
  const color=readHolidayColor()
  return color==='#e1e9fa'?'background:#e1e9fa;color:#29446b':paint(color,'plain')
 }
 const cat=labels.get(x.category)
 // Keep featured day notices visually distinct from their Google category.
 // Their own classes provide green for waste, pink for birthdays and gold for weddings.
 if(!compact)return ''
 if(!isBirthday(x)&&!isWaste(x))return ''
 const tint=cat?googleShade(cat.color,76):isBirthday(x)?'#f8e4ee':'#e1efd5'
 return 'background-color:'+tint
}
const tomorrowWasteTitle=x=>'Morgen '+String(anniversaryTitle(x)).replace(/^Ophaaldag\b/i,'ophaaldag')
function holidayTheme(title){
 const name=title.toLowerCase()
 if(/kerst|christmas|weihnacht|noël/.test(name))return 'Christmas'
 if(/pasen|paas(?:dag|zondag|maandag)|easter|ostern|pâques/.test(name))return 'Easter'
 if(/jaarwisseling|oud(?:e)?jaars|oud\s+en\s+nieuw|nieuwjaar|new year|neujahr|nouvel an/.test(name))return 'NewYear'
 return ''
}
function highlights(n,compact=false,holidays=false,staticBadge=false,agendaOnly=false){
 const day=key(n)
 const rows=agendaItems().filter(x=>x.date===day&&!!x.holiday===holidays&&featured(x)&&!hiddenEvent(x.notes)&&(!agendaOnly||holidays||group(x).some(i=>agendaProfiles[i]!==false)))
 if(!rows.length)return ''
 return '<div class="'+(holidays?'holidayBadges':'highlights')+'">'+rows.map(x=>{
  const icons=''+(isWaste(x)?binIcon:'')+(isBirthday(x)?balloons:'')+(isAnniversary(x)?rings:'')
  const kind=(x.holiday?'Feestdag ':'')+(isWaste(x)?'Afval ':'')+(isBirthday(x)?'Verjaardag ':'')+(isAnniversary(x)?'Jubileum ':'')
  if(holidays){
   const theme=holidayTheme(x.t)
   const badgeClass='holidayBadge'+(theme?' holidayBadge'+theme:'')
   const content='<span><span class="srKind">Feestdag </span>'+esc(x.t)+'</span>'
   const style=' class="'+badgeClass+'" style="'+highlightPaint(x,compact)+'"'
   return staticBadge?'<span'+style+'>'+content+'</span>':'<button type="button"'+style+' onclick="editEvent('+agendaItems().indexOf(x)+')">'+content+'</button>'
  }
  return '<button class="'+(isAnniversary(x)?'wedding':isBirthday(x)?'birthday':'collection')+'" style="'+highlightPaint(x,compact)+'" onclick="editEvent('+agendaItems().indexOf(x)+')">'+icons+'<span><span class="srKind">'+kind+'</span>'+caption(x,anniversaryTitle(x))+bandTime(x)+'</span></button>'
 }).join('')+'</div>'
}
const hiddenEvent=notes=>/#verberg(?![\p{L}\p{N}_-])/iu.test(notes||'')
function group(x){
 if(x.trip&&isCancelledCare(x))return []
 if(hiddenEvent(x.notes))return []
 // Demo events keep their original column when a user renames it.
 const all=people.map((_,i)=>i)
 if(x.demoNotes!==undefined){
  const original=defaults.map((_,i)=>i).filter(i=>x.demoNotes.includes(tagFor(defaults[i])))
  if(!original.length||original.length===defaults.length)return all
  return original.filter(i=>i<people.length)
 }
 const tags=new Set((x.notes||'').normalize('NFC').toLowerCase().match(/#[\p{L}\p{N}_-]+/gu)||[])
 const ids=all.filter(i=>tags.has(tag(i))||(extras[i]||[]).some(t=>tags.has(t)))
 return ids.length?ids:all
}
for(let n=-14;n<=14;n++){
if(!hasChildProfiles()){
 const exampleDay=key(n)
 for(const [a,b,t] of [['09:30','10:30','Afspraak'],['12:30','13:00','Lunchpauze'],['16:00','16:45','Wandeling']]){
  items.push({date:exampleDay,a,b,t,notes:'',demoNotes:''})
 }
 continue
}
const examples=[
 [['Oma is jarig','#verjaardag'],['Vrije dag','#papa'],['Gft-container buitenzetten','#afval']],
 [['Thuiswerken','#mama'],['Opvang gesloten','#kind']],
 [['Samen vrij','#mama #papa']],
 [['Logeren bij opa en oma','#kind']],
 [['Dagje uit','#mama #kind']],
 [['Weekendje weg','']],
 []]
for(const [t,notes] of examples[(n%7+7)%7])items.push({date:key(n),t,notes,demoNotes:notes,allDay:true})
let free=[0,6].includes(date(n).getDay())
function add(a,b,t,s){items.push({date:key(n),a,b,t,notes:s,demoNotes:s})}
add('08:00','08:30','Samen ontbijten','#mama #papa #kind')
add('09:30','10:30',free?'Naar de markt':'Teamoverleg','#mama')
add('10:00','11:30',free?'Babyzwemmen':'Wandelen','#papa #kind')
add('12:30','14:00','Middagslaapje',n%2===0?'#kind #oppas':'#kind')
add('14:30','15:30',['Op bezoek bij oma','Bibliotheek','Boodschappen'][Math.abs(n)%3],n%2?'#papa':'#mama #kind')
add('17:00','17:45','Koken','#papa')

}
const configKey='thuis.google.v1'
let canReadLabels=false
let labels=new Map(),labelStatus='',labelAccess=false

const hexColor=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)
const lightKey='thuis.category.lightness'
function readLight(){
 try{
  const v=JSON.parse(localStorage.getItem(lightKey))?.percent
  if(Number.isInteger(v)&&v>=-50&&v<=100)return v
 }catch{}
 return 18
}
function previewLight(percent){
 googleLight.value=-percent
 const description=percent===0?'0% (origineel)':Math.abs(percent)+'% '+(percent>0?'lichter':'krachtiger')
 lightValue.textContent=description
 googleLight.setAttribute('aria-valuetext',description)
 for(const cat of labels.values()){
  if(!cat.source)continue
  cat.base=googleShade(cat.source,percent)
  if(!cat.custom)cat.color=cat.base
  cat.refresh?.()
 }
}
function saveLight(percent){
 try{localStorage.setItem(lightKey,JSON.stringify({percent}))}
 catch{previewLight(readLight());notice('Opslaan mislukt');return}
 previewLight(percent)
 scheduleCloud()
}
function googleShade(hex,percent=readLight()){
 const channels=hex.slice(1).match(/../g).map(pair=>parseInt(pair,16))
 const minimum=Math.min(...channels)
 const spread=Math.max(...channels)-minimum
 return '#'+channels.map(channel=>{
  // Boost toward a fully saturated color of the same hue. Leave neutrals neutral.
  const target=percent>=0?255:spread===0?channel:255*(channel-minimum)/spread
  return Math.round(channel+(target-channel)*Math.abs(percent)/100).toString(16).padStart(2,'0')
 }).join('')
}
function paint(color,pattern){
 if(!hexColor(color))return ''
 const [r,g,b]=color.slice(1).match(/../g).map(c=>parseInt(c,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
 const dark=.2126*r+.7152*g+.0722*b<.179
 const ink=dark?'#ffffff':'#000000',tint=ink+'18'
 const image={
  stripe:'repeating-linear-gradient(135deg,'+tint+' 0 2px,transparent 2px 10px)',
  dot:'radial-gradient('+tint+' 1.5px,transparent 1.6px)',
  grid:'linear-gradient('+tint+' 1px,transparent 1px),linear-gradient(90deg,'+tint+' 1px,transparent 1px)'
 }
 const line=(angle,step)=>'repeating-linear-gradient('+angle+'deg,'+tint+' 0 1px,transparent 1px '+step+'px)'
 const point=(x,y)=>'radial-gradient(circle at '+x+'px '+y+'px,'+ink+'30 1px,transparent 1.3px)'
 const weave=ink+'0c'
 image.pin=line(90,8)
 image.linen='repeating-linear-gradient(0deg,'+weave+' 0 1px,transparent 1px 5px),repeating-linear-gradient(90deg,'+weave+' 0 1px,transparent 1px 4px)'
 image.diamond=line(45,12)+','+line(135,12)
 image.offset=point(3,3)+','+point(10,10)
 image.cross='linear-gradient(35deg,transparent 46%,'+tint+' 47% 53%,transparent 54%),linear-gradient(-35deg,transparent 46%,'+tint+' 47% 53%,transparent 54%)'
 image.band='repeating-linear-gradient(135deg,'+ink+'0f 0 12px,transparent 12px 24px)'
 const sizes={dot:'9px 9px',grid:'12px 12px',offset:'14px 14px',cross:'16px 22px'}
 const size=Object.hasOwn(sizes,pattern)?sizes[pattern]:'auto'
 return 'background-color:'+color+';background-image:'+(Object.hasOwn(image,pattern)?image[pattern]:'none')+';background-size:'+size+';color:'+ink+';border-left-color:'+ink+'55;'
}
const taggedRide=x=>x.trip||x.col==null&&!featured(x)&&/(?:^|[^#\p{L}\p{N}_])#onderweg(?![\p{L}\p{N}_-])/iu.test(x.notes||'')
function eventPaint(x,i){
 if(x.place==='daycare'){
  const pattern=profilePatterns[x.col]?.[3]
  const color=activityPaletteValues(activityColors[x.col])[2]
  return color==='#e8e1f7'&&(!pattern||pattern==='plain')?'':paint(color,pattern)
 }
 if(x.col!=null||taggedRide(x)){
  const col=x.col??i??group(x)[0]
  const [office,ride]=activityPaletteValues(activityColors[col])
  return x.place==='car'||x.col==null?paint(sharedRide||ride,sharedRide?sharedPattern:profilePatterns[col]?.[2]):paint(office,profilePatterns[col]?.[x.place==='home'?4:1])
 }
 const cat=labels.get(x.category)
 if(cat)return paint(cat.color,cat.pattern)
 const ids=i==null?group(x):[i]
 return ids.length===1?paint(uncategorizedColor(ids[0]),profilePatterns[ids[0]]?.[0]):''
}
function sickLabel(title='Werk'){
 return '<s>'+esc(title)+'</s> <span class="sickLabel">'+uiIcon('thermometer')+'Ziek</span>'
}
function caption(x,title=x.t){
 if(isCancelledCare(x))return cancelledLabel(x)
 if(x.sick)return sickLabel(title)
 const name=labels.get(x.category)?.name
 return esc(title)+(name?' · '+esc(name):'')
}
const swatchFamilies=[
 ['Leisteen','e3e9ee','a6bac9','40566c'],
 ['Denim','dce9f8','94b7df','305b8a'],
 ['Petrol','d5ebe9','80b9b6','216466'],
 ['Salie','e1ecdf','a0c0a3','43664d'],
 ['Oker','f6ebcf','dfbe78','815c24'],
 ['Terracotta','f5dfd4','db9e82','924b34'],
 ['Oudroze','f2dfe6','ce95aa','88445f'],
 ['Lavendel','e9e3f5','b2a1d6','5e4d88']
]
let colorTarget
function previewShade(value){
 shadeCustom.value=value
 shadePreview.style.cssText=paint(value,'plain')
 shadeCode.textContent=value.toUpperCase()
 for(const b of shadeGrid.children)b.setAttribute('aria-pressed',String(b.value===value))
}
namesDialog.onclick=e=>{
 const field=e.target
 if(!field.matches('input[type=color]'))return
 e.preventDefault()
 colorTarget=field
 shadeTitle.textContent=field.closest('label')?.textContent.trim()||'Google-categorie'
 shadeGrid.innerHTML=['Licht','Gedempt','Diep'].map((tone,i)=>swatchFamilies.map(row=>{
  const value='#'+row[i+1],name=row[0]+' · '+tone
  return '<button type="button" value="'+value+'" title="'+name+'" aria-label="'+name+'" style="'+paint(value,'plain')+'"></button>'
 }).join('')).join('')
 previewShade(field.value)
 shadePicker.showModal()
}
shadeGrid.onclick=e=>{if(e.target.value)previewShade(e.target.value)}
shadeCustom.oninput=()=>previewShade(shadeCustom.value)
shadeApply.onclick=()=>{
 const field=colorTarget
 shadePicker.close()
 if(!field?.isConnected)return
 field.value=shadeCustom.value
 field.dispatchEvent(new Event('input',{bubbles:true}))
 field.dispatchEvent(new Event('change',{bubbles:true}))
}

function renderLabels(){
 previewLight(readLight())
 categoryRows.innerHTML=''
 categoryStatus.textContent=labelStatus||'Vink categorieën aan en verbind opnieuw met Google.'
 for(const cat of labels.values()){
  const row=document.createElement('div')
  row.className='categoryRow'
  row.innerHTML='<strong></strong><input type="text" maxlength="50" aria-label="Categorienaam op dashboard" style="flex:1;min-width:145px;padding:9px"><input type="color" aria-label="Kleur categorie"><select aria-label="Patroon">'+Object.entries(patterns).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select><button type="button">Herstel</button>'
  const [sample,alias,color,pattern,reset]=row.children
  alias.placeholder=cat.original||'Vul een naam in'
  function preview(){
   alias.value=cat.alias
   sample.textContent=cat.name||'Kleur '+cat.base.toUpperCase()
   color.value=cat.color;pattern.value=cat.pattern
   sample.style.cssText=paint(cat.color,cat.pattern)
   pattern.updateTexture?.()
  }
  row.onchange=()=>{
   try{localStorage.setItem(cat.key,JSON.stringify({alias:alias.value.trim(),color:color.value===cat.base?null:color.value,pattern:pattern.value}))}
   catch{notice('Opslaan mislukt');preview();return}
   cat.alias=alias.value.trim();cat.name=cat.alias||cat.original
   cat.custom=color.value!==cat.base
   scheduleCloud();cat.color=color.value;cat.pattern=pattern.value;preview()
  }
  reset.onclick=()=>{alias.value='';color.value=cat.base;pattern.value='plain';row.onchange()}
  cat.refresh=preview
  preview();categoryRows.appendChild(row);setupTexture(pattern)
 }
}
async function loadLabels(){
 const calendarAtStart=config.calendar
 const login=loginNo
 labelStatus='Categorieën ophalen…'
 try{
  const url=new URL('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(config.calendar||'primary'))
  url.searchParams.set('eventLabelVersion','1')
  url.searchParams.set('fields','id,summary,labelProperties(eventLabels(id,name,backgroundColor))')
  const request=()=>fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)})
  let response=await request()
  if(response.status===400&&login===loginNo){url.searchParams.delete('eventLabelVersion');response=await request()}
  if(!response.ok)throw Error()
  const data=await response.json()
  if(login!==loginNo||calendarAtStart!==config?.calendar)return
  const next=new Map()
  for(const entry of data.labelProperties?.eventLabels||[]){
   if(!entry.id||!hexColor(entry.backgroundColor))continue
   const key='thuis.category.'+encodeURIComponent(data.id)+'.'+entry.id
   let value
   try{value=JSON.parse(localStorage.getItem(key))}catch{}
   const base=googleShade(entry.backgroundColor)
   const alias=typeof value?.alias==='string'?value.alias.trim().slice(0,50):''
   const original=entry.name?.trim()||''
   next.set(entry.id,{key,source:entry.backgroundColor,custom:hexColor(value?.color),base,alias,original,name:alias||original,color:hexColor(value?.color)?value.color:base,pattern:Object.hasOwn(patterns,value?.pattern)?value.pattern:'plain'})
  }
  labels=next
  const count=[...labels.values()].filter(c=>c.original).length
  labelStatus=(data.summary||'Gekoppelde agenda')+' · '+(labels.size?count+' van '+labels.size+' kleuren met een naam van Google. Een eigen naam geldt alleen voor het dashboard.':'Google geeft geen categorieën door.')
 }catch{
  if(login!==loginNo||calendarAtStart!==config?.calendar)return
  labelStatus='Categorieën ophalen mislukt. Controleer de leesrechten voor agenda’s.'
 }
 if(!namesDialog.hidden)renderLabels()
 else if(loaded&&!pending)repaint()
}

const categoryScope='https://www.googleapis.com/auth/calendar.calendars.readonly'
const scope='https://www.googleapis.com/auth/calendar.events.readonly'
const writeScope='https://www.googleapis.com/auth/calendar.events'
const demoItems=items
let config=null,token='',until=0,requestNo=0,loginNo=0,loaded='',pending='',statusText='',expiryTimer,canWriteAgenda=false
try{
 const saved=JSON.parse(localStorage.getItem(configKey))
 if(saved&&typeof saved.calendar==='string')config={calendar:saved.calendar,categories:!!saved.categories,cloud:!!saved.cloud,write:!!saved.write,calendarList:true}
}catch{}
if(config){
 items=[];statusText='Google Agenda · niet verbonden'
 // Keep the existing Google connection if both providers were previously linked.
 if(outlookConnection){
  outlookConnection=null
  try{localStorage.removeItem(outlookKey)}catch{}
 }
}
function updateSyncStrip(){
 syncStrip.hidden=(!config&&!oneDriveSession())||(!syncText.textContent&&!cloudHint.textContent)
}
function updateCalendarProviderOptions(){
 document.getElementById('connection').hidden=!!outlookConnection
 outlookPanel.hidden=!!config
 prepareStorageOptions()
}
function googleStatus(value){
 updateCalendarProviderOptions()
 statusText=value
 googleInfo.textContent=value
 const routine=value.startsWith('Google Agenda ·')||value==='Agenda ophalen…'
 syncText.textContent=routine?'':value
 updateSyncStrip()
 connectAgain.hidden=!config||!!token||!!persistentSession()
 disconnectBtn.hidden=!config
}
const holidayKey='thuis.holidays.v1'
function readHolidayColor(){
 try{
  const color=JSON.parse(localStorage.getItem(holidayKey))?.color
  if(hexColor(color))return color.toLowerCase()
 }catch{}
 return '#e1e9fa'
}
const holidayCalendars=[
 ['Nederland','nl.dutch'],
 ['België','nl.be'],
 ['Duitsland','de.german'],
 ['Egypte','en.eg'],
 ['Frankrijk','fr.french'],
 ['Verenigd Koninkrijk','en.uk']
].map(([name,id])=>[name,id+'#holiday@group.v.calendar.google.com'])
const validHolidayId=id=>typeof id==='string'&&/^[^\s/:@]+@[^\s/:@]+$/.test(id)
function holidayIds(){
 try{
  const saved=JSON.parse(localStorage.getItem(holidayKey))
  const ids=Array.isArray(saved?.ids)?saved.ids:[saved?.id]
  return [...new Set(ids.filter(validHolidayId))]
 }catch{return []}
}
function selectedHolidayIds(){
 const choices=[...holidayChoices.querySelectorAll('input:checked')].map(input=>input.value)
 const custom=holidayField.value.split(/\r?\n/).map(id=>id.trim()).filter(Boolean)
 return [...new Set([...choices,...custom])]
}
function saveHolidays(){
 const ids=selectedHolidayIds()
 if(ids.some(id=>!validHolidayId(id)||id===config?.calendar)){
  holidayInfo.textContent='Gebruik aparte Agenda-ID’s voor feestdagen, één per regel.';return
 }
 try{
  if(ids.length||holidayColor.value!=='#e1e9fa')localStorage.setItem(holidayKey,JSON.stringify({ids,color:holidayColor.value}))
  else localStorage.removeItem(holidayKey)
 }catch{holidayInfo.textContent='Opslaan mislukt.';return}
 requestNo++;pending='';loaded='';items=items.filter(x=>!x.holiday)
 holidayInfo.textContent=!ids.length?'Feestdagen uitgezet.':token?'Feestdagen ophalen…':'Opgeslagen. Verbind met Google om de feestdagen te zien.'
 scheduleCloud();resumeSync()
}
function prepareGoogle(){
 const ids=holidayIds()
 holidayChoices.innerHTML='<legend>Kies een of meer feestdagenkalenders</legend>'+holidayCalendars.map(([name,id])=>
  '<label><input type="checkbox" value="'+id+'"'+(ids.includes(id)?' checked':'')+'> '+name+'</label>').join('')
 holidayField.value=ids.filter(id=>!holidayCalendars.some(([,preset])=>preset===id)).join('\n')
 holidayCustom.open=!!holidayField.value
 holidayColor.value=readHolidayColor()
 useDrive.checked=!!config?.cloud
 useLabels.checked=!!config?.categories;renderLabels()
 useAgendaWrite.checked=!!config?.write
 calendarField.value=config?.calendar||''
 googleStatus(statusText||'Nog niet verbonden. Je ziet nu voorbeeldafspraken.')
}
function openGoogleConnectionSettings(){
 editNames()
 document.getElementById('connection').open=true
 connectBtn.focus()
}
// One-time handoff for an in-tab app update. Never put Google credentials in the URL or Drive.
const updateAccessKey='thuis.updateAccess.v1'
function discardUpdateAccess(){
 try{sessionStorage.removeItem(updateAccessKey)}catch{}
}
function stageUpdateAccess(update){
 discardUpdateAccess()
 if(!config||!token||until<=Date.now())return true
 try{
  sessionStorage.setItem(updateAccessKey,JSON.stringify({
   update,created:Date.now(),config,token,until,canReadLabels,driveOn,canWriteAgenda,calendarListAccess
  }))
  setTimeout(discardUpdateAccess,60000)
  return true
 }catch{return false}
}
function restoreUpdateAccess(update){
 let data
 try{
  const raw=sessionStorage.getItem(updateAccessKey)
  sessionStorage.removeItem(updateAccessKey)
  data=JSON.parse(raw)
 }catch{return false}
 const now=Date.now()
 if(!update||!config||data?.update!==update||!Number.isFinite(data.created)||
    data.created>now||now-data.created>60000||
    !Number.isFinite(data.until)||data.until<=now||
    typeof data.token!=='string'||!data.token||
    !['calendar','categories','cloud','write'].every(k=>config[k]===data.config?.[k]))return false
 token=data.token
 refreshCleaningAccess(token)
 canWriteAgenda=config.write===true&&data.canWriteAgenda===true
 until=data.until
 calendarListAccess=data.calendarListAccess===true
 if(calendarListAccess)loadGoogleCalendars()
 canReadLabels=config.categories===true&&data.canReadLabels===true
 labelAccess=canReadLabels
 driveOn=config.cloud===true&&data.driveOn===true
 expiryTimer=setTimeout(expireAccess,until-now)
 googleStatus('Agenda ophalen…')
 if(labelAccess)loadLabels()
 else if(config.categories)labelStatus='Geen leestoegang voor categorieën.'
 if(config.cloud&&!driveOn)cloudMessage('Drive is niet verbonden. Instellingen blijven lokaal.')
 return true
}
function clearAccess(keepAppointments=false){
 clearCleaningAccess()
 calendarListAccess=false;googleCalendars=[];calendarListRequest++
 discardUpdateAccess()
 driveOn=false;canReadLabels=false;cloudMessage('');clearTimeout(cloudTimer);clearTimeout(addressSyncTimer)
 labels.clear();labelStatus='';labelAccess=false;categoryRows.innerHTML='';categoryStatus.textContent=''
 clearTimeout(expiryTimer)
 token='';canWriteAgenda=false;until=0;pending='';requestNo++;loginNo++
 if(!keepAppointments){loaded='';items=[]}
 detailText.textContent=''
 if(detail.open)detail.close()
}
function repaint(){
 if(!namesDialog.hidden)return
 const clock=isHome&&board.querySelector('.homeClockGroup')
 if(!clock){redraw();return}
 const holidays=highlights(0,false,true,true)
 if(clock.lastHolidays!==holidays){
  clock.querySelector('.holidayBadges')?.remove()
  if(holidays)clock.insertAdjacentHTML('beforeend',holidays)
  clock.lastHolidays=holidays
 }
 mountDrives()
 updateToday(new Date(),true)
}
function disableAgendaWrite(){
 if(useAgendaWrite.checked||!config?.write)return
 const draft={...config,write:false}
 try{localStorage.setItem(configKey,JSON.stringify(draft))}
 catch{useAgendaWrite.checked=true;googleStatus('Opslaan mislukt.');return}
 config=draft
 canWriteAgenda=false
}
function newEventButton(n){
 if(config?.write!==true&&!outlookConnection?.write)return ''
 return '<button class="border" type="button" onclick="openNewEvent('+n+')">＋ Afspraak</button>'
}
let eventDraft=null,eventSaving=false
function toggleEventTimes(form){
 const allDay=form.elements.allDay.checked
 const times=document.getElementById('newEventTimes')
 times.hidden=allDay
 times.style.display=allDay?'none':''
 for(const field of times.querySelectorAll('input'))field.disabled=allDay
 form.elements.travelOut.disabled=form.elements.travelBack.disabled=allDay
}
function openNewEvent(n){
 const googleAvailable=config?.write&&canWriteAgenda&&token&&until>Date.now()
 const outlookAvailable=outlookConnection?.write
 if(!googleAvailable&&!outlookAvailable){
  if(outlookConnection){editNames();outlookPanel.open=true;return}
  editNames()
  document.getElementById('connection').open=true
  googleStatus('Vink Afspraken toevoegen vanuit Thuis aan en verbind opnieuw met Google.')
  return
 }
 const form=newEventDialog.querySelector('form')
 form.reset()
 prepareAppointmentFields(form)
 form.elements.day.value=key(n)
 form.elements.startTime.value='09:00'
 form.elements.endTime.value='10:00'
 toggleEventTimes(form)
 eventDraft=null
 newEventStatus.textContent=''
 newEventCalendar.replaceChildren()
 if(googleAvailable&&multiCalendarMode()){
  for(const entry of agendaLayout.calendars){
   const calendar=googleCalendars.find(item=>item.id===entry.id)
   if(writableGoogleCalendar(calendar))newEventCalendar.add(new Option(googleCalendarLabel(calendar),calendar.id))
  }
  if([...newEventCalendar.options].some(option=>option.value===agendaLayout.defaultCalendar))newEventCalendar.value=agendaLayout.defaultCalendar
 }else if(googleAvailable)newEventCalendar.add(new Option(config.calendar||'Primaire Google-agenda','google'))
 if(outlookAvailable)newEventCalendar.add(new Option('Outlook Agenda','outlook'))
 if(!newEventCalendar.options.length){
  openGoogleAgendaSettings()
  calendarListStatus.textContent='Selecteer ten minste één agenda waarin je afspraken mag opslaan.'
  return
 }
 newEventDialog.showModal()
}
function googleEventTimes(day,start,end,allDay){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return null
 const midnight=new Date(day+'T00:00:00Z')
 if(!Number.isFinite(+midnight)||midnight.toISOString().slice(0,10)!==day)return null
 if(allDay){
  midnight.setUTCDate(midnight.getUTCDate()+1)
  return {start:{date:day},end:{date:midnight.toISOString().slice(0,10)}}
 }
 const validTime=/^(?:[01]\d|2[0-3]):[0-5]\d$/
 if(!validTime.test(start)||!validTime.test(end)||end<=start)return null
 const from=new Date(day+'T'+start),to=new Date(day+'T'+end)
 if(!Number.isFinite(+from)||!Number.isFinite(+to)||hhmm(from)!==start||hhmm(to)!==end||from>=to)return null
 return {start:{dateTime:from.toISOString()},end:{dateTime:to.toISOString()}}
}
async function createGoogleEvent(event){
 event.preventDefault()
 if(eventSaving)return
 const form=event.currentTarget,fields=form.elements
 const summary=fields.title.value.trim()
 const times=googleEventTimes(fields.day.value,fields.startTime.value,fields.endTime.value,fields.allDay.checked)
 if(!summary||!times){newEventStatus.textContent='Vul een titel en geldige tijden op dezelfde dag in.';return}
 const description=agendaEventDescription(fields)
 if(!multiCalendarMode()&&fields.provider.value==='outlook'){
  await createOutlookEvent(form,summary,description,times)
  return
 }
 if(!config?.write||!canWriteAgenda||!token||until<=Date.now()){
  if(config&&persistentSession())await refreshPersistentGoogle()
  if(eventSaving)return
  if(!config?.write||!canWriteAgenda||!token||until<=Date.now()){
   newEventStatus.textContent='Google-toegang verlopen of alleen-lezen. Kopieer je tekst en verbind opnieuw via Instellingen.'
   return
  }
 }
 const calendar=multiCalendarMode()?fields.provider.value:(config.calendar||'primary')
 if(multiCalendarMode()&&(!configuredCalendar(calendar)||!writableGoogleCalendar(googleCalendars.find(entry=>entry.id===calendar)))){
  newEventStatus.textContent='Kies een agenda waarin je afspraken mag opslaan.'
  return
 }
 const draft={summary,description,...times}
 const signature=JSON.stringify({calendar,draft})
 if(eventDraft?.signature!==signature)eventDraft={signature,id:crypto.randomUUID().replaceAll('-','')}
 const id=eventDraft.id
 const url='https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(calendar)+'/events'
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'}
 const options={headers,credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)}
 const submit=form.querySelector('button[type="submit"]')
 eventSaving=true
 submit.disabled=true
 newEventStatus.textContent='Opslaan in Google Agenda…'
 try{
  const response=await fetch(url,{...options,method:'POST',body:JSON.stringify({...draft,id})})
  if(response.status===409){
   const existing=await fetch(url+'/'+id,{...options,signal:AbortSignal.timeout(10000)})
   if(!existing.ok)throw Error('controleren')
  }else if(!response.ok){
   if(response.status===401)expireAccess()
   throw Object.assign(Error(),{status:response.status})
  }
  eventDraft=null
  newEventDialog.close()
  notice('Afspraak opgeslagen in Google Agenda.')
  pending='';requestNo++
  syncCalendar(true)
 }catch(error){
  newEventStatus.textContent=error.status===403?'Google geeft geen schrijfrecht voor deze agenda. Controleer je toestemming en agendarechten.'
   :error.status===401?'Google-toegang verlopen. Verbind opnieuw en probeer het nog eens.'
   :'Opslaan kon niet worden bevestigd. Tik opnieuw op Opslaan om dezelfde afspraak te proberen.'
 }finally{eventSaving=false;submit.disabled=false}
}
newEventDialog.addEventListener('cancel',event=>{if(eventSaving)event.preventDefault()})
function expireAccess(){
 if(config&&persistentSession()){
  if(pending){pending='';requestNo++}
  if(Date.now()-persistentLastRefresh<10000){
   clearTimeout(expiryTimer)
   expiryTimer=setTimeout(expireAccess,15000)
  }else refreshPersistentGoogle()
  return
 }
 clearAccess(true)
 googleStatus('Google-toegang verlopen · tik op de Google-knop om te vernieuwen. De laatst opgehaalde afspraken blijven zichtbaar.')
 repaint()
}
function disconnectGoogle(){
 try{localStorage.removeItem(configKey)}catch{googleStatus('Lokale instellingen konden niet worden verwijderd.');return}
 const session=persistentSession()
 forgetPersistentSession()
 if(session)persistentGoogleRequest('logout',{session}).catch(()=>{})
 clearAccess()
 config=null;items=demoItems
 calendarField.value=''
 googleStatus('Lokaal losgekoppeld. De demo is weer actief.')
 repaint()
}
function hasCalendarScope(value){
 const scopes=String(value||'').split(/\s+/)
 return scopes.includes(scope)||scopes.includes(writeScope)
}
function installGoogleAccess(response){
 const scopes=String(response.scope||'').split(/\s+/)
 token=response.access_token
 refreshCleaningAccess(token)
 calendarListAccess=scopes.includes(calendarListScope)
 if(calendarListAccess)loadGoogleCalendars()
 else if(!namesDialog.hidden)renderCalendarChoices()
 canWriteAgenda=config.write===true&&scopes.includes(writeScope)
 canReadLabels=config.categories===true&&scopes.includes(categoryScope)
 labelAccess=canReadLabels
 const newlyConnectedDrive=!driveOn&&config.cloud===true&&scopes.includes(driveScope)
 driveOn=config.cloud===true&&scopes.includes(driveScope)
 clearTimeout(expiryTimer)
 const ttl=Math.max(1,(Number(response.expires_in)||3600)-30)*1000
 until=Date.now()+ttl
 expiryTimer=setTimeout(expireAccess,ttl)
 if(config.cloud&&!driveOn)cloudMessage('Drive-toestemming ontbreekt. Instellingen blijven lokaal.')
 if(labelAccess)loadLabels()
 else if(config.categories)labelStatus='Geen leestoegang voor categorieën.'
 googleStatus('Agenda ophalen…')
 repaint()
 syncCalendar(true)
 if(newlyConnectedDrive){addressSyncPaused=false;syncCloud();syncAddressBook()}
}
const midnight=n=>{const d=date(n);d.setHours(0,0,0,0);return d}
const hhmm=d=>String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')
let editingEvent=null
function titleKey(){return 'thuis.titles.v1.'+encodeURIComponent(config?.calendar||'primary')}
function titleMap(){
 try{return JSON.parse(localStorage.getItem(titleKey())||'{}')||{}}catch{return {}}
}
function sickEventKey(){return 'thuis.sickEvents.v1.'+encodeURIComponent(config?.calendar||'primary')}
function sickEventMap(){
 try{return JSON.parse(localStorage.getItem(sickEventKey())||'{}')||{}}catch{return {}}
}
const eventIsSick=(x,map=sickEventMap())=>!!x?.id&&map['id:'+x.id]===true
function dashboardDescription(raw){
 const notes=(raw||'').replace(/<\s*(?:br\b|\/?(?:div|p|li|h[1-6])\b)[^>]*>/gi,'\n')
  .replace(/<\/?[a-z][^>]*>/gi,'').replace(/&nbsp;|\u00a0/gi,' ')
  .replace(/&(amp|quot|apos|lt|gt|#39);/gi,(_,code)=>({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>','#39':"'"})[code.toLowerCase()])
  .replace(/[\u200b\u200e\u200f\u2060\ufeff]/g,'')
 let taggedTitle=''
 const clean=notes.replace(/(^|[\s,;])#titel[^\S\r\n]*[:：]([^\r\n]*)/gim,(_,space,rest)=>{
  const quoted=rest.match(/^\s*["“„]([^"“”]*?)["“”]/u)
  if(quoted){
   if(!taggedTitle)taggedTitle=quoted[1].trim()
   return space+' '+rest.slice(quoted[0].length)
  }
  const boundary=rest.search(/(?:^|\s)#[\p{L}_]/u)
  const title=(boundary<0?rest:rest.slice(0,boundary)).trim()
  if(title&&!taggedTitle)taggedTitle=title
  return space+(boundary<0?'':rest.slice(boundary))
 })
 return {notes:clean,taggedTitle,hidden:hiddenEvent(notes)}
}
function manualTitle(x,map){
 const entry=map['id:'+(x.series||x.id)]
 return entry?.single?.['id:'+x.id]||entry?.all
}
function displayTitle(x,map){
 return manualTitle(x,map)||x.taggedTitle||x.original
}
function editEvent(index){
 const items=agendaItems()
 const trip=items[index]?.trip?items[index]:null
 if(trip){
  const source=items[index].source
  index=items.findIndex(item=>source&&item.id===source)
  if(index<0){notice('Onderweg · '+trip.a+'–'+trip.b);return}
 }
 const x=items[index]
 if(!x)return
 editingEvent=x
 const cancel=document.getElementById('cancelCareEvent')
 cancel.hidden=!isCareEvent(x)
 cancel.textContent=isCancelledCare(x)?'Oppas herstellen':'Oppas afzeggen · alleen deze keer'
 const sick=document.getElementById('sickEvent')
 sick.hidden=!x.id||!!x.holiday
 sick.setAttribute('aria-pressed',String(!!x.sick))
 sick.textContent=x.sick?'Ziekmelding verwijderen':'Ziek · alleen deze afspraak'
 detailText.textContent=(x.original||x.t)+(labels.get(x.category)?.name?' · '+labels.get(x.category).name:'')
 const entry=titleMap()['id:'+(x.series||x.id)]
 const source=entry?.single?.['id:'+x.id]?'Handmatige titel voor deze afspraak':entry?.all?'Handmatige titel voor de hele reeks':''
 titleSource.textContent=!x.id?'':(x.taggedTitle?'Tag gevonden · '+x.taggedTitle:'Geen #titel: gevonden in de ontvangen beschrijving.')+(source?' · '+source+' heeft voorrang.':'')
 eventTime.textContent=x.date.split('-').reverse().join('-')+' · '+(x.allDay?'Hele dag':x.a+' – '+x.b)
 if(trip)eventTime.textContent+=' · Onderweg '+trip.a+'–'+trip.b
 titleControls.hidden=!x.id
 localTitle.value=x.t
 repeatChoice.hidden=!x.series
 titleRange.value='one'
 titleError.textContent=''
 updateRange()
 detail.showModal()
}
function updateRange(){
 rangeHint.textContent=titleRange.value==='all'?'Dit vervangt ook losse titels voor deze reeks. Herstellen wist alle lokale titels van de reeks.':'Alleen in het dashboard. Google Agenda blijft ongewijzigd.'
}
function saveTitle(reset){
 const x=editingEvent
 if(!x?.id)return
 const value=localTitle.value.trim()
 if(!reset&&!value){titleError.textContent='Vul een titel in of herstel de oorspronkelijke titel.';return}
 const map=titleMap(),id='id:'+(x.series||x.id),single='id:'+x.id
 if(x.series&&titleRange.value==='all'){
  if(reset)delete map[id]
  else map[id]={all:value}
 }else{
  const entry=map[id]||={}
  entry.single||={}
  if(reset)delete entry.single[single]
  else entry.single[single]=value
  if(!Object.keys(entry.single).length&&!entry.all)delete map[id]
 }
 try{localStorage.setItem(titleKey(),JSON.stringify(map))}
 catch{titleError.textContent='Opslaan is niet gelukt.';return}
scheduleCloud(); for(const item of agendaItems())if(item.id)item.t=displayTitle(item,map)
 detail.close();redraw()
}
function toggleSickEvent(){
 const x=editingEvent
 if(!x?.id||x.holiday)return
 const map=sickEventMap(),id='id:'+x.id,next=!eventIsSick(x,map)
 if(next)map[id]=true
 else delete map[id]
 try{localStorage.setItem(sickEventKey(),JSON.stringify(map))}
 catch{titleError.textContent='Opslaan is niet gelukt.';return}
 scheduleCloud()
 for(const item of agendaItems())if(item.id===x.id)item.sick=next
 detail.close();redraw();notice(next?'Ziek gemeld voor deze afspraak':'Ziekmelding verwijderd')
}
detail.onclose=()=>{editingEvent=null;titleSource.textContent='';localTitle.value='';detailText.textContent='';eventTime.textContent='';sickEvent.hidden=true;sickEvent.setAttribute('aria-pressed','false')}
function travelMinutes(notes){
 const rides={heen:0,terug:0}
 const clean=notes.replace(/(^|[\s,;])#(heen|terug)[ \t]*[:：][ \t]*(\d{1,4})(?=$|[\s,;.!])/giu,(_,prefix,key,value)=>{
  if(+value<=1440)rides[key.toLowerCase()]=Number(value)
  return prefix
 })
 return {...rides,notes:clean}
}
function calendarRows(events,first){
 const titles=titleMap()
 const sickEvents=sickEventMap()
 const rows=[]
 for(const event of events){
  if(event.status==='cancelled'||!event.start||!event.end)continue
  const allDay=!!event.start.date
  const start=new Date(event.start.dateTime),end=new Date(event.end.dateTime)
  const {notes:description,taggedTitle,hidden}=dashboardDescription(event.description)
  if(hidden)continue
  const {notes,heen,terug}=travelMinutes(description+' '+(calendarKindTags[event.calendarKind]||''))
  const meta={taggedTitle,calendarId:event.calendarId,category:event.eventLabelId,id:event.id,series:event.recurringEventId,original:event.summary||'Zonder titel'}
  meta.sick=eventIsSick(meta,sickEvents)
  const t=displayTitle(meta,titles)
  for(let n=first;n<first+8;n++){
   const day=key(n)
   if(allDay){
    if(event.start.date<=day&&day<event.end.date)rows.push({...meta,date:day,t,notes,allDay:true})
   }else{
    const lo=midnight(n),hi=midnight(n+1)
    if(!(start<end))continue
    function addTravel(from,to){
     if(!(from<hi&&to>lo))return
     const a=from<lo?'00:00':hhmm(from),b=to>=hi?'00:00':hhmm(to)
     rows.push({date:day,a,b,early:b!=='00:00'&&b<='06:00',t:'Onderweg',trip:true,source:event.id,calendarId:event.calendarId,notes})
    }
    if(!meta.sick&&!featured({notes})){
     if(heen)addTravel(new Date(+start-heen*60000),start)
     if(terug)addTravel(end,new Date(+end+terug*60000))
    }
    if(!(start<hi&&end>lo))continue
    const a=start<lo?'00:00':hhmm(start),b=end>=hi?'00:00':hhmm(end)
    rows.push({...meta,date:day,t,notes,a,b,early:b!=='00:00'&&b<='06:00'})
   }
  }
 }
 return rows
}
function agendaItems(){
 return outlookConnection?outlookRows:items
}
function syncCalendar(force=false){
 syncOutlook(force)
 if(!config||!token)return
 if(Date.now()>=until){expireAccess();return}
 const n=(isHome||extraTab==='kids')?0:offset,first=n-(date(n).getDay()+6)%7
 const stamp=key(first)
 if(pending===stamp)return
 if(loaded===stamp&&!force){
  if(pending){requestNo++;pending='';googleStatus('Google Agenda · verbonden')}
  return
 }
 const serial=++requestNo
 pending=stamp
 if(loaded!==stamp){items=[];loaded=''}
 googleStatus('Agenda ophalen…')
 async function fetchEvents(id,holiday=false){
  const url=new URL('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(id)+'/events')
  url.search=new URLSearchParams({timeMin:new Date(+midnight(first)-86400000).toISOString(),timeMax:new Date(+midnight(first+7)+86400000).toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'2500',fields:'nextPageToken,items(id,recurringEventId,status,summary,description,start,end)'})
  if(holiday)url.searchParams.set('fields','nextPageToken,items(id,status,summary,start,end)')
  const fields=url.searchParams.get('fields')
  if(!holiday&&labelAccess)url.searchParams.set('eventLabelVersion','1')
  if(!holiday&&labelAccess)url.searchParams.set('fields',fields.replace('items(','items(eventLabelId,'))
  const events=[]
  do{
   const response=await fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)})
   if(serial!==requestNo)return
   if(response.status===401){expireAccess();return}
   if(response.status===400&&url.searchParams.has('eventLabelVersion')){url.searchParams.delete('eventLabelVersion');continue}
   if(response.status===400&&url.searchParams.get('fields')!==fields){url.searchParams.set('fields',fields);continue}
   if(!response.ok)throw response.status
   const data=await response.json()
   if(serial!==requestNo)return
   events.push(...(data.items||[]))
   if(!data.nextPageToken)break
   url.searchParams.set('pageToken',data.nextPageToken)
  }while(true)
  return events
 }
 async function retrieve(){
  const multi=multiCalendarMode()
  const calendars=multi?agendaLayout.calendars:[{id:config.calendar||'primary'}]
  const results=await Promise.allSettled(calendars.map(async entry=>{
   const events=await fetchEvents(entry.id)
   if(!events)return []
   return multi?events.map(event=>({...event,calendarId:entry.id,calendarKind:entry.kind,
    id:entry.id+':'+event.id,recurringEventId:event.recurringEventId?entry.id+':'+event.recurringEventId:undefined})):events
  }))
  if(serial!==requestNo)return
  const failures=results.filter(result=>result.status==='rejected')
  if(failures.length&&failures.length===results.length)throw failures[0].reason
  const events=results.flatMap(result=>result.status==='fulfilled'?result.value:[])
  items=calendarRows(events,first);loaded=stamp;pending=''
  const ids=holidayIds().filter(id=>!calendars.some(calendar=>calendar.id===id))
  if(ids.length){
   repaint()
   const results=await Promise.allSettled(ids.map(id=>fetchEvents(id,true)))
   if(serial!==requestNo)return
   const seen=new Set()
   let failed=0
   results.forEach((result,index)=>{
    if(result.status!=='fulfilled'||!result.value){failed++;return}
    const holidays=result.value.filter(e=>e.start?.date&&e.end?.date)
     .map(e=>({...e,id:'holiday:'+ids[index]+':'+e.id}))
    for(const row of calendarRows(holidays,first)){
     const key=JSON.stringify([row.date,row.t.trim().toLocaleLowerCase('nl')])
     if(seen.has(key))continue
     seen.add(key)
     items.push({...row,holiday:true})
    }
   })
   holidayInfo.textContent=failed
    ?failed+' van '+ids.length+' feestdagenkalenders niet geladen. Controleer de Agenda-ID’s en toegang.'
    :ids.length===1?'Feestdagenkalender gekoppeld.':ids.length+' feestdagenkalenders gekoppeld.'
  }
  googleStatus(failures.length?'Een deel van je Google-agenda’s kon niet worden geladen.':'Google Agenda · bijgewerkt om '+hhmm(new Date()))
  repaint()
 }
 retrieve().catch(code=>{
  if(serial!==requestNo)return
  pending=''
  const reason=code===403?'Controleer de Calendar API en leesrechten.':code===404?'Agenda niet gevonden. Controleer de agenda-ID.':'Controleer de verbinding.'
  googleStatus((loaded?'Verouderde gegevens. ':'Agenda niet geladen. ')+reason)
 })
}
function resumeSync(){if(!document.hidden){if((token&&Date.now()>=until)||(!token&&persistentSession()))expireAccess();else syncCalendar(true)}}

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
let menuDay=0
const storageKey=n=>'thuis.menu.v1.'+key(n)
// Keep last Monday's week, this week and all future meals.
function currentMonday(){return -((base.getDay()+6)%7)}
function firstMealDay(){return currentMonday()-7}
function expiredMeal(k,threshold){
 return /^thuis\.menu\.v1\.\d{4}-\d\d-\d\d$/.test(k)&&k<threshold
}
function retainedData(data){
 const threshold=storageKey(firstMealDay())
 return Object.fromEntries(Object.entries(data).filter(([k])=>k!==addressKey&&!expiredMeal(k,threshold)))
}
function pruneMeals(){
 const threshold=storageKey(firstMealDay())
 try{
  for(let i=localStorage.length-1;i>=0;i--){
   const k=localStorage.key(i)
   if(expiredMeal(k,threshold))localStorage.removeItem(k)
  }
  const last=JSON.parse(localStorage.getItem(syncBase)||'null')
  if(last?.data&&Object.keys(last.data).some(k=>expiredMeal(k,threshold))){
   // Refetch the actual Drive copy so the next sync also removes old meals there.
   localStorage.setItem(syncBase,JSON.stringify({id:last.id,version:null,data:retainedData(last.data)}))
  }
 }catch{}
}
function readMeal(n){
 if(n<firstMealDay())return null
 try{const x=JSON.parse(localStorage.getItem(storageKey(n)));return typeof x?.name==='string'?x:null}catch{return null}
}
function validLink(value){
 try{const url=new URL(value);return url.protocol==='https:'?url.href:''}catch{return ''}
}
function editMeal(n){
 if(n<firstMealDay())return
 menuDay=n
 const x=readMeal(n)
 menuDate.textContent=fmt(n,{weekday:'long',day:'numeric',month:'long'})
 mealAction.textContent=x?'Gerecht wijzigen':'Voeg gerecht toe'
 food.value=x?.name||''
 recipeField.value=recipeDestination(x?.url,x?.name)
 warning.textContent=''
 clearMeal.hidden=!x
 updateMealBookmark()
 menuDialog.showModal()
}
function saveMeal(value){
 if(menuDay<firstMealDay())return
 try{
 if(value)localStorage.setItem(storageKey(menuDay),JSON.stringify(value))
 else localStorage.removeItem(storageKey(menuDay))
 }catch{warning.textContent='Opslaan lukt hier niet. Open het bestand in Chrome en sta lokale opslag toe.';return}
scheduleCloud(); menuDialog.close()
 redraw()
}
food.addEventListener('input',updateMealBookmark)
recipeField.addEventListener('input',updateMealBookmark)
menuForm.onsubmit=e=>{
 e.preventDefault()
 if(!food.value.trim()){warning.textContent='Vul een gerecht in.';return}
 const name=food.value.trim(),url=recipeField.value.trim()
 if(url&&!ahURL(url)){warning.textContent='Gebruik een https-link van ah.nl.';return}
 const old=readMeal(menuDay)
 const plannerId=shortRecipe(old?.url)||old?.plannerId
 saveMeal(url?{name,url,...(plannerId&&name===old.name&&directRecipe(url)?{plannerId}:{})}:{name})
}
const dish=uiIcon('soup')
function mealPlus(n){
 if(n<firstMealDay())return '<div></div>'
 return '<button class="mealPlus" aria-label="Voeg gerecht toe" title="Voeg gerecht toe" onclick="editMeal('+n+')">'+uiIcon('plus')+'</button>'
}
function ahURL(raw){
 const href=validLink(raw)
 if(!href)return ''
 const url=new URL(href)
 return ['ah.nl','www.ah.nl'].includes(url.hostname)&&!url.username&&!url.password&&!url.port?href:''
}
function shortRecipe(raw){
 const href=ahURL(raw)
 return href?new URL(href).pathname.match(/^\/r\/(\d+)\/?$/)?.[1]:''
}
function directRecipe(raw){
 const href=ahURL(raw)
 return href&&new URL(href).pathname.startsWith('/allerhande/recept/')?href:''
}
const ahListURL='https://www.ah.nl/sitemaps/entities/allerhande/recipes.xml'
const recipeCache='thuis.ah.index.v1'
const slugOf=name=>String(name||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
let recipeIndex,checkingRecipes=false
function linkIndex(paths){
 const map=new Map()
 for(const path of paths){
  const found=/^R-R\d+\/([a-z0-9-]+)$/.exec(path)
  if(!found)continue
  const slug=found[1]
  if(map.has(slug)&&map.get(slug)!==path)map.set(slug,null)
  else map.set(slug,path)
 }
 return map
}
function indexedRecipe(name){
 if(!recipeIndex){
  try{recipeIndex=linkIndex(JSON.parse(localStorage.getItem(recipeCache)||'[]'))}catch{recipeIndex=new Map()}
 }
 const path=recipeIndex.get(slugOf(name))
 return path?'https://www.ah.nl/allerhande/recept/'+path:''
}
function saveRecipeIndex(xml){
 const paths=[...xml.matchAll(/<loc>\s*https:\/\/www\.ah\.nl\/allerhande\/recept\/(R-R\d+\/[a-z0-9-]+)\/?\s*<\/loc>/gi)].map(m=>m[1])
 if(!paths.length)throw Error()
 recipeIndex=linkIndex(paths)
 try{localStorage.setItem(recipeCache,JSON.stringify(paths))}catch{}
 recipeStatus.textContent='Receptenlijst geladen. Alleen unieke namen worden gekoppeld.'
 if(ahDialog.open)previewAH()
 if(!busy())redraw()
}
async function loadRecipeIndex(file){
 if(checkingRecipes)return
 checkingRecipes=true
 try{
  if(file)saveRecipeIndex(await file.text())
  else{
   const res=await fetch(ahListURL,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)})
   if(!res.ok)throw Error()
   saveRecipeIndex(await res.text())
  }
 }catch{
  recipeStatus.textContent=file?'Geen receptlinks gevonden in dit bestand.':'De receptenlijst kon niet automatisch worden geladen. Je kunt een XML-bestand kiezen of een directe link bij het gerecht plakken.'
 }finally{checkingRecipes=false}
}
function recipeDestination(raw,name){
 const link=ahURL(raw),id=shortRecipe(link)
 if(!id)return link
 for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i)
  if(!/^thuis\.menu\.v1\.\d{4}-\d\d-\d\d$/.test(key))continue
  try{
   const meal=JSON.parse(localStorage.getItem(key))
   if(meal?.plannerId===id&&directRecipe(meal.url))return directRecipe(meal.url)
  }catch{}
 }
 if(id==='15994448'&&name?.trim().toLowerCase()==='pasta pesto met tomatensalade')return 'https://www.ah.nl/allerhande/recept/R-R1194488/pasta-pesto-met-tomatensalade'
 return indexedRecipe(name)||link
}
function recipeLinks(raw,name){
 const link=recipeDestination(raw,name)
 return link?'<a class="recipe" href="'+esc(link).replaceAll('"','&quot;')+'" rel="noreferrer" aria-label="AH-recept openen">AH-recept ↗'+uiIcon('external-link','openRecipe')+'</a>':''
}
function meal(n,compact=false){
 const x=readMeal(n)
 if(!x)return compact?(n<currentMonday()?'<div></div>':mealPlus(n)):''
 const recipe=recipeLinks(x.url,x.name)
 return '<div class="meal">'+(compact?'':dish)+'<button type="button" class="editMeal" style="margin:0;flex:1;min-width:0" onclick="editMeal('+n+')"><strong style="font-size:'+(compact?14:16)+'px">'+esc(x.name)+'</strong></button>'+recipe+'</div>'
}
function cards(n,i,compact=false,rows=list(n,i)){return rows.filter(x=>!compact||(x.place!=='car'&&!taggedRide(x))).map(x=>{
 const title=(taggedRide(x)?workIcon('car'):x.col==null?'':workIcon(x.place))+caption(x)
 const body='<strong>'+title+'</strong><time>'+x.a+'–'+x.b+'</time>'
 return x.col==null?'<button class="card'+(x.trip?' workItem ride':'')+'" style="'+(compact?'':eventPaint(x,i))+'" onclick="editEvent('+agendaItems().indexOf(x)+')">'+body+'</button>':'<button style="'+(compact?'':eventPaint(x,i))+'" class="card workItem'+(x.place==='daycare'?' daycareItem':x.place==='car'?' ride':'')+'" onclick="showDay('+n+')">'+body+'</button>'
}).join('')||(compact?'':'<small>Geen afspraken</small>')}
const dayIcon=uiIcon('calendar-days')
function bandTime(x){return !x.allDay&&x.a?'<time>'+esc(x.a)+(x.b?'–'+esc(x.b):'')+'</time>':''}
function weekBadgeStyle(x){
 if(!x.allDay)return ''
 const color=labels.get(x.category)?.color
 return hexColor(color)?'background-color:'+googleShade(color,76)+';':''
}
function bands(n,compact=false){
 const day=key(n)
 const columns=agendaColumns(),visibleGroup=x=>group(x).filter(i=>agendaProfiles[i]!==false)
 const all=agendaItems().filter(x=>x.date===day&&isBand(x)&&!featured(x)&&(!compact||!taggedRide(x))&&visibleGroup(x).length)
 all.sort((a,b)=>visibleGroup(b).length-visibleGroup(a).length)
 const rows=[]
 return all.map(x=>{
  const ids=visibleGroup(x),positions=ids.map(i=>columns.indexOf(i)),names=ids.map(i=>esc(people[i][0]).replaceAll('"','&quot;')).join(' &amp; ')
  const split=positions.at(-1)-positions[0]+1!==positions.length
  const label=ids.length===columns.length?'Iedereen':names
  const title=caption(x)+(split?' · '+names:'')+bandTime(x)
  const solo=ids.length===1
  const badge=compact||!x.allDay?'':'Hele dag'
  const start=split?1:positions[0]+1, width=split?columns.length:positions.length
  const mask=((1n<<BigInt(width))-1n)<<BigInt(start-1)
  let row=0
  while((rows[row]||0n)&mask)row++
  rows[row]=(rows[row]||0n)|mask
  return '<button onclick="editEvent('+agendaItems().indexOf(x)+')" class="band '+(x.allDay?'allDay ':'')+(solo?'solo':'')+'" aria-label="'+(x.allDay?'Hele dag':esc(x.a||''))+', '+label+': '+esc(x.t).replaceAll('"','&quot;')+'" style="'+(compact?weekBadgeStyle(x):eventPaint(x))+'grid-column:'+start+' / span '+width+';grid-row:'+(row+1)+';--bg:'+columnTint(ids[0])+';--accent:'+profileColor(ids[0])+'">'+(taggedRide(x)?workIcon('car'):x.allDay?'':dayIcon)+'<span>'+title+'</span>'+(badge?'<small>'+badge+'</small>':'')+'</button>'
 }).join('')
}
function trio(n,compact){
 const ribbons=bands(n,compact)
 const top=ribbons?'<div class="day-bands">'+ribbons+'</div>':''
 const featuredRow=highlights(n,compact,false,false,true)
 const backgrounds='<div class="dayBackground" aria-hidden="true">'+agendaColumns().map(i=>'<span class="profileBackdrop" style="--bg:'+columnTint(i)+'"></span>').join('')+'</div>'
 return '<div class="trio">'+backgrounds+featuredRow+top+agendaColumns().map(i=>'<section class="events" '+style(i)+'>'+cards(n,i,compact)+'</section>').join('')+'</div>'
}
const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
function track(n,i){
 const events=list(n,i).map(x=>({x,start:Math.max(360,minutes(x.a)),end:x.b==='00:00'?1440:minutes(x.b)})).filter(e=>e.end>e.start)
 let finish=0,cluster,ends=[]
 for(const event of events){
  if(event.start>=finish){cluster={width:0};ends=[]}
  let col=ends.findIndex(t=>t<=event.start)
  if(col<0)col=ends.length
  ends[col]=event.end;finish=Math.max(finish,event.end)
  cluster.width=ends.length;event.col=col;event.cluster=cluster
 }
 return '<div class="track" '+style(i)+'>'+events.map(({x,start,end,col,cluster})=>{
  const label=esc(x.a+' – '+x.b+' · '+x.t+(x.col==null||x.place==='daycare'||x.place==='car'?'':' · '+placeName(x))).replaceAll('"','&quot;')
  const click=x.col==null?'editEvent('+agendaItems().indexOf(x)+')':x.place==='office'||x.place==='home'||x.place==='daycare'?'openShift('+n+','+i+')':'notice(this.title)'
  return '<button class="block'+(x.trip?' workItem ride':x.col==null?'':x.place==='daycare'?' workItem daycareItem':x.place==='car'?' workItem ride':' workItem')+'" '+(click?'onclick="'+click+'"':'disabled')+' title="'+label+'" style="'+eventPaint(x,i)+'top:'+((start-360)/10.8)+'%;height:'+((end-start)/10.8)+'%;left:'+(100*col/cluster.width)+'%;width:'+(100/cluster.width)+'%"><span>'+(taggedRide(x)?workIcon('car'):x.col==null?'':workIcon(x.place))+caption(x)+'</span><time>'+x.a+'–'+x.b+'</time></button>'
 }).join('')+'</div>'
}
function restoreWork(n,col){
 const d=key(n)
 if(workIndex(d)<5&&activePlan(col)?.changes[d]?.length===0){
  selectedShift={date:d,col}
  saveShift('reset')
 }
}
const zoneKey='thuis.zone.v1'
function selectedZone(){
 try{
  const id=JSON.parse(localStorage.getItem(zoneKey))?.id
  if(typeof id==='string'&&/^[A-Za-z_+0-9/-]+$/.test(id)){
   new Intl.DateTimeFormat('nl-NL',{timeZone:id})
   return id
  }
 }catch{}
 return ''
}
function zoneCity(id){return id.split('/').pop().replaceAll('_',' ')}
function zoneOptions(){
 const current=selectedZone(),filter=zoneFilter.value.trim().toLowerCase()
 const zones=Intl.supportedValuesOf?.('timeZone')||['Europe/Amsterdam','Europe/London','Europe/Athens','America/New_York','America/Los_Angeles','Asia/Tokyo','Asia/Bangkok','Australia/Sydney']
 const choices=[...new Set([...zones,'UTC',current])].filter(id=>id&&id.replaceAll('_',' ').toLowerCase().includes(filter)).sort((a,b)=>zoneCity(a).localeCompare(zoneCity(b)))
 zoneChoice.replaceChildren(new Option(choices.length?'Kies een stad':'Geen steden gevonden',''))
 for(const id of choices)zoneChoice.add(new Option(zoneCity(id)+' · '+id.split('/')[0],id))
 zoneChoice.value=choices.includes(current)?current:''
 zoneStatus.textContent=current?'Actief: '+zoneCity(current):'Extra tijdzone staat uit.'
}
function saveZone(id){
 try{
  if(id)localStorage.setItem(zoneKey,JSON.stringify({id}))
  else localStorage.removeItem(zoneKey)
 }catch{zoneStatus.textContent='Opslaan is niet gelukt.';return}
 zoneFilter.value='';zoneOptions();scheduleCloud()
}
function hourLabels(n,id){
 const fmt=id&&new Intl.DateTimeFormat('sv-SE',{timeZone:id,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
 const day=key(n)
 return Array.from({length:19},(_,i)=>{
  let label=String((i+6)%24).padStart(2,'0')+':00'
  if(fmt){
   const instant=date(n)
   instant.setHours(i+6,0,0,0)
   const p=Object.fromEntries(fmt.formatToParts(instant).map(x=>[x.type,x.value]))
   const there=[p.year,p.month,p.day].join('-')
   label=p.hour+':'+p.minute+(there===day?'':'<small>'+(there<day?'−1':'+1')+'</small>')
  }
  return '<time style="top:'+i*100/18+'%">'+label+'</time>'
 }).join('')
}
function timeline(n,headers){
 const hours=hourLabels(n),zone=selectedZone()
 const heading=zone?'<div class="zoneHeading"><strong title="'+zone+'">'+zoneCity(zone)+'</strong></div>':''
 const extra=zone?'<div class="hours awayHours">'+hourLabels(n,zone)+'</div>':'<div></div>'
 const d=key(n),j=workIndex(d)
 const columns=agendaColumns()
 const free=j>=5?'':columns.map((i,position)=>scheduled(activePlan(i),d).length&&activePlan(i).changes[d]?.length===0?'<button class="restoreWork" style="grid-column:'+(position+1)+'" onclick="restoreWork('+n+','+i+')">'+(isCareRoster(rosterTypes[i])?rosterLabels[rosterTypes[i]]+' herstellen':'Vrij · Werk herstellen')+'</button>':'').join('')
 const top=bands(n)+(free?'<div class="freeWork">'+free+'</div>':'')
 const axes='<div class="axisHeader">'+heading+'</div>'
 const lanes=columns.map((i,position)=>'<div class="lane"><div class="hours"'+(position?' aria-hidden="true"':'')+'>'+hours+'</div>'+track(n,i)+'</div>').join('')
 return highlights(n,false,false,false,true)+axes+headers+(top?'<div class="day-bands">'+top+'</div>':'')+extra+lanes
}
function markTime(){
 const now=new Date(),m=now.getHours()*60+now.getMinutes()
 board.style.setProperty('--now-display',offset===0&&m>=360?'block':'none')
 board.style.setProperty('--now',offset===0&&m>=360?((m-360)/10.8)+'%':'-5px')
}
let careDay='',careModeDay=''
const careKey=d=>'thuis.oppas.v1.'+d
function isCareEvent(x){return !!x&&/(?:^|[^#\p{L}\p{N}_])#oppas(?![\p{L}\p{N}_-])/iu.test(x.notes||'')}
function cancelledKey(){return 'thuis.cancelCare.v1.'+encodeURIComponent(config?.calendar||'demo')}
function cancelledCare(){
 try{return JSON.parse(localStorage.getItem(cancelledKey()))||{}}catch{return {}}
}
function careRef(x){return x.source||x.id||[x.a,x.b,x.t].join('|')}
function isCancelledCare(x){return isCareEvent(x)&&cancelledCare()[x.date]?.includes(careRef(x))}
function hasCare(d,includeDemo=true){return agendaItems().some(x=>(!isHome||onDashboard(x))&&(includeDemo||x.demoNotes===undefined)&&!x.trip&&x.date===d&&!hiddenEvent(x.notes)&&isCareEvent(x)&&!isCancelledCare(x))}
function careDayCancelled(d){return !!cancelledCare()[d]?.length&&!hasCare(d)}
function toggleCareEvent(){
 const x=editingEvent
 if(!isCareEvent(x))return
 const map=cancelledCare(),ids=new Set(map[x.date]||[]),id=careRef(x)
 const restore=ids.delete(id)
 if(!restore)ids.add(id)
 if(ids.size)map[x.date]=[...ids];else delete map[x.date]
 try{localStorage.setItem(cancelledKey(),JSON.stringify(map))}
 catch{notice('Opslaan van de oppaswijziging is niet gelukt.');return}
 if(!restore&&x.date===key(0)&&careDayCancelled(x.date))careModeDay=''
 detail.close();scheduleCloud();redraw()
 notice(restore?'Oppas hersteld':'Oppas afgezegd voor deze afspraak')
}
function cancelledLabel(x){return '<s>'+esc(x.t)+'</s> · Afgezegd'}
function careButton(n){
 return childOptions&&hasCare(key(n),hasChildProfiles())?'<button class="careOpen" aria-label="Oppasplanning aanpassen" title="Oppasplanning aanpassen" onclick="editCare('+n+')">'+uiIcon('users-round')+'</button>':''
}
const partnerKey='thuis.oppas.partnerName'
function partnerName(){
 try{return localStorage.getItem(partnerKey)||''}catch{return ''}
}
function defaultCare(){
 return {work:['08:30','17:00'],stand:['09:30','10:00'],food:['12:00','12:30'],partner:['15:30'],show:{meal:true,stand:false,food:false,partner:false,meetings:false},meetings:[]}
}
const careDefaultsKey='thuis.oppas.defaults.v1'
function careSettings(d){
 try{return JSON.parse(localStorage.getItem(careKey(d)))||JSON.parse(localStorage.getItem(careDefaultsKey))||defaultCare()}catch{return defaultCare()}
}
function careTime(label,t){
 return '<input type="time" required aria-label="'+label+'" value="'+(/^\d\d:\d\d$/.test(t)?t:'')+'">'
}
function careOption(p,id,label){
 const times=p[id]||[]
 const toggle=id==='work'?'':'<input type="checkbox" data-flag="'+id+'" '+(p.show[id]?'checked':'')+' onchange="updateCareFields()">'
 return '<div class="careOption" data-part="'+id+'"><label>'+toggle+label+'</label>'+times.map((t,i)=>(i?'– ':'')+careTime(label+(i?' tot':' van'),t)).join('')+'</div>'
}
function addMeeting(m={title:'',a:'10:00',b:'10:30'}){
 const line=document.createElement('div')
 line.className='careMeeting'
 line.innerHTML='<input type="text" aria-label="Naam meeting" maxlength="64" placeholder="Meeting">'+careTime('Meeting van',m.a)+'–'+careTime('Meeting tot',m.b)+'<button type="button" aria-label="Meeting verwijderen" onclick="this.parentElement.remove()">Verwijder</button>'
 line.querySelector('input').value=m.title
 document.getElementById('careMeetings').appendChild(line)
}
function updateCareFields(){
 for(const el of careChoices.querySelectorAll('[data-flag]')){
  el.closest('.careOption').querySelectorAll('input[type=time]').forEach(t=>t.disabled=!el.checked)
  if(el.dataset.flag==='meetings'){
   const box=document.getElementById('careMeetings')
   box.hidden=!el.checked
   box.querySelectorAll('input').forEach(t=>t.disabled=!el.checked)
  }
 }
}
function editCare(n,activate=false){
 if(n!==0&&!hasCare(key(n))){notice('Geen oppasafspraak op deze datum.');return}
 careForm.dataset.activate=activate?'yes':'no'
 careForm.querySelector('button[type="submit"]').textContent=activate?'Opslaan en tonen':'Opslaan'
 careDay=key(n)
 careHeading.textContent=fmt(n,{weekday:'long',day:'numeric',month:'long',year:'numeric'})
 document.getElementById('saveCareDefault').checked=false
 const p=careSettings(careDay)
 careChoices.innerHTML=careOption(p,'work','Werktijd')+careOption(p,'stand','Toon stand-up')+careOption(p,'meetings','Toon meetings')+'<div id="careMeetings"><button class="border" type="button" onclick="addMeeting()">＋ Meeting toevoegen</button></div>'+careOption(p,'food','Toon lunch')+careOption(p,'partner','Toon wanneer partner thuis is')+'<div class="careOption"><label for="partnerNameInput">Naam partner (alle dagen)</label><input id="partnerNameInput" type="text" maxlength="32" placeholder="Partner"></div>'
 careChoices.querySelector('#partnerNameInput').value=partnerName()
 careNoteInput.value=p.note||''
 p.meetings.forEach(addMeeting)
 updateCareFields()
 careError.textContent=''
 careEdit.showModal()
}
const careEndMin=b=>b==='00:00'?1440:minutes(b)
function validateCare(p){
 const intervals=[p.work,...['stand','food'].filter(k=>p.show[k]).map(k=>p[k]),...(p.show.meetings?p.meetings.map(m=>[m.a,m.b]):[])]
 if(intervals.some(([a,b])=>!a||!b||minutes(a)>=careEndMin(b)))return 'Vul voor elk blok een eindtijd na de begintijd in.'
 if(p.show.partner&&!p.partner[0])return 'Vul in hoe laat je partner thuis is.'
 return ''
}
careForm.onsubmit=e=>{
 e.preventDefault()
 const p=defaultCare()
 for(const line of careChoices.querySelectorAll('[data-part]')){
  const id=line.dataset.part
  if(id!=='work')p.show[id]=line.querySelector('input').checked
  if(id!=='meetings'){
   const times=Array.from(line.querySelectorAll('input[type=time]'),el=>el.value)
   if(times.every(Boolean))p[id]=times
  }
 }
 p.meetings=Array.from(careChoices.querySelectorAll('.careMeeting'),line=>{
  const [name,a,b]=line.querySelectorAll('input')
  return {title:name.value.trim()||'Meeting',a:a.value,b:b.value}
 })
 careError.textContent=validateCare(p)
 p.note=careNoteInput.value.trim()
 if(careError.textContent)return
 try{
  localStorage.setItem(partnerKey,careChoices.querySelector('#partnerNameInput').value.trim())
  localStorage.setItem(careKey(careDay),JSON.stringify(p))
  if(document.getElementById('saveCareDefault').checked){
   const {work,stand,food,partner,show}=p
   localStorage.setItem(careDefaultsKey,JSON.stringify({work,stand,food,partner,show,meetings:[]}))
  }
 }
 catch{careError.textContent='Opslaan lukt niet. Controleer de lokale opslag.';return}
 const activate=careForm.dataset.activate==='yes'&&careDay===key(0)&&isHome
 if(activate)careModeDay=careDay
 scheduleCloud();careEdit.close()
 if(isHome)updateToday(new Date(),true)
 if(activate)document.getElementById('careToggle')?.focus({preventScroll:true})
 notice('Oppasplanning voor deze dag opgeslagen')
}
function careOn(){return childOptions&&careModeDay===key(0)}
function toggleCare(enabled){
 if(enabled){
  editCare(0,true)
  return
 }
 careModeDay=''
 updateToday(new Date(),true)
 document.getElementById('agendaToggle')?.focus({preventScroll:true})
}
function careSwitch(){
 if(!childOptions)return ''
 const view=(care,label)=>'<button type="button" id="'+(care?'careToggle':'agendaToggle')+'" aria-label="'+label+'" title="'+label+'" aria-pressed="'+(careOn()===care)+'" onclick="if(careOn()!=='+care+')toggleCare('+care+')">'+uiIcon(care?'baby':'calendar-days')+'</button>'
 return '<div class="careViews" role="group" aria-label="Weergave">'+view(false,'Agenda')+view(true,'Oppas')+'</div>'
}
function savedCare(){
 try{
  const p=JSON.parse(localStorage.getItem(careKey(key(0))))
  if(p&&p.show&&!validateCare(p))return p
 }catch{}
 return null
}
function renderCareSchedule(now){
 const p=savedCare()
 const heading='<div class="briefHead"><h2>Vandaag</h2><button onclick="editCare(0)">'+(p?'Aanpassen':'Instellen')+'</button>'+careSwitch()+'</div>'
 if(!p)return heading+'<p class="briefEmpty">Stel de oppasplanning voor vandaag in.</p>'
 const rows=[{title:'Werk',a:p.work[0],b:p.work[1]}]
 if(p.show.stand)rows.push({title:'Stand-up',a:p.stand[0],b:p.stand[1]})
 if(p.show.food)rows.push({title:'Lunch',a:p.food[0],b:p.food[1]})
 if(p.show.meetings)rows.push(...p.meetings)
 const partner=partnerName().trim()
 const partnerTag=tagFor(partner)
 const matches=people.flatMap(([name],i)=>!childProfiles[i]&&tagFor(name)===partnerTag?[i]:[])
 const profiles=matches.length?matches:people.flatMap((_,i)=>!childProfiles[i]&&extras[i]?.includes(partnerTag)?[i]:[])
 const sick=partnerTag!=='#'&&profiles.length===1&&work[profiles[0]]?.sick?.[key(0)]
 if(p.show.partner&&!sick)rows.push({title:(partner||'Partner')+' thuis',a:p.partner[0]})
 const m=now.getHours()*60+now.getMinutes()
 const illness=partner+' is ziek'
 const autoNote=sick&&!(p.note||'').split('\n').some(line=>line.trim()===illness)
 const note=(autoNote?'<div class="careIllness" aria-label="Bijzonderheid">'+esc(illness)+'</div>':'')+
  (p.note?'<div id="careNotice"><strong>Bijzonderheden</strong><div id="careNoteText">'+esc(p.note)+'</div></div>':'')
 return heading+note+rows.sort((x,y)=>minutes(x.a)-minutes(y.a)).map(x=>{
  const active=x.b&&minutes(x.a)<=m&&m<careEndMin(x.b)
  return '<div class="briefRow careLine"><span class="briefTime">'+esc(x.a)+(x.b?' – '+esc(x.b):'')+'</span><strong>'+esc(x.title)+'</strong>'+(active?'<b>Nu</b>':'')+'</div>'
 }).join('')
}

function swipeDays(element){
 const viewport=board.parentElement
 let start=null,preview=null,pendingFinish=null,direction=0
 const motion=()=>viewport&&board.animate&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches
 function clear(){
  preview?.remove()
  preview=null;direction=0
  board.style.translate=''
  viewport?.classList.remove('sliding')
 }
 function move(from,dx){
  const dir=dx<0?1:-1
  if(dir!==direction){
   preview?.remove()
   direction=dir
   const n=from.day+dir*(from.weekly?7:1)
   preview=document.createElement('div')
   preview.inert=true
   preview.setAttribute('aria-hidden','true')
   fillCalendar(preview,n,from.weekly)
   preview.classList.add('swipePreview')
   preview.style.top=viewport.scrollTop+'px'
   preview.style.setProperty('--now-display','none')
   viewport.classList.add('sliding')
   viewport.appendChild(preview)
   if(from.weekly)fitWeek(preview)
  }
  const x=Math.max(-from.width,Math.min(dx,from.width))
  board.style.translate=x+'px'
  preview.style.translate=(x+dir*from.width)+'px'
 }
 function settle(from,advance){
  const next=from.day+direction*(from.weekly?7:1)
  const end=advance?-direction*from.width:0
  const gap=Math.abs(end-parseFloat(board.style.translate))
  const timing={duration:Math.min(290,100+210*gap/from.width),easing:'cubic-bezier(.22,.7,.25,1)',fill:'forwards'}
  const slide=(el,x)=>el.animate([{translate:el.style.translate},{translate:x+'px'}],timing)
  const outgoing=slide(board,end),incoming=slide(preview,end+direction*from.width)
  function finish(){
   if(pendingFinish!==finish)return
   pendingFinish=null
   outgoing.cancel();incoming.cancel();clear()
   if(advance&&!busy()&&!extraTab&&!isHome&&offset===from.day&&week===from.weekly)showDay(next,from.weekly)
  }
  pendingFinish=finish
  outgoing.onfinish=finish
 }
 element.addEventListener('touchstart',e=>{
  pendingFinish?.()
  if(preview)clear()
  start=null
  if(e.touches.length!==1||extraTab||isHome||busy())return
  const t=e.touches[0],scroller=e.target.closest('.scroll')
  if(scroller&&scroller.scrollWidth>scroller.clientWidth+1)return
  start={x:t.clientX,y:t.clientY,day:offset,weekly:week,width:viewport?.clientWidth||1}
 },{passive:true})
 element.addEventListener('touchmove',e=>{
  if(!start||e.touches.length!==1)return
  const dx=e.touches[0].clientX-start.x,dy=e.touches[0].clientY-start.y
  if(!start.drag){
   if(Math.max(Math.abs(dx),Math.abs(dy))<10)return
   if(Math.abs(dx)<1.8*Math.abs(dy)){start=null;return}
   start.drag=true
  }
  if(e.cancelable)e.preventDefault()
  if(motion())move(start,dx)
 },{passive:false})
 element.addEventListener('touchcancel',()=>{start=null;clear()},{passive:true})
 element.addEventListener('touchend',e=>{
  const from=start
  start=null
  if(!from||e.touches.length||busy()||extraTab||isHome||from.day!==offset||from.weekly!==week){if(preview)clear();return}
  const t=e.changedTouches[0],dx=t.clientX-from.x,dy=t.clientY-from.y
  const advance=Math.abs(dx)>=64&&Math.abs(dx)>=1.8*Math.abs(dy)
  if(!advance&&!from.drag)return
  if(e.cancelable)e.preventDefault()
  if(motion()){
   move(from,dx)
   settle(from,advance)
  }else{
   if(preview)clear()
   if(advance)showDay(offset+(dx<0?1:-1)*(week?7:1),week)
  }
 },{passive:false})
}
if(dashboard.addEventListener)swipeDays(dashboard)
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

function fitDayScreen(){
 const view=window.visualViewport
 if(!view||view.scale!==1)return
 const height=Math.floor(Math.min(view.height,window.innerHeight,document.documentElement.clientHeight))
 if(height>0)document.documentElement.style.setProperty('--visible-height',height+'px')
}
fitDayScreen()
window.visualViewport?.addEventListener('resize',fitDayScreen)
window.addEventListener('resize',fitDayScreen)
window.addEventListener('pageshow',fitDayScreen)
function fitWeek(target=board){
 const viewport=target.parentElement
 if(!viewport||!viewport.clientHeight||!target.classList.contains('week'))return
 target.classList.remove('compactWeek','tightWeek')
 if(!window.matchMedia('(orientation: landscape)').matches)return
 for(const mode of ['compactWeek','tightWeek']){
  if(target.scrollHeight<=viewport.clientHeight+1)break
  target.classList.add(mode)
 }
}
if(window.ResizeObserver)new ResizeObserver(()=>fitWeek()).observe(board.parentElement)
const refreshIcon='<button class="refreshIcon" type="button" aria-label="Verversen" title="Verversen" onclick="checkUpdate(true)">'+uiIcon('refresh-cw')+'</button>'

// A shared close control and light-dismiss behavior for native modal pop-ups.
function requestPopupClose(dialog){
 if(!dialog?.open)return
 if(typeof dialog.requestClose==='function')dialog.requestClose()
 else if(dialog.dispatchEvent(new Event('cancel',{cancelable:true}))&&dialog.open)dialog.close()
}
function popupOutside(dialog,event){
 const bounds=dialog.getBoundingClientRect()
 return event.clientX<bounds.left||event.clientX>=bounds.right||event.clientY<bounds.top||event.clientY>=bounds.bottom
}
function popupBackdropHit(event){
 const target=event.target instanceof Element?event.target.closest('dialog:modal'):null
 const dialog=target||document.activeElement?.closest('dialog:modal')||Array.from(document.querySelectorAll('dialog:modal')).at(-1)
 return dialog?.open&&popupOutside(dialog,event)?dialog:null
}
function mountPopupCloseControls(){
 for(const dialog of document.querySelectorAll('dialog')){
  if(dialog.querySelector(':scope > .popupCloseBar'))continue
  const bar=document.createElement('div')
  bar.className='popupCloseBar'
  const button=document.createElement('button')
  button.type='button';button.className='border';button.textContent='Sluiten'
  button.onclick=()=>requestPopupClose(dialog)
  bar.append(button);dialog.append(bar)
 }
}
let backdropPointer=null, dismissedTap=null
document.addEventListener('pointerdown',event=>{
 dismissedTap=null
 const dialog=event.button===0?popupBackdropHit(event):null
 backdropPointer=dialog?{dialog,id:event.pointerId}:null
 if(dialog){
  // On touch, do not spend the first tap merely moving focus into the dialog.
  event.preventDefault()
  try{dialog.setPointerCapture(event.pointerId)}catch{}
 }
},true)
document.addEventListener('pointercancel',()=>{backdropPointer=null},true)
document.addEventListener('pointerup',event=>{
 const pointer=backdropPointer
 backdropPointer=null
 if(!pointer||pointer.id!==event.pointerId||!pointer.dialog.open||!popupOutside(pointer.dialog,event))return
 event.preventDefault()
 dismissedTap={x:event.clientX,y:event.clientY,until:Date.now()+700}
 requestPopupClose(pointer.dialog)
},true)
document.addEventListener('click',event=>{
 // A synthetic click may follow pointerup after the dialog is gone.
 // Never let that same tap activate the underlying navigation or a link.
 if(dismissedTap&&Date.now()<=dismissedTap.until&&Math.abs(event.clientX-dismissedTap.x)<20&&Math.abs(event.clientY-dismissedTap.y)<20){
  event.preventDefault();event.stopImmediatePropagation()
 }
 dismissedTap=null
},true)
mountPopupCloseControls()
const addressKey='thuis.addressbook.v1'
let addressContacts=[],addressIndex=-1,addressView='contacts',addressLocationFilter='all'
const bytesTo64=bytes=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''))
const bytesFrom64=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0))
const parcelServices=['PostNL','DHL','DPD','UPS','Budbee','Homerr','GLS','InPost','Mondial Relay','Vinted Go','De Buren','Amazon Hub','FedEx']
const contactTypes={contact:{name:'Contact',view:'contacts'},company:{name:'Bedrijf / winkel / zorg / restaurant',view:'companies'},location:{name:'Locatie',view:'locations'}}
const companyCategories={company:{name:'Bedrijf',view:'companies'},shop:{name:'Winkel',view:'shops'},care:{name:'Zorginstelling',view:'care'},restaurant:{name:'Restaurant',view:'restaurants'}}
const addressLocationFilters={all:{label:'Alle',singular:'locatie',type:'company',category:'company'},companies:{label:'Bedrijven',singular:'bedrijf',type:'company',category:'company'},shops:{label:'Winkels',singular:'winkel',type:'company',category:'shop'},care:{label:'Zorginstellingen',singular:'zorginstelling',type:'company',category:'care'},restaurants:{label:'Restaurants',singular:'restaurant',type:'company',category:'restaurant'},locations:{label:'Overig',singular:'locatie',type:'location'}}
const inferredContactType=({company,location})=>location?'location':typeof company==='string'&&company.trim()?'company':'contact'
const contactTypeOf=contact=>Object.hasOwn(contactTypes,contact.type)?contact.type:inferredContactType(contact)
const companyCategoryOf=contact=>typeof contact.companyCategory==='string'&&Object.hasOwn(companyCategories,contact.companyCategory)?contact.companyCategory:'company'
const contactViewOf=contact=>contactTypeOf(contact)==='company'?companyCategories[companyCategoryOf(contact)].view:contactTypes[contactTypeOf(contact)].view
const contactFields={company:120,locationName:120,locationType:80,firstName:60,prefix:30,lastName:80,familyMembers:250,dogs:160,cats:160,address:300,phone:40,email:120,personPhone:40,personEmail:120,openingHours:700,notes:500}
const validContactAdults=value=>value==null||Array.isArray(value)&&value.length<=20&&value.every(adult=>typeof adult==='string'&&adult.length<=60||adult&&typeof adult.name==='string'&&adult.name.length<=60&&(adult.prefix==null||typeof adult.prefix==='string'&&adult.prefix.length<=30)&&(adult.lastName==null||typeof adult.lastName==='string'&&adult.lastName.length<=80)&&typeof adult.birthday==='string'&&(adult.birthday===''||/^\d{4}-\d\d-\d\d$/.test(adult.birthday))&&(adult.phone==null||typeof adult.phone==='string'&&adult.phone.length<=40)&&(adult.email==null||typeof adult.email==='string'&&adult.email.length<=120))
const validContactChildren=value=>value==null||Array.isArray(value)&&value.length<=20&&value.every(child=>child&&typeof child.name==='string'&&child.name.length<=60&&typeof child.birthday==='string'&&(child.birthday===''||/^\d{4}-\d\d-\d\d$/.test(child.birthday)))
function validContacts(value){
 return Array.isArray(value)&&value.length<=500&&value.every(contact=>contact&&Object.entries(contactFields).every(([key,max])=>contact[key]==null||typeof contact[key]==='string'&&contact[key].length<=max)&&validContactAdults(contact.adults)&&validContactChildren(contact.children)&&(contact.parcelServices==null||Array.isArray(contact.parcelServices)&&contact.parcelServices.length<=parcelServices.length&&contact.parcelServices.every(service=>parcelServices.includes(service)))&&(contact.family==null||typeof contact.family==='boolean')&&(contact.emergency==null||typeof contact.emergency==='boolean')&&(contact.location==null||typeof contact.location==='boolean')&&(contact.type==null||Object.hasOwn(contactTypes,contact.type))&&(contact.name==null||typeof contact.name==='string'&&contact.name.length<=80))
}
function normalizeContact(contact={}){
 const type=contactTypeOf(contact),location=type==='location'
 const explicitType=type===inferredContactType({location,company:contact.company})?{}:{type}
 const legacyAdults=typeof contact.familyMembers==='string'?contact.familyMembers.split(/\s*(?:,|&)\s*/).filter(Boolean):[]
 const adults=(Array.isArray(contact.adults)?contact.adults:legacyAdults).slice(0,20).map(adult=>({name:typeof adult==='string'?adult.trim().slice(0,60):typeof adult?.name==='string'?adult.name.trim().slice(0,60):'',prefix:typeof adult==='object'&&typeof adult?.prefix==='string'?adult.prefix.trim().slice(0,30):'',lastName:typeof adult==='object'&&typeof adult?.lastName==='string'?adult.lastName.trim().slice(0,80):'',birthday:typeof adult==='object'&&typeof adult?.birthday==='string'&&/^\d{4}-\d\d-\d\d$/.test(adult.birthday)?adult.birthday:'',phone:typeof adult?.phone==='string'?adult.phone.trim().slice(0,40):'',email:typeof adult?.email==='string'?adult.email.trim().slice(0,120):''})).filter(adult=>adult.name||adult.prefix||adult.lastName||adult.birthday||adult.phone||adult.email)
 const children=Array.isArray(contact.children)?contact.children.slice(0,20).map(child=>({name:typeof child?.name==='string'?child.name.trim().slice(0,60):'',birthday:typeof child?.birthday==='string'&&/^\d{4}-\d\d-\d\d$/.test(child.birthday)?child.birthday:''})).filter(child=>child.name||child.birthday):[]
 const services=Array.isArray(contact.parcelServices)?parcelServices.filter(service=>contact.parcelServices.includes(service)):[]
 return {...Object.fromEntries(Object.keys(contactFields).map(key=>[key,key==='familyMembers'?'':typeof contact[key]==='string'?contact[key].trim():key==='lastName'&&typeof contact.name==='string'?contact.name.trim():'' ])),adults,children,parcelServices:services,family:contact.family===true,emergency:contact.emergency===true,location,...(type==='company'?{companyCategory:companyCategoryOf(contact)}:{}),...explicitType}
}
const contactCollator=new Intl.Collator('nl-NL',{sensitivity:'base',numeric:true})
const personName=contact=>[contact.firstName,contact.prefix,contact.lastName].filter(Boolean).join(' ')
const adultContactName=adult=>typeof adult==='string'?adult:[adult?.name,adult?.prefix,adult?.lastName].filter(Boolean).join(' ')
const familyName=contact=>['Familie',contact.prefix,contact.lastName].filter(Boolean).join(' ')
function childContactName(child,now=new Date()){
 if(!child.name||!child.birthday)return child.name
 const [year,month,day]=child.birthday.split('-').map(Number)
 let age=now.getFullYear()-year
 if(now.getMonth()+1<month||now.getMonth()+1===month&&now.getDate()<day)age--
 if(age===0){
  let months=(now.getFullYear()-year)*12+now.getMonth()+1-month
  if(now.getDate()<day)months--
  months=Math.max(0,months)
  return child.name+' ('+months+' '+(months===1?'maand':'maanden')+')'
 }
 return child.name+(age>0&&age<30?' ('+age+' jaar)':'')
}
function joinContactNames(names){
 names=names.filter(Boolean)
 return names.length<2?names[0]||'':names.slice(0,-1).join(', ')+' & '+names.at(-1)
}
function familyContactLine(contact){
 return joinContactNames([...(contact.adults||[]).map(adultContactName),...(contact.children||[]).map(child=>childContactName(child))])
}
const regularContactNames=contact=>[personName(contact),...(contact.adults||[]).map(adultContactName)].filter(Boolean)
const formalPersonName=contact=>[contact.lastName,[contact.prefix,contact.firstName].filter(Boolean).join(' ')].filter(Boolean).join(', ')
const contactTitleText=contact=>contactTypeOf(contact)==='location'?contact.locationName||'Naamloze locatie'
 :contactTypeOf(contact)==='company'?contact.company||'Naamloos bedrijf'
 :(contact.family?familyName(contact):joinContactNames(regularContactNames(contact)))||'Naamloos contact'
const contactPersonLine=contact=>contactTypeOf(contact)==='company'?joinContactNames(regularContactNames(contact))
 :contactTypeOf(contact)==='contact'&&contact.family?familyContactLine(contact):''
function compareContacts(a,b){
 const left=a.location?[a.locationName]:contactTypeOf(a)==='company'?[a.company,a.lastName,a.prefix,a.firstName]:[a.lastName,a.prefix,a.firstName,a.company]
 const right=b.location?[b.locationName]:contactTypeOf(b)==='company'?[b.company,b.lastName,b.prefix,b.firstName]:[b.lastName,b.prefix,b.firstName,b.company]
 for(let i=0;i<left.length;i++){const order=contactCollator.compare(left[i]||'\uffff',right[i]||'\uffff');if(order)return order}
 return 0
}
async function addressKeyFromPin(pin,salt){
 const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:250000},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
function addressDatabase(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('thuis.secure.v1',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('keys')
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 })
}
async function addressDeviceKey(){
 const db=await addressDatabase()
 const existing=await new Promise((resolve,reject)=>{
  const request=db.transaction('keys').objectStore('keys').get('address')
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 })
 if(existing)return existing
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 await new Promise((resolve,reject)=>{
  const transaction=db.transaction('keys','readwrite')
  transaction.objectStore('keys').put(key,'address')
  transaction.oncomplete=resolve
  transaction.onerror=()=>reject(transaction.error)
 })
 return key
}
async function encryptedAddressBook(contacts){
 const key=await addressDeviceKey(),iv=crypto.getRandomValues(new Uint8Array(12))
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(contacts)))
 return {v:2,iv:bytesTo64(iv),data:bytesTo64(new Uint8Array(data))}
}
function storedAddressBook(){
 try{return JSON.parse(localStorage.getItem(addressKey)||'null')}catch{return null}
}
function addressGate(){
 head.innerHTML='<div class="refreshTitle"><h1>Adresboek</h1>'+refreshIcon+'</div>'
 board.innerHTML='<section class="addressGate"><h2>Oud adresboek omzetten</h2><p>Voer eenmalig de eerdere pincode in. Daarna opent het adresboek zonder vergrendeling.</p><form onsubmit="event.preventDefault();unlockAddressBook()"><label>Pincode<input id="addressPin" type="password" inputmode="numeric" pattern="[0-9]{4,8}" minlength="4" maxlength="8" autocomplete="off" required autofocus></label><p id="addressError" role="status"></p><button class="primary">Omzetten</button><button type="button" onclick="resetAddressBook()">Oud adresboek wissen</button></form></section>'
 document.getElementById('addressPin')?.focus()
}
async function unlockAddressBook(){
 const pin=document.getElementById('addressPin')?.value||''
 const error=document.getElementById('addressError')
 if(!/^\d{4,8}$/.test(pin)){error.textContent='Gebruik 4 tot 8 cijfers.';return}
 try{
  const saved=storedAddressBook()
  if(saved?.v!==1)throw Error()
  const key=await addressKeyFromPin(pin,bytesFrom64(saved.salt))
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytesFrom64(saved.iv)},key,bytesFrom64(saved.data))
  const contacts=JSON.parse(new TextDecoder().decode(plain))
  if(!validContacts(contacts))throw Error()
  await writeAddressBook(contacts.map(normalizeContact));scheduleAddressSync();renderAddressBook()
 }catch{error.textContent='Onjuiste pincode of beschadigd adresboek.'}
}
function resetAddressBook(){
 if(!confirm('Het oude adresboek definitief wissen? Dit kan niet ongedaan worden gemaakt.'))return
 try{localStorage.removeItem(addressKey)}catch{return}
 addressContacts=[];setEmergencyButton(addressContacts);scheduleAddressSync();renderAddressBook()
}
async function readAddressBook(){
 const saved=storedAddressBook()
 if(!saved)return []
 if(saved.v===1)return null
 if(saved.v!==2||typeof saved.iv!=='string'||typeof saved.data!=='string')throw Error()
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytesFrom64(saved.iv)},await addressDeviceKey(),bytesFrom64(saved.data))
 const contacts=JSON.parse(new TextDecoder().decode(plain))
 if(!validContacts(contacts))throw Error()
 return contacts.map(normalizeContact)
}
async function writeAddressBook(contacts){
 const normalized=contacts.map(normalizeContact)
 localStorage.setItem(addressKey,JSON.stringify(await encryptedAddressBook(normalized)))
 addressContacts=normalized
 setEmergencyButton(normalized)
}
function addressLink(label,value,kind,bare=false){
 if(!value)return ''
 const href=kind==='phone'?'tel:'+encodeURIComponent(value):kind==='email'?'mailto:'+encodeURIComponent(value):'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(value)
 return '<p><a href="'+href+'" '+(kind==='address'?'target="_blank" rel="noopener noreferrer"':'')+'>'+(bare?'':esc(label)+': ')+esc(value)+'</a></p>'
}
const addressAlphabet=['0-9',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
function addressGroupKey(contact){
 const value=(contact.locationName||contact.company||contact.lastName||contact.firstName||contactTitleText(contact)).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase()
 return /^\d/.test(value)?'0-9':/^[A-Z]/.test(value)?value[0]:'#'
}
const addressGroupId=key=>'address-group-'+(key==='#'?'other':key.toLowerCase())
const openingDays=[['Ma','Maandag'],['Di','Dinsdag'],['Wo','Woensdag'],['Do','Donderdag'],['Vr','Vrijdag'],['Za','Zaterdag'],['Zo','Zondag']]
const openingDayIndex={ma:0,di:1,wo:2,do:3,vr:4,za:5,zo:6}
const openingDayToken='(?:ma(?:andag)?|di(?:nsdag)?|wo(?:ensdag)?|do(?:nderdag)?|vr(?:ijdag)?|za(?:terdag)?|zo(?:ndag)?)'
const openingLinePattern=new RegExp('^('+openingDayToken+')(?:\\s*[–—-]\\s*('+openingDayToken+'))?\\s*:?\\s+(.+)$','i')
function parseOpeningHours(value=''){
 const days=Array(7).fill(''),extra=[]
 for(const line of String(value).split(/\r?\n/).map(line=>line.trim()).filter(Boolean)){
  const match=line.match(openingLinePattern)
  if(!match){extra.push(line);continue}
  const start=openingDayIndex[match[1].slice(0,2).toLowerCase()],end=match[2]?openingDayIndex[match[2].slice(0,2).toLowerCase()]:start
  if(start==null||end==null||end<start){extra.push(line);continue}
  for(let day=start;day<=end;day++)days[day]=match[3].trim()
 }
 return {days,extra:extra.join(' / ')}
}
// Opening status is based on the saved weekly schedule, not live business data.
function openingIntervals(value){
 const text=String(value||'').trim().toLowerCase()
 if(!text)return null
 if(/^(gesloten|dicht|niet open)$/.test(text))return []
 if(/^(24\s*\/\s*7|24\s*(?:uur|u)(?:\s*open)?|dag en nacht|hele dag(?: open)?|doorlopend|altijd open)$/.test(text))return [[0,1440]]
 const intervals=[]
 for(const segment of text.split(/\s*(?:[,;/]|\ben\b)\s*/)){
  const match=segment.trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(?:uur|u)?\s*(?:[-–—]|tot)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(?:uur|u)?$/)
  if(!match)return null
  const toMinutes=(h,m)=>Number(h)*60+Number(m||0)
  const start=toMinutes(match[1],match[2]),end=toMinutes(match[3],match[4])
  if(start>=1440||end>1440||Number(match[2]||0)>=60||Number(match[4]||0)>=60||start===end)return null
  intervals.push([start,end<start?end+1440:end])
 }
 return intervals
}
function openingStatusFor(value,now=new Date()){
 const parsed=parseOpeningHours(value)
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]))
 const day=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(parts.weekday)
 const minute=Number(parts.hour)*60+Number(parts.minute)
 const today=openingIntervals(parsed.days[day]),previous=openingIntervals(parsed.days[(day+6)%7])
 if(previous?.some(([start,end])=>end>1440&&minute<end-1440))return 'open'
 if(today===null)return null
 return today.some(([start,end])=>minute>=start&&minute<end)?'open':'closed'
}
function openingStatusHTML(value,now=new Date()){
 if(!value)return ''
 const status=openingStatusFor(value,now)
 return '<span class="openingStatus" data-opening-hours="'+encodeURIComponent(value)+'" data-status="'+(status||'')+'" title="Volgens de opgeslagen reguliere openingstijden"'+(status?'':' hidden')+'>'+(status==='open'?'Open':status==='closed'?'Gesloten':'')+'</span>'
}
function refreshEmergencyOpeningStatus(now=new Date()){
 if(!emergencyDialog.open)return
 emergencyList.querySelectorAll('[data-opening-hours]').forEach(badge=>{
  const status=openingStatusFor(decodeURIComponent(badge.dataset.openingHours),now)
  badge.dataset.status=status||''
  badge.textContent=status==='open'?'Open':status==='closed'?'Gesloten':''
  badge.hidden=!status
 })
}
function companyPeople(contact){
 return [{name:personName(contact),phone:contact.personPhone,email:contact.personEmail},...(contact.adults||[]).map(adult=>({name:adultContactName(adult),phone:adult.phone,email:adult.email}))].filter(person=>person.name||person.phone||person.email)
}
function companyPeopleHTML(contact){
 const people=companyPeople(contact)
 return people.length?'<div class="companyPeople"><h3>Contactpersonen</h3>'+people.map(person=>'<div class="companyPerson">'+(person.name?'<strong>'+esc(person.name)+'</strong>':'')+addressLink('Telefoon',person.phone,'phone',true)+addressLink('E-mail',person.email,'email',true)+'</div>').join('')+'</div>':''
}
function setContactOpeningHours(value){
 const parsed=parseOpeningHours(value)
 contactOpeningHours.querySelectorAll('[data-opening-day]').forEach((input,index)=>input.value=parsed.days[index]||'')
 contactOpeningHoursExtra.value=parsed.extra
}
function readContactOpeningHours(){
 const lines=Array.from(contactOpeningHours.querySelectorAll('[data-opening-day]'),(input,index)=>input.value.trim()?openingDays[index][0]+' '+input.value.trim():'').filter(Boolean)
 const extra=contactOpeningHoursExtra.value.trim();if(extra)lines.push(extra)
 return lines.join('\n')
}
function openingHoursHTML(value,withStatus=false){
 const parsed=parseOpeningHours(value),rows=parsed.days.map((hours,index)=>hours?'<dt>'+openingDays[index][0]+'</dt><dd>'+esc(hours)+'</dd>':'').join('')+(parsed.extra?'<dt>Info</dt><dd>'+esc(parsed.extra)+'</dd>':'')
 return '<div class="openingHours">'+(withStatus?'<div class="emergencyHoursHeading">'+openingStatusHTML(value)+'<h3>Openingstijden</h3></div>':'<h3>Openingstijden</h3>')+'<dl class="openingHoursGrid">'+rows+'</dl></div>'
}
const dogContactIcon=uiIcon('dog')
const catContactIcon=uiIcon('cat')
const parcelBadgesHTML=services=>services?.length?'<div class="locationServiceBadges">'+services.map(service=>'<span class="parcelBadge" data-service="'+service+'">'+service+'</span>').join('')+'</div>':''
function contactCardHTML({contact,index}){
 const title=contactTitleText(contact),person=contactPersonLine(contact)
 const pets=[contact.dogs?'<span aria-label="Hond">'+dogContactIcon+esc(contact.dogs)+'</span>':'',contact.cats?'<span aria-label="Kat">'+catContactIcon+esc(contact.cats)+'</span>':''].filter(Boolean).join('')
 const organization=contactTypeOf(contact)!=='contact'
 const notes=contact.notes?'<p class="contactNotes">'+esc(contact.notes)+'</p>':''
 const badges=parcelBadgesHTML(contact.parcelServices)
 const footer=organization&&(notes||badges)?'<div class="contactDetailsFooter">'+notes+badges+'</div>':''
 const details=addressLink('Adres',contact.address,'address',true)+addressLink('Telefoon',contact.phone,'phone',true)+addressLink('E-mail',contact.email,'email',true)
 return '<section class="contactCard'+(contactTypeOf(contact)!=='contact'?' companyCard':'')+(contact.family?' familyCard':'')+'"><button class="editContact" aria-label="Wijzig '+esc(title).replaceAll('"','&quot;')+'" onclick="editContact('+index+')">Wijzig</button><h2>'+esc(title)+'</h2>'+(contact.emergency?'<span class="emergencyBadge">'+uiIcon('triangle-alert')+'Noodcontact</span>':'')+(person&&contactTypeOf(contact)!=='company'?'<p class="contactPerson">'+esc(person)+'</p>':'')+(pets?'<p class="contactPets">'+pets+'</p>':'')+'<div class="contactCardBody"><div class="contactDetails">'+details+(contactTypeOf(contact)==='company'?companyPeopleHTML(contact):'')+footer+'</div>'+(contactTypeOf(contact)!=='contact'&&contact.openingHours?openingHoursHTML(contact.openingHours):'')+'</div>'+(!organization?notes+badges:'')+'</section>'
}

const emergencyFlag=document.createElement('label')
emergencyFlag.className='emergencyFlag'
emergencyFlag.innerHTML='<input id="contactEmergency" type="checkbox">Noodcontact'
contactDialog.querySelector('.contactNameRow').after(emergencyFlag)
const companyPersonFields=document.createElement('div')
companyPersonFields.className='companyPersonFields'
companyPersonFields.hidden=true
companyPersonFields.innerHTML='<label>Telefoon contactpersoon<input id="contactPersonPhone" type="tel" maxlength="40"></label><label>E-mail contactpersoon<input id="contactPersonEmail" type="email" maxlength="120"></label>'
emergencyFlag.before(companyPersonFields)
const locationFields=document.createElement('div')
locationFields.className='locationFields'
locationFields.hidden=true
locationFields.innerHTML='<label>Naam locatie<input id="contactLocationName" maxlength="120" placeholder="Bijvoorbeeld luierafvalpunt centrum"></label>'
const parcelEditor=document.createElement('fieldset')
parcelEditor.className='locationBadgeEditor'
parcelEditor.hidden=true
parcelEditor.innerHTML='<legend>Pakketdiensten</legend><div class="locationBadgeChoices">'+parcelServices.map(service=>'<label><input type="checkbox" value="'+service+'"><span class="parcelBadge" data-service="'+service+'">'+service+'</span></label>').join('')+'</div>'
contactCompany.closest('label').before(locationFields)
const companyCategoryField=document.createElement('label')
companyCategoryField.className='companyCategoryField'
companyCategoryField.hidden=true
companyCategoryField.innerHTML='Categorie<select id="contactCompanyCategory">'+Object.entries(companyCategories).map(([key,category])=>'<option value="'+key+'">'+category.name+'</option>').join('')+'</select>'
contactCompany.closest('label').after(companyCategoryField)
const companyCategorySelect=companyCategoryField.querySelector('select')
companyCategorySelect.addEventListener('change',()=>{if(contactType.value==='company')contactTitle.textContent=companyCategories[companyCategorySelect.value].name+(addressIndex<0?' toevoegen':' wijzigen')})
contactDialog.querySelector('.contactNameRow').after(parcelEditor)
function emergencyContactHTML(contact){
 const title=contactTitleText(contact),person=contactPersonLine(contact),company=contactTypeOf(contact)==='company'
 const pets=[contact.dogs?'<span aria-label="Hond">'+dogContactIcon+esc(contact.dogs)+'</span>':'',contact.cats?'<span aria-label="Kat">'+catContactIcon+esc(contact.cats)+'</span>':''].filter(Boolean).join('')
 const phone=contact.phone?'<p class="emergencyPhone"><a href="tel:'+encodeURIComponent(contact.phone)+'">'+esc(contact.phone)+'</a></p>':''
 const route=contact.address?'<div class="emergencyActions"><a href="https://www.google.com/maps/search/?api=1&amp;query='+encodeURIComponent(contact.address)+'" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg><span>Route</span></a></div>':''
 const companyContacts=company?companyPeople(contact):[]
 const emailOnly=contact.email&&!contact.phone&&!contact.address&&!companyContacts.some(p=>p.phone||p.email)
 const hours=contact.openingHours?openingHoursHTML(contact.openingHours,true):''
 const right=phone+(contact.notes?'<p class="emergencyNotes">'+esc(contact.notes)+'</p>':'')+hours
 return '<section class="contactCard emergencyContact'+(company?' companyCard':'')+(contact.family?' familyCard':'')+(right?' hasEmergencyRight':'')+'"><div class="emergencyLayout"><div class="emergencyLeft"><div class="emergencyName"><h2>'+esc(title)+'</h2></div>'+
  (person&&!company?'<p class="contactPerson">'+esc(person)+'</p>':'')+(pets?'<p class="contactPets">'+pets+'</p>':'')+
  '<div class="contactDetails">'+addressLink('Adres',contact.address,'address',true)+parcelBadgesHTML(contact.parcelServices)+route+(emailOnly?addressLink('E-mail',contact.email,'email',true):'')+(company?companyPeopleHTML(contact):'')+'</div>'+
  (!contact.phone&&!contact.email&&!contact.address&&!companyContacts.some(p=>p.phone||p.email)?'<p>Geen telefoonnummer, e-mailadres of adres ingevuld.</p>':'')+'</div>'+
  (right?'<div class="emergencyRight">'+right+'</div>':'')+'</div></section>'
}
let emergencyButtonRevision=0
function setEmergencyButton(contacts){
 emergencyButtonRevision++
 emergencyAvailable=!!contacts?.some(contact=>contact.emergency)
 sidebarEmergencyButton.hidden=!emergencyAvailable||!tabEnabled('emergency')
}
async function refreshEmergencyButton(){
 const revision=++emergencyButtonRevision
 const contacts=await readAddressBook().catch(()=>null)
 if(revision===emergencyButtonRevision)setEmergencyButton(contacts)
}
window.addEventListener('storage',event=>{
 if(event.key===addressKey||event.key===null)refreshEmergencyButton()
})
async function openEmergencyContacts(){
 let contacts
 try{contacts=await readAddressBook()}catch{emergencyList.innerHTML='<p>Het adresboek kon niet worden geladen.</p>';emergencyDialog.showModal();return}
 if(contacts===null){emergencyList.innerHTML='<p>Zet eerst het oude adresboek om via Adresboek.</p>';emergencyDialog.showModal();return}
 contacts=contacts.filter(contact=>contact.emergency).sort(compareContacts)
 emergencyList.innerHTML=contacts.length?contacts.map(emergencyContactHTML).join(''):'<p>Er zijn nog geen noodcontacten gemarkeerd. Open een contact in het adresboek en vink <strong>Noodcontact</strong> aan.</p>'
 emergencyDialog.showModal()
}
function scrollAddressGroup(key){
 document.getElementById(addressGroupId(key))?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})
}
function addressDirectoryHTML(rows,emptyText){
 const groups=new Map()
 for(const row of rows){const key=addressGroupKey(row.contact);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row)}
 const order=[...addressAlphabet,'#']
 const content=order.filter(key=>groups.has(key)).map(key=>'<section class="addressGroup" id="'+addressGroupId(key)+'"><h2 class="addressGroupHeader">'+(key==='0-9'?'0–9':key)+'</h2><div class="addressGroupCards">'+groups.get(key).map(contactCardHTML).join('')+'</div></section>').join('')||'<section class="addressEmpty"><p>'+emptyText+'</p></section>'
 const index=addressAlphabet.map(key=>'<button type="button" aria-label="Ga naar '+(key==='0-9'?'0 tot en met 9':key)+'" onclick="scrollAddressGroup(\''+key+'\')" '+(groups.has(key)?'':'disabled')+'>'+(key==='0-9'?'0–9':key)+'</button>').join('')
 return '<div class="addressDirectory"><div class="addressGroups">'+content+'</div><div class="addressAlphabet" role="navigation" aria-label="Alfabetische index">'+index+'</div></div>'
}
function setAddressLocationFilter(filter){
 if(!Object.hasOwn(addressLocationFilters,filter))return
 addressLocationFilter=filter
 return renderAddressBook(board.querySelector('.addressTools input[type=search]')?.value||'','locations')
}
async function renderAddressBook(query='',view=addressView){
 addressView=view==='locations'?'locations':'contacts'
 if(extraTab==='address')saveCurrentView()
 board.className=addressView==='locations'?'addressBookLocations':''
 try{addressContacts=await readAddressBook()}catch{board.textContent='Het adresboek kon niet worden geladen.';return}
 if(addressContacts===null){addressGate();return}
 const addLabel=addressView==='locations'?'Locatie':'Contact'
 head.innerHTML='<div class="refreshTitle"><h1>Adresboek</h1>'+refreshIcon+'</div><button class="primary" onclick="editContact()">+ '+addLabel+'</button>'
 const addressNavigation=[['contacts','Contacten'],['locations','Locaties en openingstijden']].map(([key,label])=>'<button class="'+(addressView===key?'on':'')+'" aria-pressed="'+(addressView===key)+'" onclick="renderAddressBook(\'\',\''+key+'\')">'+label+'</button>').join('')
 const filters=addressView==='locations'?'<div class="addressFilterRow"><div class="addressLocationFilters" role="group" aria-label="Filter locaties">'+Object.entries(addressLocationFilters).map(([key,filter])=>'<button class="'+(addressLocationFilter===key?'on':'')+'" aria-pressed="'+(addressLocationFilter===key)+'" onclick="setAddressLocationFilter(\''+key+'\')">'+filter.label+'</button>').join('')+'</div></div>':''
 board.innerHTML='<div class="addressTools"><div class="addressViews">'+addressNavigation+'</div><input type="search" aria-label="Zoek in adresboek" placeholder="Zoek naam, adres of telefoon" value="'+esc(query).replaceAll('"','&quot;')+'" oninput="filterAddressBook(this.value)">'+filters+'</div><div class="addressResults"></div>'
 filterAddressBook(query)
}
function filterAddressBook(query){
 const results=board.querySelector('.addressResults')
 if(!results)return
 const term=query.trim().toLocaleLowerCase('nl-NL')
 const inView=contact=>addressView==='contacts'?contactTypeOf(contact)==='contact':contactTypeOf(contact)!=='contact'&&(addressLocationFilter==='all'||contactViewOf(contact)===addressLocationFilter)
 const rows=addressContacts.map((contact,index)=>({contact,index})).filter(({contact})=>inView(contact)&&(!term||[contactTitleText(contact),...Object.entries(contact).filter(([field])=>!['type','locationType','companyCategory'].includes(field)).map(([,value])=>value)].flatMap(value=>Array.isArray(value)?value.flatMap(item=>typeof item==='string'?item:Object.values(item)):value).some(v=>typeof v==='string'&&v.toLocaleLowerCase('nl-NL').includes(term)))).sort((a,b)=>compareContacts(a.contact,b.contact))
 const singular=addressView==='contacts'?'contact':addressLocationFilters[addressLocationFilter].singular
 const emptyText=term?'Geen resultaten gevonden.':'Voeg je eerste '+singular+' toe.'
 results.innerHTML=addressDirectoryHTML(rows,emptyText)
}

function addContactAdult(adult={}){
 if(contactAdults.children.length>=20)return
 if(typeof adult==='string')adult={name:adult,prefix:'',lastName:'',birthday:''}
 const row=document.createElement('div')
 row.className='adultContactRow'
 row.innerHTML='<label>Voornaam<input maxlength="60" class="adultContactName"></label><label>Voorvoegsel<input maxlength="30" class="adultContactPrefix" placeholder="van, de, van der"></label><label>Achternaam<input maxlength="80" class="adultContactLastName"></label><label>Geboortedatum<input type="date" class="adultContactBirthday"></label><label class="companyAdultField">Telefoon<input type="tel" maxlength="40" class="adultContactPhone"></label><label class="companyAdultField">E-mail<input type="email" maxlength="120" class="adultContactEmail"></label><button type="button" aria-label="Volwassene verwijderen">Verwijder</button>'
 row.querySelector('.adultContactName').value=adult.name||''
 row.querySelector('.adultContactPrefix').value=adult.prefix||''
 row.querySelector('.adultContactLastName').value=adult.lastName||''
 row.querySelector('.adultContactPhone').value=adult.phone||''
 row.querySelector('.adultContactEmail').value=adult.email||''
 row.querySelectorAll('.companyAdultField input').forEach(input=>input.disabled=contactType.value!=='company')
 const birthday=row.querySelector('.adultContactBirthday');birthday.value=adult.birthday||'';birthday.max=new Date().toISOString().slice(0,10)
 row.querySelector('button').onclick=()=>row.remove()
 contactAdults.appendChild(row)
 if(contactDialog.open&&arguments.length===0)row.querySelector('.adultContactName').focus()
}
function setContactAdults(adults){
 contactAdults.replaceChildren()
 for(const name of adults||[])addContactAdult(name)
}
function readContactAdults(){
 return Array.from(contactAdults.querySelectorAll('.adultContactRow'),row=>({name:row.querySelector('.adultContactName').value.trim(),prefix:row.querySelector('.adultContactPrefix').value.trim(),lastName:row.querySelector('.adultContactLastName').value.trim(),birthday:row.querySelector('.adultContactBirthday').value,phone:row.querySelector('.adultContactPhone').value.trim(),email:row.querySelector('.adultContactEmail').value.trim()})).filter(adult=>adult.name||adult.prefix||adult.lastName||adult.birthday||adult.phone||adult.email)
}
function addContactChild(child={}){
 if(contactChildren.children.length>=20)return
 const row=document.createElement('div')
 row.className='childContactRow'
 row.innerHTML='<label>Naam<input maxlength="60" class="childContactName"></label><label>Geboortedatum<input type="date" class="childContactBirthday"></label><button type="button" aria-label="Kind verwijderen">Verwijder</button>'
 row.querySelector('.childContactName').value=child.name||''
 const birthday=row.querySelector('.childContactBirthday');birthday.value=child.birthday||'';birthday.max=new Date().toISOString().slice(0,10)
 row.querySelector('button').onclick=()=>row.remove()
 contactChildren.appendChild(row)
}
function setContactChildren(children){
 contactChildren.replaceChildren()
 for(const child of children||[])addContactChild(child)
}
function readContactChildren(){
 return Array.from(contactChildren.querySelectorAll('.childContactRow'),row=>({name:row.querySelector('.childContactName').value.trim(),birthday:row.querySelector('.childContactBirthday').value})).filter(child=>child.name||child.birthday)
}
function changeContactType(){
 const previous=contactDialog.dataset.contactType
 if(previous==='location'&&contactType.value==='company'&&!contactCompany.value.trim()){
  contactCompany.value=contactLocationName.value.trim()
 }
 if(previous==='company'&&contactType.value==='location'&&!contactLocationName.value.trim()){
  contactLocationName.value=contactCompany.value.trim()
 }
 toggleFamilyFields()
}
function toggleFamilyFields(){
 const type=contactType.value,isLocation=type==='location',isCompany=type==='company'
 const family=type==='contact'&&contactFamily.checked
 contactDialog.dataset.contactType=type
 contactTitle.textContent=(isCompany?companyCategories[companyCategorySelect.value].name:contactTypes[type].name)+(addressIndex<0?' toevoegen':' wijzigen')
 locationFields.hidden=!isLocation
 parcelEditor.hidden=type==='contact'
 contactCompany.closest('label').hidden=!isCompany
 companyCategoryField.hidden=!isCompany
 companyCategorySelect.disabled=!isCompany
 contactPersonHeading.hidden=!isCompany
 companyPersonFields.hidden=!isCompany
 contactPersonPhone.disabled=contactPersonEmail.disabled=!isCompany
 contactPhone.closest('label').firstChild.textContent=isCompany?'Telefoon bedrijf':'Telefoon'
 contactEmail.closest('label').firstChild.textContent=isCompany?'E-mail bedrijf':'E-mail'
 contactAdults.querySelectorAll('.companyAdultField input').forEach(input=>input.disabled=!isCompany)
 contactOpeningHours.closest('fieldset').hidden=type==='contact'
 contactDialog.querySelector('.contactNameRow').hidden=isLocation
 contactFamily.closest('label').hidden=type!=='contact'
 emergencyFlag.hidden=isLocation
 if(family&&!contactAdults.children.length)addContactAdult(contactFirstName.value.trim())
 contactFirstName.closest('.firstNameField').hidden=family
 const adultFields=contactAdults.closest('.familyAdults')
 adultFields.hidden=isLocation
 adultFields.querySelector('legend').textContent=isCompany?'Extra contactpersonen':family?'Volwassenen':'Extra volwassenen'
 adultFields.querySelector(':scope > button').textContent=isCompany?'＋ Contactpersoon toevoegen':'＋ Volwassene toevoegen'
 contactChildren.closest('.familyChildren').hidden=!family
 contactDogs.closest('.familyPets').hidden=type!=='contact'
}
function editContact(index=-1){
 addressIndex=index
 const saved=addressContacts[index]
 const contact=saved||normalizeContact()
 const defaults=addressView==='locations'?addressLocationFilters[addressLocationFilter]:{type:'contact'}
 contactType.value=saved?contactTypeOf(saved):defaults.type
 companyCategorySelect.value=saved?companyCategoryOf(saved):(defaults.category||'company')
 contactLocationName.value=contact.locationName;contactCompany.value=contact.company;parcelEditor.querySelectorAll('input').forEach(input=>input.checked=contact.parcelServices.includes(input.value));contactFamily.checked=contact.family;contactEmergency.checked=contact.emergency;setContactAdults(contact.adults);setContactChildren(contact.children);contactDogs.value=contact.dogs;contactCats.value=contact.cats;contactFirstName.value=contact.firstName;contactPrefix.value=contact.prefix;contactLastName.value=contact.lastName;contactPersonPhone.value=contact.personPhone;contactPersonEmail.value=contact.personEmail;contactAddress.value=contact.address;contactPhone.value=contact.phone;contactEmail.value=contact.email;setContactOpeningHours(contact.openingHours);contactNotes.value=contact.notes;toggleFamilyFields()
 removeContact.hidden=index<0;contactError.textContent='';contactDialog.showModal()
 const firstField=contactType.value==='location'?contactLocationName:contactType.value==='company'?contactCompany:contactFamily.checked?contactLastName:contactFirstName
 firstField.focus()
}
async function saveContact(remove=false){
 const type=contactType.value,isLocation=type==='location',isCompany=type==='company'
 const family=type==='contact'&&contactFamily.checked
 if(isLocation&&!contactLocationName.value.trim()&&!remove){contactError.textContent='Vul een naam voor de locatie in.';contactLocationName.focus();return}
 const previous=addressContacts[addressIndex],sameCompany=isCompany&&previous&&contactTypeOf(previous)==='company'
 const selectedServices=type==='contact'?[]:Array.from(parcelEditor.querySelectorAll('input:checked'),input=>input.value)
 const contact=normalizeContact({
  type,companyCategory:isCompany?companyCategorySelect.value:undefined,locationName:isLocation?contactLocationName.value:'',locationType:isLocation?(previous?.locationType||''):'',
  parcelServices:selectedServices,company:isCompany?contactCompany.value:'',family,emergency:!isLocation&&contactEmergency.checked,
  adults:isLocation?[]:readContactAdults(),children:family||sameCompany?readContactChildren():[],
  dogs:type==='contact'||sameCompany?contactDogs.value:'',cats:type==='contact'||sameCompany?contactCats.value:'',
  firstName:isLocation||family?'':contactFirstName.value,prefix:isLocation?'':contactPrefix.value,lastName:isLocation?'':contactLastName.value,
  address:contactAddress.value,phone:contactPhone.value,email:contactEmail.value,personPhone:contactPersonPhone.value,personEmail:contactPersonEmail.value,openingHours:type==='contact'?(previous?.openingHours||''):readContactOpeningHours(),notes:contactNotes.value
 })
 if(remove&&!confirm(contact.location?'Deze locatie verwijderen?':isCompany?'Dit bedrijf verwijderen?':'Dit contact verwijderen?'))return
 const next=addressContacts.slice()
 if(remove)next.splice(addressIndex,1);else if(addressIndex<0)next.push(contact);else next[addressIndex]=contact
 next.sort(compareContacts)
 try{
  await writeAddressBook(next);scheduleAddressSync();contactDialog.close()
  if(!remove){
   addressView=type==='contact'?'contacts':'locations'
   if(addressView==='locations'&&addressLocationFilter!=='all')addressLocationFilter=contactViewOf(contact)
  }
  await renderAddressBook()
  if(!remove&&previous&&contactViewOf(previous)!==contactViewOf(contact))scrollAddressGroup(addressGroupKey(contact))
 }catch{contactError.textContent='Opslaan is niet gelukt.'}
}
const bookKey='thuis.recipes.v1'
function readBook(){
 const entries=JSON.parse(localStorage.getItem(bookKey)||'[]')
 if(!Array.isArray(entries)||!entries.every(r=>typeof r?.name==='string'&&typeof r.url==='string'&&validLink(r.url)))throw Error()
 return entries
}
function writeBook(entries){
 localStorage.setItem(bookKey,JSON.stringify(entries))
 scheduleCloud()
}
function rememberExtraTab(tab){
 try{
  const url=new URL(location.href)
  if(url.hash&&!/^#tab=(energy|tasks|cleaning)$/.test(url.hash))return
  url.hash=['energy','tasks','cleaning'].includes(tab)?'tab='+tab:''
  if(url.href!==location.href)history.replaceState(history.state,'',url)
 }catch{}
}
function setExtra(tab){
 cancelCleaningRestore()
 rememberExtraTab(tab)
 closePlaceMenu()
 extraTab=tab
 kidsTab.className=tab==='kids'?'on':''
 recipesTab.className=tab==='recipes'?'on':''
 energyTab.className=tab==='energy'?'on':''
 cleaningTab.className=['tasks','cleaning'].includes(tab)?'on':''
 addressTab.className=tab==='address'?'on':''
}
function openExtra(tab){
 if(tab==='cleaning'&&!cleaningEnabled)tab='tasks'
 if(tab==='kids'&&!childOptions)return showDay(0)
 isHome=false
 setExtra(tab)
 saveCurrentView()
 overview.className=agenda.className=''
 dinner.innerHTML=''
 board.className=''
 const kids=tab==='kids',address=tab==='address'
 if(address){renderAddressBook();return}
 if(tab==='energy'){renderEnergyTab();return}
 if(tab==='cleaning'){renderCleaning();return}
 if(tab==='tasks'){renderTasks();return}
 head.innerHTML='<div class="refreshTitle"><h1>'+(kids?'Kinderen':'Recepten')+'</h1>'+refreshIcon+'</div>'+(kids?careButton(0):'<button class="border" onclick="importAH()">AH-menu plakken</button>'+'<button class="primary" onclick="editBookmark()">+ Recept</button>')
 if(kids){
  syncCalendar()
  const panels=people.map(([name],i)=>{
   if(!childProfiles[i])return ''
   const all=agendaItems().filter(x=>onDashboard(x)&&x.date===key(0)&&isBand(x)&&!x.holiday&&group(x).includes(i))
   const rows=list(0,i)
   const top=all.map(x=>'<button class="card" onclick="editEvent('+agendaItems().indexOf(x)+')"><strong>'+caption(x)+'</strong><time>'+(x.allDay?'Hele dag':x.a+'–'+x.b)+'</time></button>').join('')
   return '<section style="background:'+columnTint(i)+'"><h2>'+esc(name)+'</h2>'+top+(rows.length?cards(0,i):top?'':'<p>Geen afspraken vandaag</p>')+'</section>'
  }).join('')
  board.innerHTML='<div class="childHeading"><strong>Vandaag · '+fmt(0,{weekday:'long',day:'numeric',month:'long'})+'</strong><button class="border" onclick="showDay(0)">Open agenda →</button></div><div class="extraGrid">'+(panels||'<section><p>Vink bij een profiel ‘Toon in Kinderen’ aan om hier de planning te zien.</p><button class="primary" onclick="editNames()">Profielen bekijken</button></section>')+'</div>'
 }else renderBook()
}
function ahBookmark(name,raw){
 if(typeof name!=='string'||!name.trim()||!ahURL(raw))return null
 const url=recipeDestination(raw,name.trim())
 return ahURL(url)?{name:name.trim(),url}:null
}
function recipeIdentity(entry){
 const url=ahURL(entry.url)
 if(!url)return entry.url
 const path=new URL(recipeDestination(url,entry.name)).pathname
 const id=path.match(/^\/allerhande\/recept\/(R-R\d+)(?:\/|$)/i)
 return id?'allerhande:'+id[1].toUpperCase():'ah:'+path.replace(/\/$/,'')
}
function receiveAllerhandeRecipe(){
 const url=new URL(location.href)
 if(!url.hash.startsWith('#allerhande='))return
 const fragment=url.hash
 url.hash=''
 history.replaceState(history.state,'',url)
 if(fragment.length>48000){notice('Het gedeelde recept is te lang.');return}
 let imported
 try{imported=JSON.parse(new URLSearchParams(fragment.slice(1)).get('allerhande'))}
 catch{notice('Het gedeelde recept is ongeldig.');return}
 const name=typeof imported?.name==='string'?imported.name.trim():''
 const source=ahURL(imported?.url)
 const details=imported?.details
 const validLines=lines=>Array.isArray(lines)&&lines.length>0&&lines.length<=100
  &&lines.every(line=>typeof line==='string'&&line.trim()&&line.length<=3000)
 if(!name||name.length>200||!source||!/^\/allerhande\/recept\/R-R\d+(?:\/|$)/i.test(new URL(source).pathname)
    ||!validLines(details?.ingredients)||!validLines(details?.steps)){
  notice('Het gedeelde recept mist geldige ingrediënten, stappen of een AH-link.');return
 }
 const photo=photoLink(imported.photo)
 const shortText=value=>typeof value==='string'?value.trim().slice(0,120):''
 const record={name,url:source,details:{
  ingredients:details.ingredients.map(line=>line.trim()),
  steps:details.steps.map(line=>line.trim()),
  portions:shortText(details.portions),time:shortText(details.time)
 }}
 if(photo&&new URL(photo).hostname==='static.ah.nl')record.photo=photo
 try{
  const entries=readBook()
  const existing=entries.find(entry=>recipeIdentity(entry)===recipeIdentity(record))
  if(existing?.details?.ingredients?.length&&existing?.details?.steps?.length){
   openExtra('recipes')
   notice('Dit recept staat al in je receptenboek.')
   return
  }
  if(!confirm('Recept opslaan in je receptenboek?\n\n'+name))return
  if(existing){
   existing.details=record.details
   if(!existing.photo&&record.photo)existing.photo=record.photo
  }else entries.unshift(record)
  writeBook(entries)
  openExtra('recipes')
  notice('Recept opgeslagen in je receptenboek.')
 }catch{notice('Het recept kon niet worden opgeslagen.')}
}
function plannedBookmarks(entries){
 const known=new Set(entries.map(recipeIdentity)),choices=[]
 const threshold=storageKey(firstMealDay())
 const keys=[]
 for(let i=0;i<localStorage.length;i++){
  const k=localStorage.key(i)
  if(/^thuis\.menu\.v1\.\d{4}-\d\d-\d\d$/.test(k)&&k>=threshold)keys.push(k)
 }
 for(const k of keys.sort()){
  let meal
  try{meal=JSON.parse(localStorage.getItem(k))}catch{continue}
  const entry=ahBookmark(meal?.name,meal?.url)
  if(!entry)continue
  const id=recipeIdentity(entry)
  if(known.has(id))continue
  known.add(id)
  choices.push({...entry,key:k})
 }
 return choices
}
function addAHBookmark(entry){
 const entries=readBook()
 const id=recipeIdentity(entry)
 if(entries.some(r=>recipeIdentity(r)===id))return false
 writeBook([{name:entry.name,url:entry.url},...entries])
 return true
}
function savePlannedRecipe(k){
 try{
  const entry=plannedBookmarks(readBook()).find(x=>x.key===k)
  if(entry&&addAHBookmark(entry))notice('Toegevoegd aan je receptenboek')
  renderBook()
 }catch{notice('Recept opslaan is niet gelukt.')}
}
function photoLink(raw){
 const href=validLink(raw)
 if(!href)return ''
 const link=new URL(href)
 return link.username||link.password?'':href
}
function recipePhotoFailed(image){
 image.hidden=true
 image.nextElementSibling.hidden=false
}
function recipePicture(entry){
 const src=photoLink(entry.photo)
 return src?'<img class="recipePhoto" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(src).replaceAll('"','&quot;')+'" onerror="recipePhotoFailed(this)"><span class="recipePhotoError" hidden>Foto niet beschikbaar</span>':''
}
function parseRecipeData(blocks){
 function find(data){
  if(!data||typeof data!=='object')return
  if(Array.isArray(data))return data.map(find).find(Boolean)
  if([data['@type']].flat().includes('Recipe'))return data
  return find(data['@graph'])||find(data.mainEntity)
 }
 function lines(value){
  if(Array.isArray(value))return value.flatMap(lines)
  if(typeof value==='string')return value.split(/\n+/).map(t=>t.trim()).filter(Boolean)
  return value?lines(value.itemListElement||value.text||value.name):[]
 }
 for(const raw of [blocks].flat()){
  try{
   const r=find(typeof raw==='string'?JSON.parse(raw):raw)
   if(!r)continue
   const ingredients=lines(r.recipeIngredient),steps=lines(r.recipeInstructions)
   if(!ingredients.length||!steps.length)continue
   const image=[r.image].flat()[0]
   const photo=photoLink(typeof image==='string'?image:image?.url||image?.contentUrl)
   const portions=String([r.recipeYield].flat()[0]||'')
   const time=String(r.totalTime||r.cookTime||r.prepTime||'').replace(/^PT/,'').replace('H',' uur ').replace('M',' min').trim()
   return {ingredients,steps,portions,time,photo}
  }catch{}
 }
 return null
}
function uniqueIngredients(lines){
 const result=[]
 for(let i=0;i<lines.length;i++){
  const item=String(lines[i]).trim()
  if(!item)continue
  result.push(item)
  const amount=String(lines[i+1]||'').trim(),name=String(lines[i+2]||'').trim()
  if(name&&item.endsWith(' '+name)&&amount&&item.split(' ')[0]===amount.split(' ')[0])i+=2
  else if(item===lines[i+1])i++
 }
 return result
}
function recipeSteps(lines){
 lines=lines.filter(x=>!/^(printen|delen|bewaar|bewaren|kookstand|kookmodus|start met koken)$/i.test(x))
 const end=lines.findIndex(x=>/^(vegantip|variatietip|bereidingstip|combinatietip|bewaartip|serveertip|algemeen|bekijk ook dit recept)$/i.test(x))
 return end===-1?lines:lines.slice(0,end)
}
const recipePortionKey='thuis.recipes.portions.v1'
function recipePortionCount(value){
 const match=String(value??'').trim().match(/^(\d{1,2})(?:\s+(?:persoon|personen|porties?|servings?))?$/i)
 const count=Number(match?.[1])
 return count>=1&&count<=99?count:0
}
function readDefaultRecipePortions(){
 try{return recipePortionCount(localStorage.getItem(recipePortionKey))}
 catch{return 0}
}
function saveDefaultRecipePortions(input){
 const value=input.value.trim(),count=recipePortionCount(value)
 if(input.validity.badInput||(value&&!count)){
  input.value=readDefaultRecipePortions()||''
  notice('Kies een aantal van 1 tot 99 personen.')
  return
 }
 try{
  if(count)localStorage.setItem(recipePortionKey,String(count))
  else localStorage.removeItem(recipePortionKey)
  notice('Standaard aantal personen opgeslagen.')
 }catch{
  input.value=readDefaultRecipePortions()||''
  notice('Opslaan is niet gelukt.')
 }
}
const recipeFractions={'¼':1/4,'½':1/2,'¾':3/4,'⅓':1/3,'⅔':2/3,'⅛':1/8,'⅜':3/8,'⅝':5/8,'⅞':7/8}
const recipeAmountPattern=String.raw`(?:\d+\s*)?[¼½¾⅓⅔⅛⅜⅝⅞]|(?:\d+\s+)?\d+\/\d+|\d+(?:[.,]\d+)?`
const recipeAmountAtStart=new RegExp('^('+recipeAmountPattern+')(?:\\s*([-–])\\s*('+recipeAmountPattern+'))?(?=\\s|$)')
const formatRecipeAmount=new Intl.NumberFormat('nl-NL',{maximumFractionDigits:2,useGrouping:false})
function recipeAmount(value){
 const unicode=recipeFractions[value.at(-1)]
 if(unicode)return Number(value.slice(0,-1).trim())+unicode
 const fraction=value.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/)
 if(fraction)return Number(fraction[1]||0)+Number(fraction[2])/Number(fraction[3])
 return Number(value.replace(',','.'))
}
function scaleRecipeIngredient(line,base,count){
 if(!base||base===count)return line
 const match=line.match(recipeAmountAtStart)
 if(!match)return line
 const amounts=[match[1],match[3]].filter(Boolean).map(recipeAmount)
 if(!amounts.every(Number.isFinite))return line
 return amounts.map(n=>formatRecipeAmount.format(n*count/base)).join(match[2]||'')+line.slice(match[0].length)
}
function changeRecipePortions(button,delta){
 const recipe=button.closest('.cooking')
 const count=recipePortionCount(recipe.dataset.portions)+delta
 if(count<1||count>99)return
 const base=recipePortionCount(recipe.dataset.basePortions)
 recipe.dataset.portions=String(count)
 recipe.querySelector('.recipeServingCount').textContent=count===1?'1 persoon':count+' personen'
 recipe.querySelector('.recipePortionLess').disabled=count<=1
 recipe.querySelector('.recipePortionMore').disabled=count>=99
 for(const item of recipe.querySelectorAll('[data-ingredient]')){
  item.textContent=scaleRecipeIngredient(item.dataset.ingredient,base,count)
 }
}
function importedRecipe(entry){
 const r=entry.details
 if(!Array.isArray(r?.ingredients)||!Array.isArray(r.steps))return ''
 const base=recipePortionCount(r.portions),count=base&&(readDefaultRecipePortions()||base)
 const controls=base?'<div class="recipeServing"><button type="button" class="border recipePortionLess" aria-label="Eén persoon minder" onclick="changeRecipePortions(this,-1)" '+(count===1?'disabled':'')+'>−</button><span class="recipeServingCount" aria-live="polite">'+(count===1?'1 persoon':count+' personen')+'</span><button type="button" class="border recipePortionMore" aria-label="Eén persoon meer" onclick="changeRecipePortions(this,1)" '+(count===99?'disabled':'')+'>+</button></div>':''
 const ingredients=(r.edited?r.ingredients:uniqueIngredients(r.ingredients)).map(String)
 const steps=(r.edited?r.steps:recipeSteps(r.steps)).map(x=>'<li>'+esc(String(x))+'</li>').join('')
 const info=[!base&&r.portions,r.time].filter(Boolean).join(' · ')
 const amounts=ingredients.map(line=>'<li data-ingredient="'+esc(line).replaceAll('"','&quot;')+'">'+esc(scaleRecipeIngredient(line,base,count))+'</li>').join('')
 return '<details class="cooking" data-base-portions="'+base+'" data-portions="'+count+'"><summary>Bekijk recept</summary>'+controls+(info?'<p>'+esc(info)+'</p>':'')+'<h3>Ingrediënten</h3><ul>'+amounts+'</ul><h3>Bereiding</h3><ol>'+steps+'</ol></details>'
}
function recipeFromPage(html){
 if(typeof html!=='string'||!html)return null
 const template=document.createElement('template')
 template.innerHTML=html
 const doc=template.content
 const structured=parseRecipeData([...doc.querySelectorAll('script[type="application/ld+json"]')].map(el=>el.textContent))
 const photo=structured?.photo||photoLink(doc.querySelector('meta[property="og:image:secure_url"],meta[property="og:image"]')?.content||doc.querySelector('img[src*="static.ah.nl/static/recepten/"]')?.getAttribute('src'))
 if(structured)return {...structured,photo}
 doc.querySelectorAll('script,style,svg,noscript').forEach(el=>el.remove())
 const text=el=>el.textContent.replace(/\s+/g,' ').trim()
 const headings=[...doc.querySelectorAll('h2,h3')]
 function listAfter(label){
  const h=headings.find(el=>text(el).toLowerCase()===label)
  if(!h)return []
  const list=[...doc.querySelectorAll('ol,ul')].find(el=>(h.compareDocumentPosition(el)&4)&&!headings.some(other=>(h.compareDocumentPosition(other)&4)&&(other.compareDocumentPosition(el)&4)))
  return list?[...list.children].filter(el=>el.tagName==='LI'):[]
 }
 const ingredients=listAfter('ingrediënten').map(el=>{
  const label=el.querySelector('[aria-label^="Selecteer "]')?.getAttribute('aria-label')
  if(label)return label.slice(10).trim()
  el.querySelectorAll('[aria-hidden="true"]').forEach(node=>{if(text(el).length>text(node).length)node.remove()})
  return text(el).replace(/^(.{3,})\s*\1$/,'$1')
 }).filter(Boolean)
 const steps=listAfter('aan de slag').map(el=>text(el.querySelector('p')||el).replace(/^\d+[.)]?\s*(?=[A-Z])/,'')).filter(Boolean)
 if(!ingredients.length||!steps.length)return null
 const body=text(doc)
 return {ingredients,steps,portions:body.match(/(?:Aantal personen:?\s*|basis van )(\d+)/i)?.[1]||'',time:body.match(/\d+\s*min\.?\s*bereiden/i)?.[0]||'',photo}
}
const recipeClipboard=new WeakMap()
function rememberRecipePaste(event,field){
 const clipboard=event.clipboardData
 if(!clipboard)return
 recipeClipboard.set(field,{text:clipboard.getData('text/plain'),html:clipboard.getData('text/html')})
}
function savePastedRecipe(field){
 const status=field.parentElement.querySelector('[role=status]')
 const text=field.value.trim()
 if(!text){status.textContent='Plak eerst de recepttekst.';field.focus();return}
 const copied=recipeClipboard.get(field)
 const html=copied?.text.replace(/\r\n/g,'\n').trim()===text?copied.html:''
 try{
  let recipe=recipeFromPage(html)
  if(!recipe){
   const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
   const part=(title,end)=>{
    const start=lines.findIndex(x=>title.test(x))
    if(start<0)return []
    const result=[]
    for(const line of lines.slice(start+1)){
     if(end.test(line))break
     if(!/^\d+[.)]?$|^Aantal personen/i.test(line))result.push(line)
    }
    return result
   }
   const ingredients=part(/^Ingrediënten(?:\s*[:(].*)?$/i,/^(Kies producten|Ontdek meer|Aan de slag|Bereiding|Dit heb je nodig)/i)
   const steps=part(/^(Aan de slag|Bereiding|Zo maak je het)\s*:?$/i,/^(Wat vond je|Voedingswaarden|Gerelateerde recepten|Ingrediënten|Lekker van Albert Heijn)/i)
   if(ingredients.length&&steps.length)recipe={ingredients:uniqueIngredients(ingredients),steps:recipeSteps(steps),portions:text.match(/Aantal personen:?\s*(\d+)/i)?.[1]||'',time:''}
  }
  if(!recipe){status.textContent='Gebruik de kopjes Ingrediënten en Aan de slag of Bereiding, elk op een eigen regel.';return}
  const entries=readBook(),entry=entries[Number(field.dataset.index)]
  if(!entry||!field.isConnected)return
  const {photo,...details}=recipe
  entry.details=details
  const pastedImage=photo||html.match(/https:\/\/static\.ah\.nl\/static\/recepten\/[\w.-]+/i)?.[0]
  const unavailable=field.closest('section')?.querySelector('.recipePhotoError:not([hidden])')
  if((!entry.photo||unavailable)&&pastedImage&&new URL(pastedImage).hostname==='static.ah.nl')entry.photo=pastedImage
  writeBook(entries)
  renderBook()
  notice('Recept opgeslagen')
 }catch{status.textContent='Het recept kon niet worden opgeslagen.'}
}
function recipeTools(entry,i){
 const details=importedRecipe(entry)
 const paste=!details&&ahURL(entry.url)?'<details class="pasteRecipe"><summary>Recept plakken</summary><p>Plak de ingrediënten en bereiding inclusief de kopjes en tik op Recept opslaan.</p><textarea aria-label="AH-pagina plakken" data-index="'+i+'" placeholder="Plak hier de receptpagina" onpaste="rememberRecipePaste(event,this)"></textarea><button type="button" class="primary" onclick="savePastedRecipe(this.previousElementSibling)">Recept opslaan</button><small role="status"></small></details>':''
 return details+'<div class="bookActions"><button class="border" onclick="editBookmark('+i+')">Wijzigen</button></div>'+paste
}
function plannedRecipeList(entries){
 const choices=plannedBookmarks(entries)
 if(!choices.length)return ''
 return '<div class="plannedRecipes"><h2>Uit je AH-weekmenu</h2>'+choices.map(({name,key,url})=>
  '<div><a target="_blank" rel="noopener noreferrer" href="'+esc(url).replaceAll('"','&quot;')+'">'+recipePicture({name,url})+'<span>'+esc(name)+' ↗</span></a><button type="button" class="border" data-meal="'+key+'" onclick="savePlannedRecipe(this.dataset.meal)">+ Bewaar in receptenboek</button></div>'
 ).join('')+'</div>'
}
function updateMealBookmark(){
 const entry=ahBookmark(food.value,recipeField.value)
 saveToBook.hidden=!entry
 if(!entry)return
 let saved=false
 try{saved=readBook().some(r=>recipeIdentity(r)===recipeIdentity(entry))}catch{}
 saveToBook.disabled=saved
 saveToBook.textContent=saved?'✓ In receptenboek':'+ Bewaar in receptenboek'
}
function saveMealBookmark(){
 const entry=ahBookmark(food.value,recipeField.value)
 if(!entry)return
 try{addAHBookmark(entry);updateMealBookmark();warning.textContent=''}
 catch{warning.textContent='Recept opslaan is niet gelukt.'}
}
function renderBook(){
 try{
  const entries=readBook()
  board.innerHTML=plannedRecipeList(entries)+'<h2 class="bookHeading">Receptenboek</h2>'+'<div class="recipeLayout"><div class="extraGrid cookGrid">'+(entries.map(({name,url},i)=>{
   const link=new URL(url)
   return '<section><a target="_blank" rel="noopener noreferrer" href="'+esc(link.href).replaceAll('"','&quot;')+'">'+recipePicture(entries[i])+'<strong>'+esc(name)+'</strong><span class="sourceLink">'+(ahURL(url)?'Bekijk op AH':'Bekijk op '+esc(link.hostname))+' ↗</span></a>'+recipeTools(entries[i],i)+'</section>'
  }).join('')||'<section><p>Bewaar hier links naar je favoriete recepten.</p><button class="border" onclick="editBookmark()">Eerste recept toevoegen</button></section>')+'</div></div>'
 }catch{board.textContent='Je recepten konden niet worden geladen.'}
}
let bookmarkIndex=-1
function editBookmark(i=-1){
 let entries
 try{entries=readBook()}catch{notice('Je recepten konden niet worden geladen.');return}
 bookmarkIndex=i
 bookmarkTitle.textContent=i<0?'Recept toevoegen':'Recept wijzigen'
 bookmarkName.value=entries[i]?.name||''
 bookmarkUrl.value=entries[i]?.url||''
 bookmarkPhoto.value=entries[i]?.photo||''
 const details=entries[i]?.details
 document.getElementById('bookmarkPortions').value=recipePortionCount(details?.portions)||''
 document.getElementById('bookmarkTime').value=details?.time||''
 document.getElementById('bookmarkIngredients').value=(details?.ingredients||[]).join('\n')
 document.getElementById('bookmarkSteps').value=(details?.steps||[]).join('\n')
 removeBookmark.hidden=i<0
 bookmarkError.textContent=''
 bookmarkDialog.showModal()
}
function saveBookmark(remove=false){
 const name=bookmarkName.value.trim(),url=validLink(bookmarkUrl.value.trim())
 const photo=photoLink(bookmarkPhoto.value.trim())
 if(!remove&&bookmarkPhoto.value.trim()&&!photo){bookmarkError.textContent='Gebruik een geldige https-link naar een foto.';return}
 const record=photo?{name,url,photo}:{name,url}
 if(!remove&&(!name||!url||new URL(url).username||new URL(url).password)){
  bookmarkError.textContent='Vul een naam en een geldige https://-link in.';return
 }
 try{
  const entries=readBook()
  if(!remove){
   const lines=id=>document.getElementById(id).value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
   const ingredients=lines('bookmarkIngredients'),steps=lines('bookmarkSteps')
   const time=document.getElementById('bookmarkTime').value.trim()
   const portions=recipePortionCount(document.getElementById('bookmarkPortions').value)
   if(ingredients.length||steps.length){
    const previousPortions=entries[bookmarkIndex]?.details?.portions
    const basis=portions?String(portions):recipePortionCount(previousPortions)?'':previousPortions||''
    record.details={ingredients,steps,time,portions:basis,edited:true}
   }
  }
  if(remove){
   if(bookmarkIndex<0||!confirm('Dit recept verwijderen?'))return
   entries.splice(bookmarkIndex,1)
  }else if(entries.some((r,i)=>i!==bookmarkIndex&&recipeIdentity(r)===recipeIdentity({name,url}))){
   bookmarkError.textContent='Deze link is al opgeslagen.';return
  }else if(bookmarkIndex<0)entries.unshift(record)
  else entries[bookmarkIndex]=record
  writeBook(entries)
 }catch{bookmarkError.textContent='Opslaan is niet gelukt.';return}
 bookmarkDialog.close()
 renderBook()
}
function currentTime(){return new Date().toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})}

function showDay(n,w=false){
setExtra('')
offset=n;week=w;isHome=false;saveCurrentView();syncCalendar();agenda.className='on';overview.className=''
let mon=n-(date(n).getDay()+6)%7,short={day:'numeric',month:'short'}
const mealControl=!w&&readMeal(n)?'<div class="dailyMeal">'+meal(n)+'</div>':''
const todayButton='<button class="border" onclick="showDay(0,week)">Vandaag</button>'
head.innerHTML='<div class="row dateNav">'+todayButton+'<button class="border" aria-label="Vorige" onclick="showDay(offset-(week?7:1),week)">‹</button><button class="border" aria-label="Volgende" onclick="showDay(offset+(week?7:1),week)">›</button><time id="agendaTime">'+currentTime()+'</time></div><div class="dateInfo"><div class="refreshTitle"><h1>'+(w?fmt(mon,short)+' – '+fmt(mon+6,short):fmt(n,{weekday:'long',day:'numeric',month:'long'}))+'</h1>'+(w?'':highlights(n,false,true))+refreshIcon+'</div></div><div class="row agendaActions">'+newEventButton(n)+mealControl+(w?'':careButton(n))+'<div class="switch"><button class="'+(!w?'on':'')+'" onclick="showDay(offset)">Dag</button><button class="'+(w?'on':'')+'" onclick="showDay(offset,true)">Week</button></div></div>'
dinner.innerHTML=''
fillCalendar(board,n,w)
if(w)fitWeek()
else markTime()
}
function fillCalendar(target,n,w){
 if(multiCalendarMode()){
  target.className=''
  target.innerHTML=multiAgendaMarkup(n,w)
  return
 }
const mon=n-(date(n).getDay()+6)%7,short={day:'numeric',month:'short'}
const columns=agendaColumns()
target.style.setProperty('--count',columns.length||1)
if(!columns.length){
 target.className=''
 target.innerHTML='<p>Er staan geen profielen in de agenda.</p><button class="border" onclick="editNames()">Profielen instellen</button>'
 return
}
target.className=w?'grid week':'grid timeline'
const headers=columns.map(i=>'<section class="person" style="'+paint(profileColor(i),'plain')+'"><h2><span>'+esc(people[i][0])+'</span></h2></section>').join('')
if(!w){target.innerHTML=timeline(n,headers);return}
const meals=mon>=currentMonday()||(mon===firstMealDay()&&Array.from({length:7},(_,i)=>mon+i).some(d=>readMeal(d)))
if(!meals)target.className+=' noMeals'
let html='<div aria-hidden="true"></div>'+headers+(meals?'<h2 class="meal" aria-label="Avondeten">'+dish+'<span>Avondeten</span></h2>':'')
for(let d=mon;d<mon+7;d++)html+='<div class="weekRow'+(d===0?' isToday':'')+'"><div class="weekDay"><button class="date '+(d===n?'selected':'')+'" onclick="showDay('+d+')">'+'<span>'+fmt(d,{weekday:'short'})+'</span><span>'+fmt(d,{day:'numeric',month:'short'})+'</span></button>'+highlights(d,true,true)+'</div>'+trio(d,true)+(meals?meal(d,true):'')+'</div>'
target.innerHTML=html
}
const onDashboard=x=>!x.calendarId||configuredCalendar(x.calendarId)?.dashboard!==false
const dashboardEvent=x=>onDashboard(x)&&x.place!=='car'&&!taggedRide(x)
function dashboardWorkIcon(x){
 if(x.col==null||!['office','home'].includes(x.place))return ''
 const label=x.place==='office'?'Op kantoor':'Thuiswerken'
 return '<span class="workPlaceMark" role="img" aria-label="'+label+'" title="'+label+'">'+workIcon(x.place)+'</span>'
}
const tomorrowCardKey='thuis.dashboard.tomorrow.v1'
function tomorrowCardEnabled(){
 try{return localStorage.getItem(tomorrowCardKey)!=='off'}catch{return true}
}
function saveTomorrowCard(checkbox){
 try{
  if(checkbox.checked)localStorage.removeItem(tomorrowCardKey)
  else localStorage.setItem(tomorrowCardKey,'off')
 }catch{
  checkbox.checked=tomorrowCardEnabled()
  notice('Opslaan mislukt.')
 }
}
function dashboardDayNotes(day){
 return agendaItems().filter(x=>x.date===day&&dashboardEvent(x)&&!x.holiday&&isBand(x)&&group(x).length)
}
function dashboardAppointmentKind(x){
 if(isWaste(x))return ['wasteToday',binIcon]
 if(isBirthday(x))return ['birthday',balloons]
 if(isAnniversary(x))return ['wedding',rings]
 return ['', '']
}
function dashboardDayMarkup(rows,n,nowMinutes,reminders=[]){
 const items=agendaItems()
 const remindersHTML=reminders.map(x=>'<button class="wasteTomorrow" onclick="editEvent('+items.indexOf(x)+')">'+binIcon+esc(tomorrowWasteTitle(x))+'</button>').join('')
 const allDay=rows.filter(x=>x.allDay).map(x=>{
  const [kind,icon]=dashboardAppointmentKind(x)
  const title=anniversaryTitle(x)
  const label=isCancelledCare(x)?cancelledLabel(x):x.sick?sickLabel(title):esc(title)
  return '<button class="'+kind+'" onclick="editEvent('+items.indexOf(x)+')">'+icon+label+'</button>'
 }).join('')
 const badges=remindersHTML+allDay
 return (badges?'<div class="briefTags">'+badges+'</div>':'')+
  rows.filter(x=>!x.allDay).map(x=>dashboardAppointmentRow(x,n,nowMinutes)).join('')
}
function dashboardAppointmentRow(x,n,nowMinutes){
 const active=nowMinutes!=null&&minutes(x.a)<=nowMinutes&&!isCancelledCare(x)
 const ids=x.col==null?group(x):[x.col]
 const who=ids.length===people.length&&ids.length>1?'Iedereen':ids.map(i=>people[i][0]).join(', ')
 const title=x.col==null?anniversaryTitle(x):x.t.split(' · ')[0]
 const dots=ids.slice(0,4).map(i=>'<i style="background:'+profileColor(i)+'"></i>').join('')
 const action=x.col==null?'editEvent('+agendaItems().indexOf(x)+')':'showDay('+n+')'
 const [kind,icon]=dashboardAppointmentKind(x)
 const when=active?'<b>Nu</b>':x.a
 const detail='<small>'+(active?'tot ':'')+x.b+'</small>'
 const label=isCancelledCare(x)?cancelledLabel(x):x.sick?sickLabel(title):esc(title)+dashboardWorkIcon(x)
 return '<button class="briefRow '+kind+'" onclick="'+action+'"><span class="briefTime">'+when+detail+'</span><strong>'+
  (icon?'<span class="scheduleKind">'+icon+'</span>':'')+label+'</strong><span class="briefWho"><span>'+dots+'</span>'+esc(who)+'</span></button>'
}
function dashboardAppointments(n,nowMinutes){
 const notes=dashboardDayNotes(key(n))
 const timed=list(n).filter(dashboardEvent)
 if(nowMinutes==null)return notes.concat(timed).sort((a,b)=>(a.a||'').localeCompare(b.a||''))
 const ongoing=timed.filter(x=>(x.b==='00:00'||minutes(x.b)>nowMinutes)&&minutes(x.a)<=nowMinutes)
  .sort((a,b)=>(a.b==='00:00'?1440:minutes(a.b))-(b.b==='00:00'?1440:minutes(b.b)))
 const upcoming=timed.filter(x=>minutes(x.a)>nowMinutes)
 const visibleNotes=notes.filter(x=>!x.early||x.allDay||featured(x)||x.b==='00:00'||minutes(x.b)>nowMinutes)
 return visibleNotes.concat(ongoing,upcoming)
}
function tomorrowPanel(){
 if(!tomorrowCardEnabled()||careOn())return ''
 const agendaReady=!config||loaded===key(currentMonday())
 const rows=agendaReady?dashboardDayMarkup(dashboardAppointments(1),1):''
 const supper=readMeal(1)
 const meal=supper?'<button class="briefRow nextMeal" onclick="editMeal(1)"><span class="briefTime">Avondeten</span><strong>'+esc(supper.name)+'</strong></button>':''
 const empty=rows||meal?'':'<p class="briefEmpty">'+(agendaReady?'Geen afspraken gepland.':'Agenda voor morgen nog niet geladen.')+'</p>'
 return '<section class="tomorrowPanel"><div class="briefHead"><h2>Morgen</h2><button onclick="showDay(1)">'+fmt(1,{weekday:'long',day:'numeric',month:'long'})+' →</button></div>'+rows+meal+empty+'</section>'
}
function homeDinner(){
 const mealToday=readMeal(0)
 if(!mealToday)return ''
 return '<aside class="supper">'+dish+'<button type="button" onclick="editMeal(0)"><span class="supperLabel">Vanavond eten we</span><strong>'+esc(mealToday.name)+'</strong></button>'+recipeLinks(mealToday.url,mealToday.name)+'</aside>'
}
function renderHomeSchedule(now){
 if(careOn())return renderCareSchedule(now)
 const m=now.getHours()*60+now.getMinutes()
 const items=agendaItems()
 const rows=dashboardAppointments(0,m)
 const reminders=tomorrowCardEnabled()?[]:items.filter(x=>x.date===key(1)&&isWaste(x)&&dashboardEvent(x)&&!hiddenEvent(x.notes)&&!rows.some(today=>today.id===x.id))
 return '<div class="briefHead"><h2>Vandaag</h2>'+careSwitch()+'</div>'+
  dashboardDayMarkup(rows,0,m,reminders)+
  (rows.length?'':'<p class="briefEmpty">'+(config&&!token?'Verbind met Google om je afspraken te zien.':pending?'Agenda ophalen…':'Geen afspraken meer gepland.')+'</p>')
}
function homeZoneTime(now,zone=selectedZone()){
 if(!zone)return ''
 const time=new Intl.DateTimeFormat('nl-NL',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)
 return zoneCity(zone)+' · '+time
}
function updateToday(now,force=false){
 if(force&&isHome)saveCurrentView()
 const time=document.getElementById('homeTime'),profiles=document.getElementById('homeSchedule')
 if(!time||!profiles)return
 const away=document.getElementById('homeAwayTime')
 if(away){
  const label=homeZoneTime(now)
  if(away.textContent!==label)away.textContent=label
  away.hidden=!label
 }
 const value=now.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})
 if(!force&&time.textContent===value)return
 time.textContent=value
 const html=renderHomeSchedule(now)
 if(profiles.lastSummary!==html){profiles.innerHTML=html;profiles.lastSummary=html}
 const tomorrow=document.getElementById('homeTomorrow')
 if(tomorrow){
  const summary=tomorrowPanel()
  if(tomorrow.lastSummary!==summary){tomorrow.innerHTML=summary;tomorrow.lastSummary=summary}
  tomorrow.hidden=!summary
 }
 radioCareHint()
}
installDriveRoutes()
const spotifyPlayer=(()=>{
 const key='thuis.spotify.embed.v1'
 let share='',active=false,change=()=>{},stopRadio=()=>{},select=()=>{},reset=()=>{}
 try{share=localStorage.getItem(key)||''}catch{}
 try{localStorage.removeItem('thuis.spotify.tokens.v1');localStorage.removeItem('thuis.spotify.v1')}catch{}
 function parse(value){
  value=(value||'').trim()
  let match=value.match(/^spotify:(playlist|album|artist|track|show|episode):([a-zA-Z0-9]+)$/)
  if(!match){
   try{
    const url=new URL(value)
    if(url.hostname!=='open.spotify.com')return null
    match=url.pathname.match(/^\/(?:intl-[a-z]{2}\/)?(playlist|album|artist|track|show|episode)\/([a-zA-Z0-9]+)/i)
   }catch{return null}
  }
  return match?{type:match[1].toLowerCase(),id:match[2],share:'https://open.spotify.com/'+match[1].toLowerCase()+'/'+match[2]}:null
 }
 function current(){return parse(share)}
 function render(){
  const host=document.querySelector('.spotifyEmbed')
  if(!host)return
  const item=current()
  if(!active||!item){host.innerHTML='';return}
  const src='https://open.spotify.com/embed/'+item.type+'/'+item.id+'?utm_source=generator&theme=0'
  host.innerHTML='<div class="spotifyEmbedHead"><span>Spotify · geluid via tablet</span><button type="button" aria-label="Soundbar kiezen in Spotify" title="Soundbar kiezen in Spotify">'+uiIcon('cast')+'</button></div><iframe title="Spotify-speler" src="'+src+'" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>'
  host.querySelector('button').onclick=()=>{window.open(item.share,'_blank','noopener');toggle()}
 }
 function openSettings(message){
  if(namesDialog.hidden)editNames()
  spotifyPanel.open=true
  if(message)spotifyEmbedStatus.textContent=message
  spotifyEmbedLink.focus()
 }
 function activate(){
  if(!current()){openSettings('Plak eerst een geldige Spotify-link.');return}
  select();stopRadio();active=true;render();change()
 }
 function toggle(){active=false;render();change()}
 function prepare(){
  spotifyEmbedLink.value=share
  spotifyEmbedStatus.textContent=current()?'Spotify-speler is ingesteld.':'Nog geen Spotify-link ingesteld.'
 }
 function save(){
  const item=parse(spotifyEmbedLink.value)
  if(!item){spotifyEmbedStatus.textContent='Gebruik een geldige link naar Spotify-content.';return}
  share=item.share
  try{localStorage.setItem(key,share)}catch{spotifyEmbedStatus.textContent='Opslaan in deze browser is mislukt.';return}
  spotifyEmbedLink.value=share;spotifyEmbedStatus.textContent='Spotify-speler opgeslagen.';render();change()
 }
 function clear(){
  share='';active=false
  try{localStorage.removeItem(key)}catch{}
  if(document.getElementById('spotifyEmbedLink'))spotifyEmbedLink.value=''
  if(document.getElementById('spotifyEmbedStatus'))spotifyEmbedStatus.textContent='Spotify-speler verwijderd.'
  render();reset();change()
 }
 function attach(callbacks){change=callbacks.change||change;stopRadio=callbacks.stopRadio||stopRadio;select=callbacks.select||select;reset=callbacks.reset||reset;render()}
 return {attach,activate,toggle,prepare,save,clear,view:()=>({state:active?'live':'idle',title:'Spotify',note:'',playing:active,busy:false,device:null,connected:!!current()})}
})()
function prepareSpotify(){spotifyPlayer.prepare()}
function saveSpotifyEmbed(){spotifyPlayer.save()}
function clearSpotifyEmbed(){spotifyPlayer.clear()}
function radioCareHint(){
 const box=document.getElementById('liveRadio')
 const hint=box?.querySelector('.radioCareHint')
 if(!hint)return
 if(box.dataset.source==='spotify'){hint.hidden=true;hint.textContent='';return}
 const mode=box.dataset.cast
 const help=mode==='connected'?({
  idle:'Verbonden. Tik op een zender om te starten.',
  loading:'De speaker laadt de zender.',
  live:'De radio speelt via Cast. Tik op stop om de muziek te stoppen of op het Cast-icoon om te ontkoppelen.',
  error:'Probeer een andere zender of verbreek de verbinding via het Cast-icoon.'
 })[box.dataset.state]:mode==='ready'?'Tik op het Cast-icoon en kies de Samsung-soundbar. Kies daarna een zender.':mode==='missing'?'Geen Cast-apparaat gevonden. Controleer of de tablet en soundbar op dezelfde wifi zitten.':''
 const message=careOn()?help||({
  idle:'Zet de tv aan. Kies op de tablet bij Bluetooth de Samsung-tv en tik dan op een zender.',
  loading:'De radio laadt. Wacht even tot er Live staat.',
  live:'Geluid uit de tablet? Kies bij Bluetooth de Samsung-tv en bevestig zo nodig op de tv. Tik op pauze om te stoppen.',
  error:'De zender laadt niet. Controleer de wifi en tik opnieuw op de zender of kies een andere.'
 })[box.dataset.state]:''
 hint.hidden=!message
 if(hint.textContent!==message)hint.textContent=message||''
}
const radioWidget=(()=>{
 const stations=[
  {name:'Sky Radio',url:'https://playerservices.streamtheworld.com/api/livestream-redirect/SKYRADIO.mp3',logo:'https://upload.wikimedia.org/wikipedia/commons/1/12/Sky_Radio_logo_2019.svg'},
  {name:'Qmusic',url:'https://stream.qmusic.nl/qmusic/mp3',logo:'https://upload.wikimedia.org/wikipedia/commons/7/70/Qmusic_logo.svg'},
  {name:'538',url:'https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO538.mp3',logo:'https://upload.wikimedia.org/wikipedia/commons/3/3a/Logo_Radio_538_2014.svg'},
  {name:'Radio 10',url:'https://playerservices.streamtheworld.com/api/livestream-redirect/RADIO10.mp3',logo:'https://upload.wikimedia.org/wikipedia/commons/1/19/Radio_10_logo_2019.svg'},
  {name:'JOE',url:'https://stream.joe.nl/joe/mp3',logo:'https://upload.wikimedia.org/wikipedia/commons/1/15/JOE_Logo_2023.png'},
  {name:'Omrop Fryslân',url:'https://d3pvma9xb2775h.cloudfront.net/icecast/omropfryslan/radio.mp3',logo:'https://s.regiogroei.cloud/img/brand-logos/resized/logo_friesland.svg'},
  {name:'NPO 3FM',url:'https://icecast.omroep.nl/3fm-bb-mp3',logo:'https://www.npo3fm.nl/favicon.ico'},
  {name:'SLAM!',url:'https://playerservices.streamtheworld.com/api/livestream-redirect/SLAM_MP3.mp3',logo:'https://www.slam.nl/favicon.ico'},
  {name:'Deep Radio',url:'https://playerservices.streamtheworld.com/api/livestream-redirect/DEEP_RADIO.mp3',logo:'https://www.deep.radio/static/img/deep_radio_logo.png'}
 ]
 const startVolume=.05,maxVolume=.1
 let selected=0,player=null,state='idle',source='radio'
 const url=i=>stations[i].url
 let ctx,remote,control,session=null,init=false,busy=false,version=0,last=''
 try{last=localStorage.getItem('radio.receiver')||''}catch{}
 function sync(){
  if(!session||busy)return
  const i=stations.findIndex((_,n)=>url(n)===remote.mediaInfo?.contentId)
  if(i>=0)selected=i
  state=i<0?'idle':remote.playerState==='PLAYING'?'live':['BUFFERING','LOADING'].includes(remote.playerState)?'loading':'idle'
  draw()
 }
 function capCastVolume(){
  if(!session||busy||state!=='live'||!remote.canControlVolume||!(remote.volumeLevel>maxVolume))return
  remote.volumeLevel=maxVolume
  control.setVolumeLevel()
 }
 async function send(i,starting){
  if(busy)return
  const v=++version,receiver=session
  busy=true;selected=i;state='loading';draw()
  try{
   if(starting&&remote.canControlVolume&&(!Number.isFinite(remote.volumeLevel)||remote.volumeLevel>startVolume)){
    await receiver.setVolume(startVolume)
   }
   if(version!==v)return
   const m=window.chrome.cast.media,info=new m.MediaInfo(url(i),'audio/mpeg')
   info.streamType=m.StreamType.LIVE
   info.metadata=new m.GenericMediaMetadata()
   info.metadata.title=stations[i].name
   const req=new m.LoadRequest(info)
   req.autoplay=true
   await receiver.loadMedia(req)
   if(version===v){busy=false;sync()}
  }catch{if(version===v){busy=false;state='error';draw()}}
 }
 function change(next){
  if(session===next)return
  const playing=!!player
  version++;busy=false;stop();session=next
  if(session){
   last=session.getCastDevice().friendlyName
   try{localStorage.setItem('radio.receiver',last)}catch{}
   if(playing){send(selected,true);return}
   sync()
  }
  draw()
 }
 let castNote='',castIssue=''
 async function chooseSpeaker(){
  if(session){
   if(confirm('Stoppen met casten naar '+last+'?'))ctx.endCurrentSession(true)
   return
  }
  if(!ctx){
   castNote=castIssue||'Google Cast wordt geladen. Probeer het zo opnieuw.'
   draw();return
  }
  castNote=''
  try{await ctx.requestSession()}
  catch(e){
   const code=e?.code||e
   if(code!=='cancel')castNote=ctx.getCastState()==='NO_DEVICES_AVAILABLE'?'Geen speaker gevonden. Controleer of de tablet en soundbar dezelfde wifi gebruiken en Google Cast aanstaat.':'Cast kon niet starten. Open het dashboard in Chrome en probeer opnieuw.'
   draw()
  }
 }
 function setup(){
  if(init)return
  init=true
  function ready(ok){
   if(ctx)return
   if(!ok){castIssue='Cast is hier niet beschikbaar. Open het dashboard in Chrome op de tablet.';if(castNote){castNote=castIssue;draw()}return}
   castNote='';castIssue=''
   try{
    const f=window.cast.framework,c=window.chrome.cast
    ctx=f.CastContext.getInstance()
    ctx.setOptions({receiverApplicationId:c.media.DEFAULT_MEDIA_RECEIVER_APP_ID,autoJoinPolicy:c.AutoJoinPolicy.ORIGIN_SCOPED})
    remote=new f.RemotePlayer()
    control=new f.RemotePlayerController(remote)
    control.addEventListener(f.RemotePlayerEventType.ANY_CHANGE,sync)
    control.addEventListener(f.RemotePlayerEventType.VOLUME_LEVEL_CHANGED,capCastVolume)
    ctx.addEventListener(f.CastContextEventType.CAST_STATE_CHANGED,draw)
    ctx.addEventListener(f.CastContextEventType.SESSION_STATE_CHANGED,e=>{
     if(['SESSION_STARTED','SESSION_RESUMED'].includes(e.sessionState))change(ctx.getCurrentSession())
     if(e.sessionState==='SESSION_ENDED')change(null)
    })
    change(ctx.getCurrentSession());draw()
   }catch{ctx=null;ready(false);draw()}
  }
  if(window.cast?.framework){ready(true);return}
  window.__onGCastApiAvailable=ready
  const script=document.createElement('script')
  script.src='https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1'
  script.onerror=()=>ready(false)
  setTimeout(()=>{if(!ctx)ready(false)},10000)
  script.async=true;document.head.appendChild(script)
 }
 function output(box){
  box.dataset.source=source
  if(source==='spotify'){
   const spotify=spotifyPlayer.view(),line=box.querySelector('.radioOutput')
   line.textContent=spotify.note||spotify.device?.name||''
   line.hidden=!line.textContent
   return
  }
  const mode=session?'connected':!ctx?'local':ctx.getCastState()==='NO_DEVICES_AVAILABLE'?'missing':'ready'
  box.dataset.cast=mode
  const button=box.querySelector('.radioCast')
  button.onclick=chooseSpeaker
  button.setAttribute('aria-label',session?'Cast stoppen':'Cast naar speaker')
  if(session)castNote=''
  const line=box.querySelector('.radioOutput')
  line.textContent=session?'● '+last:castNote?castNote:mode==='ready'&&last?'Laatst gebruikt · '+last:''
  line.hidden=!line.textContent

 }
 function draw(){
  const box=document.getElementById('liveRadio')
  if(!box)return
  output(box)
  const spotify=spotifyPlayer.view(),shown=source==='spotify'?spotify.state:state
  box.dataset.state=shown
  radioCareHint()
  const active=source==='spotify'?spotify.playing:session?state==='live'||state==='loading':!!player
  const play=box.querySelector('button')
  play.disabled=source==='spotify'?spotify.busy:busy
  play.setAttribute('aria-label',active?(source==='spotify'||!session?'Pauzeren':'Stoppen'):'Afspelen')
  const controlIcon=active&&source==='radio'&&session?'square':active?'pause':'play'
  if(play.dataset.icon!==controlIcon){play.dataset.icon=controlIcon;play.innerHTML=uiIcon(controlIcon)}
  box.querySelector('strong').textContent=source==='spotify'?spotify.title:stations[selected].name
  box.querySelector('small').textContent=source==='spotify'?({idle:'Spotify',loading:'Verbinden…',live:'Spotify',error:'Spotify · controleer melding'})[shown]:({idle:'Radio',loading:'Verbinden…',live:'Live',error:'Geen stream · probeer opnieuw'})[shown]
  box.querySelectorAll('[data-station]').forEach((b,i)=>b.setAttribute('aria-pressed',String(source==='radio'&&i===selected)))
  box.querySelector('.spotifyChoice').setAttribute('aria-pressed',String(source==='spotify'))
 }
 function stop(next='idle'){
  const old=player
  player=null
  if(old){old.pause();old.removeAttribute('src');old.load()}
  state=next;draw()
 }
 function start(i){
  source='radio'
  if(spotifyPlayer.view().playing)spotifyPlayer.toggle()
  if(session){send(i,state!=='live'&&state!=='loading');return}
  const volume=player?.volume??startVolume
  stop()
  selected=i
  const audio=player=new Audio()
  const fail=()=>{if(player===audio)stop('error')}
  audio.onerror=audio.onended=fail
  audio.onpause=()=>{if(player===audio)stop()}
  audio.onplaying=()=>{if(player===audio){state='live';draw()}}
  audio.onwaiting=()=>{if(player===audio){state='loading';draw()}}
  audio.volume=volume
  audio.src=url(i)
  state='loading';draw()
  audio.play().catch(fail)
 }
 return function mount(){
  const box=document.getElementById('liveRadio')
  box.innerHTML='<div class="radioBar"><button type="button"></button><div aria-live="polite"><small></small><strong></strong></div><button type="button" class="radioCast" aria-label="Cast naar speaker">'+uiIcon('cast')+'</button></div><div class="radioOutput" role="status" hidden></div><div class="stationList">'+stations.map((station,i)=>'<button type="button" data-station="'+i+'" aria-label="'+station.name+'"><img referrerpolicy="no-referrer" src="'+station.logo+'" alt="'+station.name+'" onerror="this.replaceWith(this.alt)"></button>').join('')+'<button type="button" class="spotifyChoice" aria-label="Spotify"><span><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11"/><path d="M6 9q6-2 12 1M7 13q5-2 10 1M8 16q4-1 8 1" fill="none" stroke="#121212" stroke-width="1.7" stroke-linecap="round"/></svg>Spotify</span></button></div><p class="radioCareHint" hidden></p>'
  box.querySelector('.radioBar').insertAdjacentHTML('afterend','<div class="spotifyEmbed"></div>')
  box.querySelector('button').onclick=()=>{
   if(source==='spotify'){spotifyPlayer.toggle();return}
   if(session&&(state==='live'||state==='loading')){control.stop();return}
   if(player)stop();else start(selected)
  }
  box.querySelectorAll('[data-station]').forEach((b,i)=>b.onclick=()=>{if(selected!==i||(!player&&state!=='live'))start(i)})
  box.querySelector('.spotifyChoice').onclick=()=>spotifyPlayer.activate()
  spotifyPlayer.attach({change:draw,select:()=>{source='spotify';draw()},reset:()=>{source='radio';draw()},stopRadio:()=>{
   stop()
   if(session)ctx?.endCurrentSession(true)
  }})
  draw();setup()
 }
})()
function home(){
 setExtra('')
 isHome=true;saveCurrentView();syncCalendar();overview.className='on';agenda.className=''
 dinner.innerHTML=''
 head.innerHTML=''
 board.className=''
 const holidays=highlights(0,false,true,true)
 const place=weatherPlace()
 const forecast=place?'<div class="todayForecast"><div class="weatherGroup">'+
  '<button type="button" id="dayWeather" aria-expanded="false" onclick="togglePlaces(this)">'+locationPicker(place)+'</button>'+
  '<div class="weatherTodayRow"><span class="dailyRange">Weer ophalen…</span>'+
  '<details class="weekWeather" ontoggle="toggleWeekWeather(this)"'+(weekWeatherOpen?' open':'')+'><summary aria-label="Weer komende 7 dagen">7 dagen</summary><div id="weekWeatherDays" aria-live="polite">Weer ophalen…</div></details><div id="hourlyRain" aria-live="polite"'+(hourlyRainOpen?'':' hidden')+'>Neerslag ophalen…</div>'+
  '</div></div></div>':'<button class="border" onclick="editNames();weatherPanel.open=true;weatherQuery.focus()">Kies een weerlocatie</button>'
 board.innerHTML='<section class="home todayHome"><div class="todayTop"><div class="homeClockGroup"><div class="homeClock"><div id="homeAwayTime" hidden></div><time id="homeTime"></time><div class="homeDate">'+fmt(0,{weekday:'long',day:'numeric',month:'long'})+'</div></div>'+holidays+'</div><div id="homeExport" class="homeExport" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10h12l3 9H1l3-9Zm6 0v9m-7.5-4.5h15M10 19v3m-4 0h8M20 11V2m-3 3 3-3 3 3"/></svg><span></span></div>'+forecast+'</div><div class="homeBrief"><div class="homeMain"><div id="homeSchedule"></div><div id="homeTomorrow" hidden></div></div><div class="homeSide"><div id="weatherAlerts" aria-live="polite"></div>'+homeDinner()+'<div id="liveRadio" role="region" aria-label="Radio"></div>'+(driveWeekday(date(0))?'<div id="driveSlot"></div>':'')+'</div></div></section>'
 board.querySelector('.homeClockGroup').lastHolidays=holidays
 placeSizer?.disconnect()
 const placeBox=board.querySelector('.forecastPlace')
 if(placeBox){fitPlace();placeSizer?.observe(placeBox)}
 radioWidget();mountDrives();updateToday(new Date());renderWeather();refreshEnergyCard();window.dashboardAlerts?.()
}
const months='januari februari maart april mei juni juli augustus september oktober november december'.split(' ')
const weekdays='zondag maandag dinsdag woensdag donderdag vrijdag zaterdag'.split(' ')
function parseAH(raw){
 let n=null,rows=[],errors=[]
 for(let line of raw.split(/\r?\n/)){
  line=line.replace(/\*/g,'').trim()
  if(!line||/^m(ijn maaltijdplanner|aaltijdplanning die ik met jou wil delen)$/i.test(line))continue
  let m=line.toLowerCase().match(/^(?:(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\s+)?(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?:?$/)
  if(m){
   const month=months.indexOf(m[3]),day=Number(m[2]),year=base.getFullYear()
   const candidate=(m[4]?[Number(m[4])]:[year-1,year,year+1]).map(y=>new Date(y,month,day,12)).filter(d=>d.getMonth()===month&&d.getDate()===day).sort((a,b)=>Math.abs(a-base)-Math.abs(b-base))[0]
   n=null
   if(!candidate||(m[1]&&weekdays[candidate.getDay()]!==m[1]))errors.push('Controleer datum en weekdag: '+line)
   else n=Math.round((candidate-base)/86400000)
   continue
  }
  if(n===null||!/^[·•–-]/.test(line)){errors.push('Niet herkend: '+line);continue}
  const link=line.match(/\((https?:\/\/[^\s)]+)\)\s*$/i)
  const name=line.slice(1,link?link.index:undefined).trim()
  const url=link?validLink(link[1]):''
  if(!name||/https?:\/\//i.test(name)||(link&&(!url||!['ah.nl','www.ah.nl'].includes(new URL(url).hostname)))){errors.push('Controleer gerecht en AH-link: '+line);continue}
  rows.push({n,name,url})
 }
 return {rows,errors}
}
function previewAH(){
 const {rows,errors}=parseAH(pasteAH.value)
 const seen=new Set()
 resultAH.innerHTML=rows.map(({n,name,url},i)=>{
  const old=readMeal(n),checked=!old&&!seen.has(n)
  seen.add(n)
  return '<label class="choice"><input type="checkbox" value="'+i+'" '+(checked?'checked':'')+'><span><small>'+fmt(n,{weekday:'long',day:'numeric',month:'long',year:'numeric'})+'</small><br><b>'+esc(name)+'</b>'+(directRecipe(recipeDestination(url,name))?'<br><small>Directe receptlink</small>':'')+(old?'<br>Vervangt bij aanvinken: '+esc(old.name):'')+'</span></label>'
 }).join('')
 problemAH.textContent=errors.join('\n')||(!rows.length&&pasteAH.value?'Geen gerechten gevonden.':'')
 submitAH.disabled=!rows.length
}
function importAH(){
 pasteAH.value='';previewAH();ahDialog.showModal()
 indexedRecipe('');if(!recipeIndex.size)loadRecipeIndex()
}
function applyAH(){
 const {rows}=parseAH(pasteAH.value)
 const chosen=Array.from(resultAH.querySelectorAll('input:checked'),el=>rows[Number(el.value)])
 if(chosen.some(x=>x.n<firstMealDay())){problemAH.textContent='Vink gerechten van vóór vorige week uit.';return}
 if(!chosen.length){problemAH.textContent='Vink eerst een gerecht aan.';return}
 if(new Set(chosen.map(x=>x.n)).size!==chosen.length){problemAH.textContent='Kies één avondmaaltijd per dag.';return}
 try{
  for(const {n,name,url} of chosen){
   const dest=recipeDestination(url,name)
   localStorage.setItem(storageKey(n),JSON.stringify(dest&&dest!==url?{name,url:dest,plannerId:shortRecipe(url)}:{name,url}))
  }
 }catch{previewAH();problemAH.textContent='Opslaan is niet volledig gelukt. Controleer de lokale opslag in je browser.';return}
scheduleCloud(); ahDialog.close();showDay(chosen[0].n,chosen.length>1)
}
function tick(){
 checkDrives()
 refreshEmergencyOpeningStatus()
 if(isHome){updateToday(new Date());window.dashboardAlerts?.()}
 markTime();const time=document.getElementById('agendaTime');if(time)time.textContent=currentTime()}
const appVersion=document.querySelector('meta[name="thuis-version"]')?.content||''
document.getElementById('thuisVersionLabel').textContent=appVersion?'Versie '+appVersion:''
const updateNoticeKey='thuis.updateNotice.v1'
function versionOrder(a,b){
 const left=String(a).split('.').map(Number),right=String(b).split('.').map(Number)
 if(left.some(Number.isNaN)||right.some(Number.isNaN))return a===b?0:1
 for(let i=0;i<Math.max(left.length,right.length);i++){
  const difference=(left[i]||0)-(right[i]||0)
  if(difference)return Math.sign(difference)
 }
 return 0
}
let checking=false, noticeTimer
function notice(text){
 message.textContent=text
 clearTimeout(noticeTimer)
 noticeTimer=setTimeout(()=>message.textContent='',4000)
}
function busy(allowSettings=false){return firstSetupDialog.open||driveEditor.open||bookmarkDialog.open||newEventDialog.open||contactDialog.open||careEdit.open||workDialog.open||detail.open||(!allowSettings&&!namesDialog.hidden)||menuDialog.open||ahDialog.open}
function canReloadSettings(){
 if(namesDialog.hidden)return true
 const edited=dirty()||JSON.stringify(selectedHolidayIds().sort())!==JSON.stringify(holidayIds().sort())||holidayColor.value!==readHolidayColor()||calendarField.value!==(config?.calendar||'')||
  useDrive.checked!==!!config?.cloud||useLabels.checked!==!!config?.categories||useAgendaWrite.checked!==!!config?.write
 return !edited||confirm('Verversen wist je niet-opgeslagen wijzigingen. Toch doorgaan?')
}
function redraw(){extraTab?openExtra(extraTab):isHome?home():showDay(offset,week)}
async function checkUpdate(manual=false){
 const fromSettings=manual&&!namesDialog.hidden
 if(manual)resumeSync()
 if(busy(fromSettings)||document.hidden||checking)return
 if(location.protocol==='file:'){if(manual&&canReloadSettings())location.reload();return}
 checking=true;document.body?.classList.add('refreshing')
 if(manual){notice('Controleren op updates…');syncCloud()}
 try{
  const response=await fetch(new URL('./version.txt',location.href),{cache:'no-cache',signal:AbortSignal.timeout(15000)})
  if(!response.ok)throw Error()
  const remoteVersion=(await response.text()).trim()
  if(!/^\d{4}\.\d{2}\.\d{2}\.\d+$/.test(remoteVersion))throw Error()
  if(busy(fromSettings)||document.hidden)return
  if(versionOrder(remoteVersion,appVersion)>0){
   if(!manual){
    let announced=''
    try{announced=localStorage.getItem(updateNoticeKey)||''}catch{}
    if(announced!==remoteVersion){
     notice('Nieuwe versie beschikbaar. Tik op Verversen om de update te laden.')
     try{localStorage.setItem(updateNoticeKey,remoteVersion)}catch{}
    }
    return
   }
   if(manual&&cloudRunning){
    notice('Update gevonden. Wachten op synchronisatie…')
    while(cloudRunning)await cloudDone
    if(busy(fromSettings)||document.hidden){notice('Update klaar. Tik opnieuw op Verversen.');return}
   }
   if(!canReloadSettings()){notice('Verversen geannuleerd. Je wijzigingen zijn behouden.');return}
   const target=new URL(location.href)
   const update=crypto.randomUUID()
   target.searchParams.set('update',update)
   if(!stageUpdateAccess(update)&&!confirm('Je browser kan de verbinding niet meenemen. Na deze update moet je opnieuw verbinden. Toch doorgaan?'))return
   saveCurrentView()
   try{location.replace(target.href)}catch(err){discardUpdateAccess();throw err}
   return
  }
  if(manual){
   try{localStorage.removeItem(updateNoticeKey)}catch{}
   if(!config&&namesDialog.hidden)redraw()
   notice('Dashboard is bijgewerkt')
  }
 }catch{if(manual)notice('Controle mislukt. Controleer je internetverbinding.')}
 finally{checking=false;document.body?.classList.remove('refreshing')}
}
function checkDay(){
 if(!busy()&&base.toDateString()!==new Date().toDateString()){
  base.setTime(Date.now());base.setHours(12,0,0,0);pruneMeals();scheduleCloud();redraw()
 }
}
const driveScope='https://www.googleapis.com/auth/drive.appdata'
const syncBase='thuis.cloud.base'
const addressSyncStateKey='thuis.addressbook.sync.v1'
const addressSyncBackupKey='thuis.addressbook.sync-backup.v1'
pruneMeals()
let cloudDone=Promise.resolve()
let driveOn=false,cloudRunning=false,cloudTimer,cloudAgain=false
function cloudMessage(t){
 if(oneDriveSession()){if(t)oneDriveStatus.textContent=t}
 else cloudStatus.textContent=t
 cloudHint.textContent=t
 cloudHint.hidden=!t
 updateSyncStrip()
}
function automaticCloudSyncKey(){
 return 'dashboard.autosync.'+(outlookConnection?'onedrive':'google')
}
function automaticCloudSyncEnabled(){
 try{return localStorage.getItem(automaticCloudSyncKey())!=='off'}catch{return true}
}
function prepareStorageOptions(){
 oneDrivePanel.hidden=!config&&!outlookConnection
 oneDriveControls.hidden=!outlookConnection
 storageHeading.textContent=(outlookConnection?'OneDrive':'Google Drive')+' en herstelkopieën'
 autoCloudSync.checked=automaticCloudSyncEnabled()
}
function saveAutomaticCloudSync(checkbox){
 try{
  if(checkbox.checked)localStorage.removeItem(automaticCloudSyncKey())
  else localStorage.setItem(automaticCloudSyncKey(),'off')
 }catch{checkbox.checked=automaticCloudSyncEnabled();notice('Opslaan mislukt.');return}
 if(checkbox.checked){
  oneDriveSyncPaused=false
  addressSyncPaused=false
  scheduleCloud();scheduleAddressSync()
 }else{
  clearTimeout(cloudTimer);clearTimeout(addressSyncTimer)
 }
}
function scheduleCloud(){
 if(!automaticCloudSyncEnabled()||(!driveOn&&!oneDriveSession()))return
 clearTimeout(cloudTimer)
 cloudTimer=setTimeout(syncCloud,500)
}
function sharedKey(k){
 return k===generalTasksKey||k.startsWith('thuis.cancelCare.v1.')||k===driveStorage||k===bookKey||k===addressKey||k===holidayKey||k===zoneKey||k===weatherKey||k===namesKey||k===partnerKey||k===careDefaultsKey||/^thuis\.(menu|oppas)\.v1\.\d{4}-\d\d-\d\d$/.test(k)||/^thuis\.(category\.|titles\.v1\.|sickEvents\.v1\.).+/.test(k)
}
function localData(includeGoogle=true){
 const data={calendar:includeGoogle?config?.calendar||'':'',categories:includeGoogle&&!!config?.categories}
 for(let i=0;i<localStorage.length;i++){
  const k=localStorage.key(i)
  if(k!==addressKey&&sharedKey(k))data[k]=k===driveStorage?sharedDrives(localStorage.getItem(k)):localStorage.getItem(k)
 }
 if(!data[namesKey])data[namesKey]=JSON.stringify({names:people.map(p=>p[0]),colors:profileColors,activityColors,sharedRide,sharedPattern,profilePatterns,extras,work,daycare,childProfiles,...profileOptions()})
 return retainedData(data)
}
function checkData(d){
 if(typeof d?.calendar!=='string'||(d.calendar&&!/^[^\s/:@]+@[^\s/:@]+$/.test(d.calendar))||typeof d.categories!=='boolean')throw Error()
 for(const [k,v] of Object.entries(d)){
  if(k==='calendar'||k==='categories')continue
  if(!sharedKey(k)||typeof v!=='string')throw Error()
  if(k===driveStorage){sharedDrives(v);continue}
  if(k===partnerKey)continue
  const p=JSON.parse(v)
  if(!p||typeof p!=='object')throw Error()
  if(k===generalTasksKey&&!validGeneralTasks(p))throw Error()
  if(k.startsWith('thuis.cancelCare.v1.')&&Object.values(p).some(ids=>!Array.isArray(ids)||ids.some(id=>typeof id!=='string')))throw Error()
  if(k.startsWith('thuis.sickEvents.v1.')&&Object.entries(p).some(([id,value])=>!id.startsWith('id:')||value!==true))throw Error()
  if(k.startsWith('thuis.oppas.')){
   const time=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
   for(const a of ['work','stand','food','partner'])if(!Array.isArray(p[a])||p[a].length!==(a==='partner'?1:2)||!p[a].every(time))throw Error()
   if(!p.show||!Array.isArray(p.meetings)||p.meetings.some(m=>!time(m.a)||!time(m.b)||typeof m.title!=='string')||validateCare(p))throw Error()
  }
 }
 const p=JSON.parse(d[namesKey])
 if(nameError(p.names))throw Error()
 return p
}
function installData(d,includeGoogle=true){
 const p=checkData(d)
 const previous=localData(includeGoogle)
 function write(data,other){
  for(const k of Object.keys(other))if(k!==addressKey&&sharedKey(k)&&!(k in data))localStorage.removeItem(k)
  for(const [k,v] of Object.entries(data))if(k!==addressKey&&sharedKey(k))localStorage.setItem(k,v)
  if(includeGoogle&&config)localStorage.setItem(configKey,JSON.stringify({...config,calendar:data.calendar,categories:data.categories}))
 }
 try{write(d,previous)}catch(err){write(previous,d);throw err}
 if(previous[driveStorage]!==d[driveStorage])applyDriveConfig(d[driveStorage]?JSON.parse(sharedDrives(d[driveStorage])):null)
 if(includeGoogle&&config){config.calendar=d.calendar;config.categories=d.categories}
 useNames(p.names)
 sharedRide=rideSetting(p.sharedRide)
 sharedPattern=safePattern(p.sharedPattern)
 profilePatterns=p.names.map((_,i)=>cleanPatterns(p.profilePatterns?.[i]))
 activityColors=p.names.map((_,i)=>activityPaletteValues(p.activityColors?.[i]))
 profileColors=p.names.map((_,i)=>hexColor(p.colors?.[i])?p.colors[i]:null)
 childProfiles=p.names.map((_,i)=>p.childProfiles?.[i]===true)
 loadProfileOptions(p)
 updateChildNavigation()
 extras=p.names.map((_,i)=>Array.isArray(p.extras?.[i])?p.extras[i].filter(t=>typeof t==='string'&&validExtra(t)):[])
 work=p.names.map((_,i)=>readWork(p.work?.[i]))
 labels.clear();labelAccess=!!config?.categories&&canReadLabels
 if(labelAccess)loadLabels()
 else if(config?.categories)labelStatus='Vink Google-categorieën aan en verbind opnieuw voor leestoegang.'
 requestNo++;loaded='';pending='';items=config?[]:demoItems;redraw()
}
function reconcile(base,local,remote){
 const result={}
 for(const k of new Set([...Object.keys(local),...Object.keys(remote),...Object.keys(base||{})])){
  let value=remote[k]
  if(local[k]!==remote[k]){
   if(!base||local[k]!==base[k]&&remote[k]!==base[k])return null
   if(remote[k]===base[k])value=local[k]
  }
  if(value!==undefined)result[k]=value
 }
 return result
}
const sameData=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k])
let restoringBackup=false
const fullBackupPrefix='home-dashboard-backup-'
const fullBackupExcluded=new Set([addressKey,syncBase,syncBase+'.onedrive',addressSyncStateKey,addressSyncStateKey+'.onedrive',addressSyncBackupKey,recipeCache,'thuis.spotify.tokens.v1','thuis.spotify.auth.v1','thuis.addressbook.recovery-backup.v1'])
const fullBackupKey=key=>(key.startsWith('thuis.')||key==='radio.receiver')&&!fullBackupExcluded.has(key)
async function fullBackupRequest(path,method='GET',body,type='application/json'){
 if(!driveOn||!token||Date.now()>=until)throw Error('login')
 const headers={Authorization:'Bearer '+token}
 if(body!=null)headers['Content-Type']=type
 const response=await fetch('https://www.googleapis.com/'+path,{method,headers,body,credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000)})
 if(!response.ok)throw Error(String(response.status))
 return response.json()
}
function googleDriveFiles(){
 const session=loginNo
 const active=()=>session===loginNo&&driveOn&&!!config&&!outlookConnection
 async function request(path,method,body,type){
  if(!active())throw Error('session')
  const result=await fullBackupRequest(path,method,body,type)
  if(!active())throw Error('session')
  return result
 }
 async function files(query){
  const search=new URLSearchParams(query)
  return (await request('drive/v3/files?'+search)).files||[]
 }
 return {
  name:'Google Drive',active,
  async find(name){
   const matches=await files({spaces:'appDataFolder',q:"trashed = false and name = '"+name+"'",fields:'files(id,version)'})
   if(matches.length>1)throw Error('multiple')
   return matches[0]
  },
  list(prefix){
   return files({spaces:'appDataFolder',q:"trashed = false and name contains '"+prefix+"'",orderBy:'modifiedTime desc',pageSize:'100',fields:'files(id,name,modifiedTime,size)'})
  },
  read(id){return request('drive/v3/files/'+encodeURIComponent(id)+'?alt=media')},
  write(name,data,file){
   const fields='id,version,name,modifiedTime'
   if(file)return request('upload/drive/v3/files/'+encodeURIComponent(file.id)+'?uploadType=media&fields='+fields,'PATCH',JSON.stringify(data))
   const boundary='dash_'+crypto.randomUUID()
   const body='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify({name,parents:['appDataFolder']})+'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify(data)+'\r\n--'+boundary+'--'
   return request('upload/drive/v3/files?uploadType=multipart&fields='+fields,'POST',body,'multipart/related; boundary='+boundary)
  }
 }
}
async function activeCloudStorage(automatic=false){
 if(automatic&&!automaticCloudSyncEnabled())return null
 let storage
 if(outlookConnection){
  const access=await oneDriveToken()
  if(access)storage=oneDriveFiles(access)
 }else if(config&&driveOn&&token&&Date.now()<until)storage=googleDriveFiles()
 if(!automatic||!storage)return storage||null
 const active=()=>automaticCloudSyncEnabled()&&storage.active()
 function guard(operation){
  return async (...args)=>{
   if(!active())throw Error('session')
   const result=await operation(...args)
   if(!active())throw Error('session')
   return result
  }
 }
 return {...storage,active,find:guard(storage.find),read:guard(storage.read),write:guard(storage.write)}
}
const backupStorageKey=(key,storage)=>fullBackupKey(key)&&(storage?.name!=='OneDrive'||key!==configKey)
async function fullBackupSnapshot(label='Handmatig',storageProvider){
 const contacts=await readAddressBook()
 if(contacts===null)throw Error('address')
 const storage={}
 for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i)
  if(backupStorageKey(key,storageProvider))storage[key]=localStorage.getItem(key)
 }
 return {format:'home-dashboard-backup',version:1,createdAt:new Date().toISOString(),label,storage,addressBook:contacts}
}
function validFullBackup(data){
 if(data?.format!=='home-dashboard-backup'||data.version!==1||typeof data.createdAt!=='string'||!data.storage||typeof data.storage!=='object'||Array.isArray(data.storage)||!validContacts(data.addressBook))return false
 const entries=Object.entries(data.storage)
 return entries.length<=2000&&entries.every(([key,value])=>fullBackupKey(key)&&typeof value==='string'&&value.length<=2_000_000)
}
async function uploadFullBackup(snapshot,storage){
 if(!validFullBackup(snapshot))throw Error('backup')
 const name=fullBackupPrefix+snapshot.createdAt.replaceAll(':','-')+'-'+crypto.randomUUID()+'.json'
 return storage.write(name,snapshot)
}
async function createFullBackup(label='Handmatig',quiet=false){
 const status=document.getElementById('fullBackupStatus')
 const storage=await activeCloudStorage()
 if(!storage){if(!quiet)status.textContent='Verbind eerst met OneDrive of Google Drive.';throw Error('login')}
 if(!quiet)status.textContent='Herstelkopie maken…'
 try{
  const snapshot=await fullBackupSnapshot(label,storage)
  await uploadFullBackup(snapshot,storage)
  if(!quiet)status.textContent='Volledige herstelkopie gemaakt om '+hhmm(new Date())+'.'
  return snapshot
 }catch(error){
  if(!quiet)status.textContent=error.message==='address'?'Zet eerst het oude adresboek om.':'Herstelkopie maken is niet gelukt. Verbind opnieuw en probeer het nogmaals.'
  throw error
 }
}
async function showFullBackups(){
 const status=document.getElementById('fullBackupStatus')
 const storage=await activeCloudStorage()
 if(!storage){status.textContent='Verbind eerst met OneDrive of Google Drive.';return}
 status.textContent='Herstelkopieën laden…'
 try{
  const files=await storage.list(fullBackupPrefix)
  fullBackupList.replaceChildren()
  for(const file of files){
   const button=document.createElement('button'),date=document.createElement('strong'),size=document.createElement('small')
   button.type='button';button.className='border'
   date.textContent=new Date(file.modifiedTime).toLocaleString('nl-NL',{dateStyle:'medium',timeStyle:'short'})
   size.textContent=Math.max(1,Math.round(Number(file.size||0)/1024))+' kB'
   button.append(date,size);button.onclick=()=>restoreFullBackup(file.id,date.textContent,storage.name)
   fullBackupList.append(button)
  }
  if(!files.length)fullBackupList.innerHTML='<p>Er zijn nog geen volledige herstelkopieën.</p>'
  fullBackupDialogStatus.textContent='';fullBackupDialog.showModal();status.textContent=''
 }catch{status.textContent='Herstelkopieën laden is niet gelukt. Verbind opnieuw en probeer het nogmaals.'}
}
async function applyFullBackup(snapshot,storage){
 if(!validFullBackup(snapshot))throw Error('backup')
 const remove=[]
 for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(backupStorageKey(key,storage))remove.push(key)}
 remove.forEach(key=>localStorage.removeItem(key))
 for(const [key,value] of Object.entries(snapshot.storage))if(backupStorageKey(key,storage))localStorage.setItem(key,value)
 await writeAddressBook(snapshot.addressBook.map(normalizeContact))
 localStorage.removeItem(syncBase)
 localStorage.removeItem(addressSyncStateKey)
 localStorage.removeItem(syncBase+'.onedrive')
 localStorage.removeItem(addressSyncStateKey+'.onedrive')
}
async function restoreFullBackup(id,label,provider){
 const storage=await activeCloudStorage()
 if(!storage||storage.name!==provider){fullBackupDialogStatus.textContent='Open de herstelkopieën opnieuw.';return}
 if(cloudRunning||addressSyncRunning||restoringBackup){fullBackupDialogStatus.textContent='Wacht tot de synchronisatie klaar is.';return}
 if(!confirm('Alle huidige dashboardgegevens vervangen door de herstelkopie van '+label+'? Eerst wordt automatisch een nieuwe veiligheidskopie gemaakt.'))return
 restoringBackup=true
 fullBackupDialogStatus.textContent='Veiligheidskopie maken…'
 let current
 try{
  current=await fullBackupSnapshot('Automatisch voor herstel',storage)
  await uploadFullBackup(current,storage)
  fullBackupDialogStatus.textContent='Herstelkopie terugzetten…'
  const snapshot=await storage.read(id)
  if(!validFullBackup(snapshot))throw Error('backup')
  driveOn=false;clearTimeout(cloudTimer)
  try{await applyFullBackup(snapshot,storage)}catch(error){await applyFullBackup(current,storage);throw error}
  fullBackupDialog.close()
  alert('Alle dashboardgegevens zijn teruggezet. Het dashboard wordt opnieuw geladen.')
  location.reload()
 }catch{fullBackupDialogStatus.textContent='Terugzetten is niet gelukt. De huidige gegevens zijn behouden.'}
 finally{restoringBackup=false}
}
async function recoverAddressBook(){
 const status=document.getElementById('addressRecoveryStatus')
 if(!driveOn||!token||Date.now()>=until){status.textContent='Verbind eerst opnieuw met Google en probeer het daarna nogmaals.';return}
 if(!confirm('Recente Drive-versies controleren? Om oude inhoud te kunnen lezen kunnen maximaal acht kleine versies permanent worden bewaard in je Google Drive-opslag.'))return
 status.textContent='Herstelkopieën zoeken…'
 const request=async(path,method='GET',body)=>{
  const headers={Authorization:'Bearer '+token}
  if(body)headers['Content-Type']='application/json'
  const response=await fetch('https://www.googleapis.com/'+path,{method,headers,body:body&&JSON.stringify(body),credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000)})
  if(!response.ok)throw Error(String(response.status))
  return response.json()
 }
 const candidate=(data,modifiedTime)=>{
  try{
   const contacts=JSON.parse(data?.[addressKey]||'null')
   return validContacts(contacts)&&contacts.length?{contacts:contacts.map(normalizeContact),modifiedTime}:null
  }catch{return null}
 }
 try{
  const query=new URLSearchParams({spaces:'appDataFolder',q:"trashed = false and name = 'home-dashboard-v1.json'",fields:'files(id,modifiedTime)'})
  const files=(await request('drive/v3/files?'+query)).files||[]
  if(files.length!==1){status.textContent='Het synchronisatiebestand kon niet eenduidig worden gevonden.';return}
  const file=files[0],found=[]
  const current=candidate(await request('drive/v3/files/'+encodeURIComponent(file.id)+'?alt=media'),file.modifiedTime)
  if(current)found.push(current)
  const fields=encodeURIComponent('revisions(id,modifiedTime,keepForever),nextPageToken')
  const listed=(await request('drive/v3/files/'+encodeURIComponent(file.id)+'/revisions?pageSize=1000&fields='+fields)).revisions||[]
  const sorted=listed.slice().sort((a,b)=>String(b.modifiedTime).localeCompare(String(a.modifiedTime)))
  const recent=sorted.filter(revision=>Date.now()-Date.parse(revision.modifiedTime)<48*60*60*1000).slice(0,8)
  const revisions=recent.length?recent:sorted.slice(0,8)
  for(const revision of revisions){
   let data
   try{data=await request('drive/v3/files/'+encodeURIComponent(file.id)+'/revisions/'+encodeURIComponent(revision.id)+'?alt=media')}
   catch{
    try{
     await request('drive/v3/files/'+encodeURIComponent(file.id)+'/revisions/'+encodeURIComponent(revision.id)+'?fields=id%2CkeepForever','PATCH',{keepForever:true})
     data=await request('drive/v3/files/'+encodeURIComponent(file.id)+'/revisions/'+encodeURIComponent(revision.id)+'?alt=media')
    }catch{continue}
   }
   const copy=candidate(data,revision.modifiedTime)
   if(copy&&!found.some(item=>JSON.stringify(item.contacts)===JSON.stringify(copy.contacts)))found.push(copy)
  }
  if(!found.length){status.textContent='In de beschikbare Drive-versies is geen gevuld adresboek gevonden.';return}
  found.sort((a,b)=>b.contacts.length-a.contacts.length||String(b.modifiedTime).localeCompare(String(a.modifiedTime)))
  const best=found[0],when=best.modifiedTime?new Date(best.modifiedTime).toLocaleString('nl-NL'):'onbekende datum'
  if(!confirm('Herstel '+best.contacts.length+' contacten uit de versie van '+when+'? De huidige lokale versie wordt eerst als versleutelde reservekopie bewaard.')){status.textContent='Herstelkopie gevonden, maar nog niet teruggezet.';return}
  const saved=storedAddressBook()
  if(saved)localStorage.setItem('thuis.addressbook.recovery-backup.v1',JSON.stringify({savedAt:new Date().toISOString(),book:saved}))
  await writeAddressBook(best.contacts)
  localStorage.removeItem(addressSyncStateKey);scheduleAddressSync()
  status.textContent=best.contacts.length+' contacten zijn hersteld.'
  if(!dashboard.hidden&&!isHome&&extraTab==='address')renderAddressBook()
 }catch{status.textContent='Zoeken is niet gelukt. Verbind opnieuw met Google en probeer het nogmaals.'}
}
const addressSyncFile='home-dashboard-addressbook-v1.json'
let addressSyncRunning=false,addressSyncAgain=false,addressSyncTimer,addressSyncPaused=false
const normalizedAddressContacts=contacts=>contacts.map(normalizeContact).sort(compareContacts)
async function addressContactsHash(contacts){
 const bytes=new TextEncoder().encode(JSON.stringify(contacts))
 return bytesTo64(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)))
}
// Older sync baselines predate companyCategory. Only an implicit default
// is equivalent to that legacy form; explicit Winkel/Zorg changes are real.
async function addressMatchesBase(contacts,hash,state){
 if(hash===state.hash)return true
 if(state.hashSchema===2||contacts.some(contact=>contact.companyCategory&&contact.companyCategory!=='company'))return false
 const legacy=contacts.map(contact=>{
  const copy={...contact}
  if(copy.companyCategory==='company')delete copy.companyCategory
  return copy
 })
 return await addressContactsHash(legacy)===state.hash
}
function addressCloudData(contacts){return {format:'home-dashboard-addressbook',version:1,updatedAt:new Date().toISOString(),contacts}}
function validAddressCloud(data){return data?.format==='home-dashboard-addressbook'&&data.version===1&&typeof data.updatedAt==='string'&&validContacts(data.contacts)}
const storageStateKey=(key,storage)=>storage.name==='OneDrive'?key+'.onedrive':key
function addressSyncState(storage){try{return JSON.parse(localStorage.getItem(storageStateKey(addressSyncStateKey,storage))||'null')}catch{return null}}
function saveAddressSyncState(storage,file,hash){localStorage.setItem(storageStateKey(addressSyncStateKey,storage),JSON.stringify({id:file.id,version:file.version,hash,hashSchema:2}))}
function scheduleAddressSync(){
 if(!automaticCloudSyncEnabled()||(!driveOn&&!oneDriveSession())||addressSyncPaused)return
 clearTimeout(addressSyncTimer);addressSyncTimer=setTimeout(syncAddressBook,500)
}
async function uploadAddressCloud(storage,meta,contacts){
 const current=await storage.find(addressSyncFile)
 if(current?.id!==meta?.id||String(current?.version)!==String(meta?.version)){addressSyncAgain=true;return null}
 return storage.write(addressSyncFile,addressCloudData(contacts),meta)
}
async function installAddressCloud(storage,file,contacts,hash){
 const saved=storedAddressBook()
 if(saved)localStorage.setItem(addressSyncBackupKey,JSON.stringify({savedAt:new Date().toISOString(),book:saved}))
 await writeAddressBook(contacts)
 saveAddressSyncState(storage,file,hash)
 if(!dashboard.hidden&&!isHome&&extraTab==='address')renderAddressBook()
 notice('Adresboek bijgewerkt')
}
async function chooseAddressVersion(storage,meta,local,localHash,remote,remoteHash){
 if(document.hidden||busy()){cloudMessage('Sluit het bewerkscherm om het adresboek te synchroniseren.');return}
 if(confirm('Het adresboek is op twee apparaten gewijzigd. Wil je de versie uit '+storage.name+' gebruiken?'))return installAddressCloud(storage,meta,remote,remoteHash)
 if(confirm('Wil je in plaats daarvan het adresboek van dit apparaat in '+storage.name+' bewaren?')){
  const saved=await uploadAddressCloud(storage,meta,local)
  if(saved)saveAddressSyncState(storage,saved,localHash)
  return
 }
 addressSyncPaused=true
 cloudMessage('Adresboeksynchronisatie gepauzeerd. Verbind opnieuw om een versie te kiezen.')
}
async function syncAddressBook(){
 if(!automaticCloudSyncEnabled()||restoringBackup||oneDriveSyncPaused||addressSyncPaused||(!driveOn&&!oneDriveSession()))return
 if(addressSyncRunning){addressSyncAgain=true;return}
 addressSyncRunning=true
 try{
  const storage=await activeCloudStorage(true)
  if(!storage)return
  const localVersion=localStorage.getItem(addressKey)
  const savedContacts=await readAddressBook()
  if(savedContacts===null)return
  const local=normalizedAddressContacts(savedContacts)
  const localHash=await addressContactsHash(local),state=addressSyncState(storage),meta=await storage.find(addressSyncFile)
  const stillLocal=()=>{
   if(!storage.active())return false
   if(localStorage.getItem(addressKey)!==localVersion){addressSyncAgain=true;return false}
   return true
  }
  if(!stillLocal())return
  const uploadLocal=async()=>{
   if(!stillLocal())return
   const saved=await uploadAddressCloud(storage,meta,local)
   if(saved)saveAddressSyncState(storage,saved,localHash)
  }
  if(!meta)return await uploadLocal()
  const known=state?.id===meta.id&&typeof state.hash==='string'
  const localMatches=known&&await addressMatchesBase(local,localHash,state)
  // A file version is only a read optimization, not evidence of changed contents.
  // Read the cloud copy before every local write, and once for legacy baselines.
  if(known&&state.hashSchema===2&&localMatches&&meta.version!=null&&String(meta.version)===String(state.version))return
  const remoteData=await storage.read(meta.id)
  if(!validAddressCloud(remoteData))throw Error('invalid')
  const remote=normalizedAddressContacts(remoteData.contacts),remoteHash=await addressContactsHash(remote)
  if(!stillLocal())return
  if(localHash===remoteHash){saveAddressSyncState(storage,meta,localHash);return}
  const remoteMatches=known&&await addressMatchesBase(remote,remoteHash,state)
  if(!stillLocal())return
  if(remoteMatches)return await uploadLocal()
  const installRemote=async()=>{
   if(!stillLocal())return
   if(document.hidden||busy()){cloudMessage('Sluit het bewerkscherm om het adresboek te synchroniseren.');return}
   await installAddressCloud(storage,meta,remote,remoteHash)
  }
  if(!known){
   if(!local.length&&remote.length)return await installRemote()
   if(local.length&&!remote.length)return await uploadLocal()
   return await chooseAddressVersion(storage,meta,local,localHash,remote,remoteHash)
  }
  if(localMatches){
   if(!remote.length&&local.length)return await chooseAddressVersion(storage,meta,local,localHash,remote,remoteHash)
   return await installRemote()
  }
  return await chooseAddressVersion(storage,meta,local,localHash,remote,remoteHash)
 }catch{
  if(driveOn||oneDriveSession())cloudMessage('Adresboek synchroniseren is niet gelukt. Je lokale contacten blijven bewaard.')
 }finally{
  addressSyncRunning=false
  if(addressSyncAgain){addressSyncAgain=false;scheduleAddressSync()}
 }
}
async function syncCloud(){
 if(!automaticCloudSyncEnabled()||restoringBackup||oneDriveSyncPaused||(!driveOn&&!oneDriveSession()))return
 if(cloudRunning){cloudAgain=true;return}
 cloudRunning=true
 let finishCloud
 cloudDone=new Promise(resolve=>{finishCloud=resolve})
 let storage
 try{
  storage=await activeCloudStorage(true)
  if(!storage)return
  const pause=()=>{if(storage.name==='Google Drive')driveOn=false;else oneDriveSyncPaused=true;cloudMessage('Synchronisatie gepauzeerd. Verbind opnieuw om te hervatten.')}
  const includeGoogle=storage.name==='Google Drive'
  const stateKey=storageStateKey(syncBase,storage)
  const file='home-dashboard-v1.json'
  const meta=await storage.find(file)
  const last=JSON.parse(localStorage.getItem(stateKey)||'null')
  const known=meta&&last?.id===meta.id
  const remote=!meta?null:known&&last.version===meta.version?last.data:await storage.read(meta.id)
  if(remote)checkData(remote)
  const local=localData(includeGoogle)
  checkData(local)
  let data=remote?reconcile(known?retainedData(last.data):null,local,retainedData(remote)):local
  if(!meta||!data){
   if(document.hidden||busy()){cloudMessage('Sluit het bewerkscherm om te synchroniseren.');return}
   if(!meta){
    if(!confirm('Er zijn geen dashboardinstellingen gevonden. Alle lokale instellingen, gerechten, aangepaste titels, oppasnotities, autoroutes en TomTom-sleutel opslaan via '+storage.name+'?'))return pause()
   }else if(confirm('Er zijn verschillende versies. Wil je de instellingen uit '+storage.name+' gebruiken? Dit vervangt alle lokale dashboardgegevens op dit apparaat.')){
    data=retainedData(remote)
   }else if(confirm('Wil je de instellingen in '+storage.name+' vervangen door die van dit apparaat, inclusief autoroutes en TomTom-sleutel? Annuleren pauzeert de synchronisatie.')){
    data=local
   }else return pause()
  }
  // On first pairing, a device may have no routes or only a blank key.
  if(remote&&(!known||!last.data[driveStorage])){
   const other=data===local?remote:local
   if(!data[driveStorage]&&other[driveStorage])data={...data,[driveStorage]:other[driveStorage]}
   const source=JSON.parse(other[driveStorage]||'null')
   const rides=JSON.parse(data[driveStorage]||'null')
   if(rides&&!rides.tomKey&&source?.tomKey)data={...data,[driveStorage]:sharedDrives(JSON.stringify({...rides,tomKey:source.tomKey}))}
  }
  if(remote&&!known&&data[driveStorage]&&data[driveStorage]!==remote[driveStorage]&&data!==local){
   if(document.hidden||busy())return
   if(!confirm('Ook je lokale autoroutes of TomTom-sleutel toevoegen aan '+storage.name+'? Annuleren pauzeert de synchronisatie.'))return pause()
  }
  const changed=!sameData(local,data)
  if(changed&&(document.hidden||busy())){cloudMessage('Nieuwe instellingen beschikbaar na het sluiten van het bewerkscherm.');return}
  let saved=meta
  if(!remote||!sameData(data,remote)){
   const current=await storage.find(file)
   if(current?.id!==meta?.id||current?.version!==meta?.version){cloudAgain=true;return}
   if(!sameData(local,localData(includeGoogle))){cloudAgain=true;return}
   saved=await storage.write(file,data,meta)
  }
  if(!storage.active())return
  if(changed&&(!sameData(local,localData(includeGoogle))||busy())){cloudAgain=true;return}
  if(changed)installData(data,includeGoogle)
  localStorage.setItem(stateKey,JSON.stringify({id:saved.id,version:saved.version,data}))
  cloudMessage('')
  const status=includeGoogle?cloudStatus:oneDriveStatus
  status.textContent='Gesynchroniseerd om '+hhmm(new Date())
 }catch{
  if(storage?.active())cloudMessage('Synchronisatie mislukt. Controleer je verbinding en toestemming. Je lokale gegevens blijven bewaard.')
 }finally{
  cloudRunning=false
  finishCloud()
  if(cloudAgain){cloudAgain=false;scheduleCloud()}
 }
}
setInterval(syncCloud,60000)
setInterval(syncAddressBook,60000)

function resumeDashboard(){if(!document.hidden){checkDay();if(isHome){renderWeather();refreshEnergyCard()}if(token)refreshCleaningAccess();syncCloud();syncAddressBook();resumeSync();checkUpdate()}}
tick();setInterval(()=>{tick();checkDay()},10000)
setInterval(()=>{resumeSync();checkUpdate()},300000)
if(config)googleStatus(statusText)
document.addEventListener('visibilitychange',resumeDashboard)
window.addEventListener('online',resumeDashboard)
window.addEventListener('pageshow',event=>{if(event.persisted&&isHome)refreshEnergyCard()})
function saveCurrentView(){
 try{
  sessionStorage.setItem(viewStorageKey,JSON.stringify({
   offset,day:key(offset),week,isHome,extraTab:cleaningRestorePending&&extraTab==='tasks'?'cleaning':extraTab,addressView,addressLocationFilter,careModeDay,settings:!namesDialog.hidden
  }))
 }catch{}
}
function readCurrentView(){
 try{return JSON.parse(sessionStorage.getItem(viewStorageKey))}
 catch{return null}
}
function restoreCurrentView(view){
 const hashTab=/^#tab=(energy|tasks|cleaning)$/.exec(location.hash)?.[1]
 const requested=hashTab||view?.extraTab
 if(hashTab)view={...view,extraTab:hashTab}
 if(['contacts','locations'].includes(view?.addressView))addressView=view.addressView
 // Preserve previously selected organization tabs as filters in the combined directory.
 else if(['companies','shops','care'].includes(view?.addressView)){addressView='locations';addressLocationFilter=view.addressView}
 if(Object.hasOwn(addressLocationFilters,view?.addressLocationFilter))addressLocationFilter=view.addressLocationFilter
 if(childOptions&&view?.careModeDay===key(0))careModeDay=view.careModeDay
 if(['recipes','address','energy','tasks','cleaning'].includes(view?.extraTab)||(view?.extraTab==='kids'&&childOptions)){
  const pendingCleaning=requested==='cleaning'&&!cleaningEnabled&&tabEnabled('tasks')
  openExtra(pendingCleaning?'tasks':requested)
  if(pendingCleaning){beginCleaningRestore();rememberExtraTab('cleaning');saveCurrentView()}
 }else if(view?.isHome===false&&!view.extraTab){
  const day=typeof view.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(view.day)?Date.parse(view.day+'T00:00:00Z'):NaN
  const days=(day-Date.parse(key(0)+'T00:00:00Z'))/86400000
  showDay(Number.isInteger(days)?days:Number.isInteger(view.offset)?view.offset:0,view.week===true)
 }else home()
 if(view?.settings===true)editNames()
}
const initialUrl=new URL(location.href)
const restoredAccess=restoreUpdateAccess(initialUrl.searchParams.get('update'))
if(initialUrl.searchParams.has('update')){
 initialUrl.searchParams.delete('update')
 history.replaceState(null,'',initialUrl)
}
applyTabVisibility()
const initialView=readCurrentView()
restoreCurrentView(initialView)
if(namesDialog.hidden)ensureVisibleView()
window.addEventListener('pagehide',saveCurrentView)
if(!receiveOneDrive()&&!receiveOutlook())receivePersistentGoogle()
if(config&&!token&&persistentSession())refreshPersistentGoogle()
receiveAllerhandeRecipe()
maybeOfferFirstSetup(initialView)
refreshEmergencyButton()
if((restoredAccess&&driveOn)||oneDriveSession()){syncCloud();syncAddressBook()}
