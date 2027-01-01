let cleaningEnabled = false
let cleaningRestorePending=false
let cleaningRestoreTimer
function cancelCleaningRestore(){
 clearTimeout(cleaningRestoreTimer)
 cleaningRestorePending=false
}
function beginCleaningRestore(){
 cancelCleaningRestore()
 cleaningRestorePending=true
 cleaningRestoreTimer=setTimeout(()=>{
  if(cleaningRestorePending&&extraTab==='cleaning'){
   board.innerHTML='<p role="status">Schoonmaak wacht op Google Drive. Controleer je verbinding in Instellingen.</p>'
  }
 },15000)
}
let cleaningPreferenceRequest = 0
const cleaningPreferenceFile = 'thuis-cleaning-preference-v1.json'
let cleaningView = 'priority'

async function cleaningRequest(action, values = {}, access = token) {
 const response = await fetch(persistentGoogleURL + '/auth/cleaning', {
  method:'POST', headers:{'Content-Type':'application/json'},
  body:JSON.stringify({action,...values,token:access}), credentials:'omit',
  cache:'no-store', redirect:'error', signal:AbortSignal.timeout(20000)
 })
 if(!response.ok)throw Error('Huishoudtracker tijdelijk niet bereikbaar.')
 return response.json()
}
function setCleaningVisibility(enabled){
 const restoring=cleaningRestorePending&&extraTab==='cleaning'
 cancelCleaningRestore()
 cleaningEnabled=enabled===true
 document.getElementById('cleaningTab').hidden=!cleaningEnabled
 document.getElementById('cleaningPreferenceToggle').checked=cleaningEnabled
 if(restoring&&cleaningEnabled&&namesDialog.hidden)openExtra('cleaning')
 if(!cleaningEnabled&&extraTab==='cleaning'&&namesDialog.hidden)home()
}
function clearCleaningAccess(){
 cleaningPreferenceRequest++
 setCleaningVisibility(false)
}
async function syncCleaningPreference(storage){
 if(storage?.name!=='Google Drive'||!storage.active())return
 const revision=cleaningPreferenceRequest
 try{
  const file=await storage.find(cleaningPreferenceFile)
  const preference=file?await storage.read(file.id):null
  if(storage.active()&&revision===cleaningPreferenceRequest&&!document.getElementById('cleaningPreferenceToggle').disabled)setCleaningVisibility(preference?.schoonmaakTonen===true)
 }catch{}
}
async function saveCleaningPreference(input){
 const enabled=input.checked
 const status=document.getElementById('cleaningPreferenceStatus')
 const revision=++cleaningPreferenceRequest
 input.disabled=true
 status.textContent='Opslaan…'
 try{
  const storage=await activeCloudStorage(true)
  if(storage?.name!=='Google Drive'||!storage.active())throw Error('Verbind met Google en zet Google Drive-synchronisatie aan.')
  const file=await storage.find(cleaningPreferenceFile)
  if(revision!==cleaningPreferenceRequest)return
  await storage.write(cleaningPreferenceFile,{schoonmaakTonen:enabled},file)
  if(revision!==cleaningPreferenceRequest||!storage.active())return
  setCleaningVisibility(enabled)
  status.textContent='Opgeslagen in Google Drive.'
 }catch(error){
  if(revision===cleaningPreferenceRequest)status.textContent=error.message||'Opslaan mislukt.'
 }finally{
  input.checked=cleaningEnabled
  input.disabled=false
  if(revision!==cleaningPreferenceRequest)status.textContent=''
 }
}
function cleaningDate(value){
 if(typeof value==='number'&&Number.isFinite(value)&&value>=1){
  const date=new Date((Math.floor(value)-25569)*86400000)
  return Number.isNaN(date.valueOf())?'':date.toISOString().slice(0,10)
 }
 if(typeof value!=='string')return ''
 const text=value.trim()
 const iso=text.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/)
 const nl=text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/)
 const parts=iso?iso.slice(1,4):nl?[nl[3],nl[2].padStart(2,'0'),nl[1].padStart(2,'0')]:null
 if(!parts)return ''
 const day=parts.join('-'),date=new Date(day+'T00:00:00Z')
 return !Number.isNaN(date.valueOf())&&date.toISOString().slice(0,10)===day?day:''
}
function cleaningToday(){
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format()
}
function cleaningIsOnce(task){return String(task.type||'').trim().toLowerCase()==='eenmalig'}
function cleaningOnceDone(task){return cleaningIsOnce(task)&&(!!cleaningDate(task.lastDone)||task.status==='Gedaan')}
function cleaningArchived(task){return task.archived===true||cleaningOnceDone(task)}
function cleaningGroup(task,today=cleaningToday()){
 if(cleaningArchived(task))return 'Gearchiveerd'
 if(cleaningDate(task.lastDone)===today)return 'Vandaag uitgevoerd'
 return ({
  'Over tijd':'Dringend','Aan de beurt':'Binnenkort','Niet aan de beurt':'Later',
  'Nog te bepalen':'Nog te bepalen','Op aanvraag':'Op aanvraag','Gedaan':'Afgerond'
 })[task.status]||'Nog te bepalen'
}
function cleaningGroups(tasks,view,archived,today=cleaningToday()){
 const labels=['Dringend','Binnenkort','Later','Nog te bepalen','Op aanvraag','Afgerond','Gearchiveerd','Vandaag uitgevoerd']
 const groups=new Map()
 const group=task=>cleaningGroup(task,today)
 const visible=tasks.filter(task=>cleaningArchived(task)===archived)
 const doneToday=task=>group(task)==='Vandaag uitgevoerd'
 visible.sort((a,b)=>Number(doneToday(a))-Number(doneToday(b))||
  (view==='room'?String(a.room||'').localeCompare(String(b.room||''),'nl'):labels.indexOf(group(a))-labels.indexOf(group(b))))
 for(const task of visible){
  const label=doneToday(task)?'Vandaag uitgevoerd':view==='room'?task.room||'Overig':group(task)
  if(!groups.has(label))groups.set(label,[])
  groups.get(label).push(task)
 }
 return groups
}
function cleaningDateLabel(value){
 const iso=cleaningDate(value)
 return iso?iso.split('-').reverse().join('-'):'Nog niet uitgevoerd'
}
function renderCleaning(){
 head.innerHTML='<div class="refreshTitle"><h1>Schoonmaak</h1></div>'
 board.innerHTML=`<section class="cleaningView"><style>
  .cleaningView{margin:auto;max-width:980px;color:var(--ui-deep);padding:0 4px 16px}
  .cleaningView header{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:16px}
  .cleaningView .cleaningFilters{display:flex;gap:3px;background:var(--ui-soft);padding:4px;border-radius:14px;flex-wrap:wrap}
  .cleaningView header button{font-size:.875rem;min-height:44px;padding:8px 13px;border-radius:10px;font-weight:650;white-space:nowrap}
  .cleaningView .cleaningFilters button[aria-pressed=true]{background:white;box-shadow:0 1px 5px #273b4a1a}
  .cleaningView header [data-add]{margin-left:auto;display:inline-flex;align-items:center;gap:5px}
  .cleaningView header [data-add] span{font-size:1.2em;line-height:1}
  .cleaningView ul{list-style:none;padding:0;margin:0 0 18px;border:1px solid var(--ui-line);border-radius:16px;overflow:hidden;background:white;box-shadow:0 2px 6px #273b4a08}
  .cleaningView li{padding:7px 10px;border-bottom:1px solid var(--ui-line)}
  .cleaningView li:last-child{border-bottom:0}
  .cleaningView .cleaningRow{display:grid;grid-template-columns:44px minmax(0,1fr) 24px;gap:8px;align-items:center;min-height:52px}
  .cleaningView .cleaningDone{width:44px;height:44px;display:grid;place-items:center;padding:0;background:transparent;border:0}
  .cleaningView .cleaningDone::before{content:'';width:25px;height:25px;border:2px solid var(--ui-main);border-radius:8px;grid-area:1/1}
  .cleaningView .cleaningDone.isDone::before{background:#e2f2e9;border-color:#70a68a}
  .cleaningView .cleaningDone.isDone::after{content:'';width:12px;height:7px;border:solid #286647;border-width:0 0 2.5px 2.5px;transform:translateY(-2px) rotate(-45deg);grid-area:1/1}
  .cleaningView .cleaningDone.isDone:disabled{opacity:1}
  .cleaningView .cleaningDone:not(:disabled):hover::before{background:var(--ui-accent)}
  .cleaningView .cleaningTitle{display:flex;flex-direction:column;justify-content:center;align-items:flex-start;gap:3px;min-width:0;text-align:left;background:none;border:0;color:var(--ui-ink);padding:6px 0;font:inherit;line-height:1.3}
  .cleaningView .cleaningName{font-weight:650;overflow-wrap:anywhere}
  .cleaningView .cleaningMeta{font-size:.78rem;color:#526b7e;overflow-wrap:anywhere;font-weight:400}
  .cleaningView .cleaningChevron{width:9px;height:9px;border:solid var(--ui-main);border-width:0 2px 2px 0;transform:rotate(45deg);justify-self:center;pointer-events:none}
  .cleaningView .cleaningRow:has([aria-expanded=true]) .cleaningChevron{transform:rotate(225deg)}
  .cleaningView h2{font-size:.95rem;margin:14px 0 7px;font-weight:700}
  .cleaningView .cleaningDetail{padding:0 8px 8px 52px;font-size:.88rem;color:#526b7e}
  .cleaningView .cleaningDetail p{margin:4px 0 10px;overflow-wrap:anywhere}
  .cleaningView .cleaningDetail button{min-height:44px;padding:8px 13px;font-size:.85rem}
  .cleaningView form{display:grid;gap:10px;padding:14px;background:white;border:1px solid var(--ui-line);border-radius:16px;margin:10px 0 16px}
  .cleaningView form label{display:grid;gap:4px}
  .cleaningView [hidden]{display:none!important}
  .cleaningView [data-status]:empty{display:none}
  .cleaningView button:focus-visible{outline:2px solid var(--ui-main);outline-offset:2px}
  @media(max-width:420px){.cleaningView header{gap:6px}.cleaningView header button{padding-inline:9px;font-size:.8rem}.cleaningView header [data-add]{margin-left:0}.cleaningView .cleaningRow{gap:5px}.cleaningView li{padding-inline:6px}}
 </style><header><div class="cleaningFilters"><button type="button" data-view="priority" aria-pressed="true">Op prioriteit</button><button type="button" data-view="room" aria-pressed="false">Per kamer</button></div><button type="button" class="primary" data-add aria-expanded="false"><span aria-hidden="true">+</span> Taak</button></header>
 <form hidden style="display:none"><label>Taak<input name="title" maxlength="160" required></label><label>Kamer<input name="room" maxlength="80" required></label><label>Herhalen na hoeveel dagen? <input name="repeat" type="number" min="0" max="3650" value="0" required></label><small>Gebruik 0 voor een eenmalige taak.</small><button class="primary">Toevoegen</button></form>
 <p data-status role="status">Taken ophalen…</p><div data-tasks></div></section>`
 const root=board.querySelector('.cleaningView'), list=root.querySelector('[data-tasks]')
 const status=root.querySelector('[data-status]'),form=root.querySelector('form')
 let tasks=[],saving=false,loaded=false
 function draw(){
  const today=cleaningToday()
  const groups=cleaningGroups(tasks,cleaningView,false,today)
  root.querySelectorAll('[data-view]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.view===cleaningView)))
  list.replaceChildren()
  for(const [label,entries] of groups){
   const title=document.createElement('h2'),ul=document.createElement('ul')
   title.textContent=label
   for(const task of entries){
    const row=document.createElement('li')
    row.innerHTML='<div class="cleaningRow"><button type="button" class="cleaningDone"></button><button type="button" class="cleaningTitle"><span class="cleaningName"></span><small class="cleaningMeta"></small></button><span class="cleaningChevron" aria-hidden="true"></span></div><div class="cleaningDetail" hidden><p></p><button type="button" class="border"></button></div>'
    const done=row.querySelector('.cleaningDone'),name=row.querySelector('.cleaningTitle'),detail=row.querySelector('.cleaningDetail')
    const archive=detail.querySelector('button')
    const archived=cleaningArchived(task),todayDone=cleaningDate(task.lastDone)===today
    const checked=todayDone||cleaningOnceDone(task)
    done.disabled=!task.id||archived||todayDone||saving
    done.classList.toggle('isDone',checked)
    done.setAttribute('aria-label',task.title+(checked?' uitgevoerd':' afvinken'))
    done.onclick=()=>mutate('done',{id:task.id},task)
    if(!done.disabled){
     const label=document.createElement('label')
     label.textContent='Uitgevoerd op '
     const date=document.createElement('input')
     date.type='date'
     date.required=true
     date.min=cleaningDate(task.lastDone)||'1899-12-31'
     date.max=date.value=today
     label.append(date)
     const save=document.createElement('button')
     save.type='button'
     save.className='border'
     save.textContent='Datum opslaan'
     save.onclick=()=>{
      if(date.reportValidity())mutate('doneOn',{id:task.id,date:date.value},task)
     }
     detail.insertBefore(label,archive)
     detail.insertBefore(save,archive)
    }
    name.querySelector('.cleaningName').textContent=task.title
    name.setAttribute('aria-expanded','false')
    name.onclick=()=>{detail.hidden=!detail.hidden;name.setAttribute('aria-expanded',String(!detail.hidden))}
    const place=cleaningView==='room'&&!todayDone?cleaningGroup(task,today):task.room
    const last=cleaningDateLabel(task.lastDone)
    name.querySelector('small').textContent=[place,last==='Nog niet uitgevoerd'?last:'Laatst afgerond: '+last].filter(Boolean).join(' · ')
    detail.querySelector('p').textContent=[task.type,task.repeat?'Elke '+task.repeat+' dagen':'',task.note].filter(Boolean).join(' · ')
    archive.textContent=archived?'Terugzetten':'Archiveren'
    archive.disabled=!task.id||cleaningOnceDone(task)||saving
    if(cleaningOnceDone(task)){archive.hidden=true}
    archive.onclick=()=>mutate('archive',{id:task.id,archived:!archived})
    ul.append(row)
   }
   list.append(title,ul)
  }
  status.textContent=!loaded?'Taken ophalen…':groups.size?'':'Geen taken.'
 }
 async function load(){
  const data=await cleaningRequest('list')
  if(!data.enabled||!Array.isArray(data.tasks))throw Error('Geen toegang tot de Huishoudtracker.')
  if(!root.isConnected)return
  tasks=data.tasks
  loaded=true
  draw()
 }
 async function mutate(action,values,task){
  if(saving)return
  saving=true
  root.setAttribute('aria-busy','true')
  root.querySelectorAll('.cleaningDone,.cleaningDetail button,form button').forEach(button=>button.disabled=true)
  status.textContent='Opslaan…'
  try{
   const result=await cleaningRequest(action,values)
   if(!result.ok)throw Error('Wijziging kon niet worden opgeslagen.')
   // Older Worker versions save the date but do not archive in the same request.
   if(action==='done'&&cleaningIsOnce(task)&&result.archived!==true){
    const archived=await cleaningRequest('archive',{id:values.id,archived:true})
    if(!archived.ok)throw Error('Taak is afgerond, maar archiveren is mislukt.')
   }
   if(action==='add'){form.reset();form.hidden=true;form.style.display='none';root.querySelector('[data-add]').setAttribute('aria-expanded','false')}
   await load()
   saving=false
   draw()
  }catch(error){
   saving=false
   try{await load()}catch{draw()}
   status.textContent=error.message
  }finally{saving=false;root.removeAttribute('aria-busy');form.querySelector('button').disabled=false}
 }
 root.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>{
  if(saving)return
  cleaningView=button.dataset.view
  draw()
 })
 root.querySelector('[data-add]').onclick=()=>{form.hidden=!form.hidden;form.style.display=form.hidden?'none':'grid';root.querySelector('[data-add]').setAttribute('aria-expanded',String(!form.hidden));if(!form.hidden)form.elements.title.focus()}
 let pendingId
 form.onsubmit=event=>{
  event.preventDefault()
  const data=new FormData(form)
  const values={title:data.get('title'),room:data.get('room'),repeat:Number(data.get('repeat'))}
  const fingerprint=JSON.stringify(values)
  if(pendingId?.fingerprint!==fingerprint)pendingId={fingerprint,id:crypto.randomUUID()}
  mutate('add',{...values,id:pendingId.id}).then(()=>{if(form.hidden)pendingId=null})
 }
 load().catch(error=>{status.textContent=error.message})
}
