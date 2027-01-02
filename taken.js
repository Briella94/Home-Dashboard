const generalTasksKey='thuis.tasks.v1'
const tabsPreferenceKey='thuis.tabs.v1'
const tabOptions=[
 ['overview','Overzicht','overview'],['agenda','Agenda','agenda'],['address','Adresboek','addressTab'],
 ['kids','Kinderen','kidsTab'],['recipes','Recepten','recipesTab'],['tasks','Taken','cleaningTab'],['energy','Energie','energyTab'],['emergency','Noodcontacten','emergencyButton']
]
let emergencyAvailable=false
function readTabsPreference(){
 try{const p=JSON.parse(localStorage.getItem(tabsPreferenceKey)||'{}');return p&&typeof p==='object'?p:{}}catch{return {}}
}
function tabEnabled(key){return readTabsPreference()[key]!==false}
function availableTab(key){return key==='kids'?childOptions:key==='emergency'?emergencyAvailable:true}
function applyTabVisibility(){
 if(!tabOptions.some(([key])=>key!=='emergency'&&availableTab(key)&&tabEnabled(key))){
  try{localStorage.setItem(tabsPreferenceKey,JSON.stringify({...readTabsPreference(),overview:true}))}catch{}
 }
 for(const [key,,id] of tabOptions){
  const button=document.getElementById(id)
  if(button)button.hidden=!tabEnabled(key)||!availableTab(key)
 }
}
function renderTabSettings(){
 const root=document.getElementById('tabToggles')
 if(!root)return
 root.replaceChildren()
 for(const [key,label] of tabOptions){
  const row=document.createElement('label'),input=document.createElement('input')
  input.type='checkbox';input.checked=tabEnabled(key)
  input.dataset.tabToggle=key
  input.onchange=()=>{
   const p={...readTabsPreference(),[key]:input.checked}
   if(!tabOptions.some(([k])=>k!=='emergency'&&availableTab(k)&&p[k]!==false)){
    input.checked=true;notice('Laat minstens één tabblad zichtbaar.');return
   }
   try{localStorage.setItem(tabsPreferenceKey,JSON.stringify(p))}
   catch{input.checked=tabEnabled(key);notice('Opslaan mislukt.');return}
   applyTabVisibility()
  }
  row.append(input,document.createTextNode(label));root.append(row)
 }
}
function ensureVisibleView(){
 const active=extraTab==='cleaning'?'tasks':extraTab|| (isHome?'overview':'agenda')
 if(tabEnabled(active)&&availableTab(active))return false
 const next=tabOptions.find(([k])=>k!=='emergency'&&tabEnabled(k)&&availableTab(k))?.[0]
 if(!next||next==='overview')home()
 else if(next==='agenda')showDay(offset)
 else openExtra(next)
 return true
}
function taskPageHeader(view){
 return '<div class="refreshTitle"><h1>Taken</h1></div>'+(cleaningEnabled?'<div class="switch taskSections" aria-label="Soort taken"><button type="button" class="'+(view==='tasks'?'on':'')+'" aria-pressed="'+(view==='tasks')+'" onclick="openExtra(\'tasks\')">Taken</button><button type="button" class="'+(view==='cleaning'?'on':'')+'" aria-pressed="'+(view==='cleaning')+'" onclick="openExtra(\'cleaning\')">Schoonmaak</button></div>':'')
}
function validGeneralTasks(value){
 return Array.isArray(value)&&value.length<=500&&new Set(value.map(t=>t?.id)).size===value.length&&value.every(t=>
  t&&typeof t.id==='string'&&/^[\w-]{1,100}$/.test(t.id)&&typeof t.title==='string'&&t.title.trim().length>0&&t.title.length<=160&&
  typeof t.due==='string'&&(!t.due||/^\d{4}-\d{2}-\d{2}$/.test(t.due))&&typeof t.done==='string'&&(!t.done||/^\d{4}-\d{2}-\d{2}$/.test(t.done)))
}
function readGeneralTasks(){
 try{const rows=JSON.parse(localStorage.getItem(generalTasksKey)||'[]');return validGeneralTasks(rows)?rows:[]}catch{return []}
}
function writeGeneralTasks(tasks){
 if(!validGeneralTasks(tasks))return false
 try{localStorage.setItem(generalTasksKey,JSON.stringify(tasks));scheduleCloud();return true}catch{return false}
}
function renderTasks(){
 head.innerHTML=taskPageHeader('tasks')
 board.innerHTML='<section class="generalTasks"><form class="taskAdd"><label>Nieuwe taak<input name="title" maxlength="160" required placeholder="Wat moet er gebeuren?"></label><label>Uiterlijk (optioneel)<input type="date" name="due"></label><button type="submit" class="primary">+ Taak</button></form><p data-task-message role="status"></p><div data-general-list></div></section>'
 const root=board.querySelector('.generalTasks'),list=root.querySelector('[data-general-list]'),message=root.querySelector('[data-task-message]'),form=root.querySelector('form')
 function draw(){
  const tasks=readGeneralTasks()
  list.replaceChildren()
  for(const [label,rows] of [['Openstaande taken',tasks.filter(t=>!t.done).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'))],['Afgerond',tasks.filter(t=>t.done).sort((a,b)=>b.done.localeCompare(a.done))]]){
   const heading=document.createElement('h2');heading.textContent=label;list.append(heading)
   if(!rows.length){const p=document.createElement('p');p.className='taskEmpty';p.textContent=label==='Afgerond'?'Nog geen afgeronde taken.':'Geen openstaande taken.';list.append(p);continue}
   const ul=document.createElement('ul')
   for(const task of rows){
    const row=document.createElement('li'),check=document.createElement('input'),content=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('small'),remove=document.createElement('button')
    check.type='checkbox';check.checked=!!task.done;check.setAttribute('aria-label',(task.done?'Heropen ':'Vink af: ')+task.title)
    check.onchange=()=>{
     if(!writeGeneralTasks(readGeneralTasks().map(t=>t.id===task.id?{...t,done:check.checked?cleaningToday():''}:t))){check.checked=!check.checked;message.textContent='Opslaan mislukt.';return}
     draw()
    }
    title.textContent=task.title
    meta.textContent=task.done?'Afgerond: '+cleaningDateLabel(task.done):task.due?'Uiterlijk: '+cleaningDateLabel(task.due):''
    content.append(title,meta)
    remove.type='button';remove.className='taskRemove';remove.textContent='×';remove.setAttribute('aria-label','Verwijder '+task.title)
    remove.onclick=()=>{if(confirm('Taak verwijderen: '+task.title+'?')){if(writeGeneralTasks(readGeneralTasks().filter(t=>t.id!==task.id)))draw();else message.textContent='Opslaan mislukt.'}}
    row.append(check,content,remove);ul.append(row)
   }
   list.append(ul)
  }
 }
 form.onsubmit=event=>{
  event.preventDefault()
  const title=form.elements.title.value.trim(),due=form.elements.due.value
  if(!title)return
  const rows=readGeneralTasks()
  if(rows.length>=500){message.textContent='Maximaal 500 taken. Verwijder eerst een oude taak.';return}
  if(!writeGeneralTasks([...rows,{id:crypto.randomUUID(),title,due,done:''}])){message.textContent='Opslaan mislukt.';return}
  form.reset();message.textContent='';draw();form.elements.title.focus()
 }
 draw()
}
window.addEventListener('storage',e=>{
 if(e.key===tabsPreferenceKey){applyTabVisibility();if(!namesDialog.hidden)renderTabSettings();else ensureVisibleView()}
 if(e.key===generalTasksKey&&extraTab==='tasks'&&namesDialog.hidden)renderTasks()
})
