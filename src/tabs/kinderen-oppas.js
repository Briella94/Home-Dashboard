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

