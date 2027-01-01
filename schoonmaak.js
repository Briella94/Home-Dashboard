let cleaningEnabled = false
let cleaningPreferenceRequest = 0
const cleaningPreferenceFile = 'thuis-cleaning-preference-v1.json'
let cleaningView = 'priority'
let cleaningShowArchived = false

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
 cleaningEnabled=enabled===true
 document.getElementById('cleaningTab').hidden=!cleaningEnabled
 document.getElementById('cleaningPreferenceToggle').checked=cleaningEnabled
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
function cleaningGroup(task){
 if(task.archived)return 'Gearchiveerd'
 return ({
  'Over tijd':'Dringend','Aan de beurt':'Binnenkort','Niet aan de beurt':'Later',
  'Nog te bepalen':'Nog te bepalen','Op aanvraag':'Op aanvraag','Gedaan':'Afgerond'
 })[task.status]||'Nog te bepalen'
}
function renderCleaning(){
 head.innerHTML='<div class="refreshTitle"><h1>Schoonmaak</h1></div>'
 board.innerHTML=`<section class="cleaningView"><style>
  .cleaningView{margin:auto;max-width:980px;color:var(--ui-deep)}
  .cleaningView header{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px}
  .cleaningView ul{list-style:none;padding:0;margin:0 0 16px}
  .cleaningView li{background:white;border-bottom:1px solid var(--ui-line);padding:4px 10px}
  .cleaningView li:first-child{border-radius:12px 12px 0 0}
  .cleaningView li:last-child{border-radius:0 0 12px 12px}
  .cleaningView li>div{display:grid;grid-template-columns:32px minmax(0,1fr) minmax(70px,23%);gap:8px;align-items:center;min-height:38px}
  .cleaningView li button{font:inherit;text-align:left;background:none;border:0;color:inherit;padding:5px 0}
  .cleaningView li button:first-child{text-align:center}
  .cleaningView h2{font-size:1rem;margin:10px 0 6px}
  .cleaningView form{display:grid;gap:8px;padding:12px;background:white;border-radius:12px;margin:10px 0}
  .cleaningView form label{display:grid;gap:4px}
 </style><header><button class="border" data-view="priority">Op prioriteit</button><button class="border" data-view="room">Per kamer</button><button class="border" data-archive>Archief</button><button class="primary" data-add>+ Taak</button></header>
 <form hidden style="display:none"><label>Taak<input name="title" maxlength="160" required></label><label>Kamer<input name="room" maxlength="80" required></label><label>Herhalen na hoeveel dagen? <input name="repeat" type="number" min="0" max="3650" value="0" required></label><small>Gebruik 0 voor een eenmalige taak.</small><button class="primary">Toevoegen</button></form>
 <p data-status role="status">Taken ophalen…</p><div data-tasks></div></section>`
 const root=board.querySelector('.cleaningView'), list=root.querySelector('[data-tasks]')
 const status=root.querySelector('[data-status]'),form=root.querySelector('form')
 let tasks=[],saving=false
 function draw(){
  const groups=new Map()
  const labels=['Dringend','Binnenkort','Later','Nog te bepalen','Op aanvraag','Afgerond','Gearchiveerd']
  const visible=tasks.filter(task=>cleaningShowArchived===task.archived)
   .sort((a,b)=>cleaningView==='room'?String(a.room).localeCompare(String(b.room),'nl'):labels.indexOf(cleaningGroup(a))-labels.indexOf(cleaningGroup(b)))
  for(const task of visible){
   const group=cleaningView==='room'?task.room||'Overig':cleaningGroup(task)
   if(!groups.has(group))groups.set(group,[])
   groups.get(group).push(task)
  }
  list.replaceChildren()
  for(const [label,entries] of groups){
   const title=document.createElement('h2'),ul=document.createElement('ul')
   title.textContent=label
   for(const task of entries){
    const row=document.createElement('li')
    row.innerHTML='<div><button type="button" class="cleaningDone">☐</button><button type="button" class="cleaningTitle"></button><small></small></div><div class="cleaningDetail" hidden style="display:none"><p></p><button class="border"></button></div>'
    const done=row.querySelector('.cleaningDone'),name=row.querySelector('.cleaningTitle'),detail=row.querySelector('.cleaningDetail')
    const archive=detail.querySelector('button')
    done.disabled=!task.id||task.archived||cleaningGroup(task)==='Afgerond'
    if(cleaningGroup(task)==='Afgerond')done.textContent='✓'
    done.setAttribute('aria-label',task.title+' afvinken')
    done.onclick=()=>mutate('done',{id:task.id})
    name.textContent=task.title
    name.setAttribute('aria-expanded','false')
    name.onclick=()=>{detail.hidden=!detail.hidden;detail.style.display=detail.hidden?'none':'block';name.setAttribute('aria-expanded',String(!detail.hidden))}
    row.querySelector('small').textContent=cleaningView==='room'?cleaningGroup(task):task.room
    detail.querySelector('p').textContent=[task.type,task.repeat?'Elke '+task.repeat+' dagen':'',task.note].filter(Boolean).join(' · ')
    archive.textContent=task.archived?'Terugzetten':'Archiveren'
    archive.disabled=!task.id
    archive.onclick=()=>mutate('archive',{id:task.id,archived:!task.archived})
    ul.append(row)
   }
   list.append(title,ul)
  }
  status.textContent=visible.length?'':cleaningShowArchived?'Geen gearchiveerde taken.':'Geen taken.'
 }
 async function load(){
  const data=await cleaningRequest('list')
  if(!data.enabled||!Array.isArray(data.tasks))throw Error('Geen toegang tot de Huishoudtracker.')
  if(!root.isConnected)return
  tasks=data.tasks
  draw()
 }
 async function mutate(action,values){
  if(saving)return
  saving=true
  try{
   const result=await cleaningRequest(action,values)
   if(!result.ok)throw Error('Wijziging kon niet worden opgeslagen.')
   if(action==='add'){form.reset();form.hidden=true;form.style.display='none'}
   await load()
  }catch(error){status.textContent=error.message}
  finally{saving=false}
 }
 root.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>{
  cleaningView=button.dataset.view
  cleaningShowArchived=false
  draw()
 })
 root.querySelector('[data-archive]').onclick=()=>{cleaningShowArchived=!cleaningShowArchived;draw()}
 root.querySelector('[data-add]').onclick=()=>{form.hidden=!form.hidden;form.style.display=form.hidden?'none':'grid';if(!form.hidden)form.elements.title.focus()}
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
