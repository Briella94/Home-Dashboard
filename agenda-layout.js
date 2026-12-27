const agendaLayoutKey='thuis.agenda.layout.v1'
const calendarListScope='https://www.googleapis.com/auth/calendar.calendarlist.readonly'
const calendarKinds={normal:'Standaard',birthday:'Verjaardagen',anniversary:'Jubilea',waste:'Afvalophaaldagen'}
const calendarKindTags={birthday:'#verjaardag',anniversary:'#jubileum',waste:'#afval'}
let agendaLayout=readAgendaLayout()
let googleCalendars=[],calendarListAccess=false,calendarListRequest=0

function readAgendaLayout(){
 const fallback={mode:'tags',age:true,calendars:[],defaultCalendar:''}
 try{
  const data=JSON.parse(localStorage.getItem(agendaLayoutKey))
  if(!data)return fallback
  return {
   mode:data.mode==='calendars'?'calendars':'tags',
   age:data.age!==false,
   calendars:Array.isArray(data.calendars)?data.calendars.filter(entry=>
    typeof entry?.id==='string'&&typeof entry.column==='string'&&Object.hasOwn(calendarKinds,entry.kind)):[],
   defaultCalendar:typeof data.defaultCalendar==='string'?data.defaultCalendar:''
  }
 }catch{return fallback}
}

const multiCalendarMode=()=>!outlookConnection&&agendaLayout.mode==='calendars'
const googleCalendarLabel=calendar=>calendar.summaryOverride||calendar.summary||calendar.id
const writableGoogleCalendar=calendar=>calendar&&['owner','writer'].includes(calendar.accessRole)
const configuredCalendar=id=>agendaLayout.calendars.find(entry=>entry.id===id)

function prepareAgendaLayout(){
 agendaMode.value=agendaLayout.mode
 anniversaryAge.checked=agendaLayout.age
 googleIds.hidden=multiCalendarMode()
 multiCalendarSettings.hidden=!multiCalendarMode()
 renderCalendarChoices()
 if(!outlookConnection&&calendarListAccess&&token&&!googleCalendars.length)loadGoogleCalendars()
}

function updateAgendaLayout(patch){
 const next={...agendaLayout,...patch}
 try{localStorage.setItem(agendaLayoutKey,JSON.stringify(next))}
 catch{calendarListStatus.textContent='Opslaan mislukt.';return false}
 agendaLayout=next
 return true
}

function changeAgendaMode(){
 if(!updateAgendaLayout({mode:agendaMode.value})){agendaMode.value=agendaLayout.mode;return}
 prepareAgendaLayout()
 reloadAgendaLayout()
}

function reloadAgendaLayout(){
 requestNo++
 loaded=pending=''
 items= config?[]:demoItems
 resumeSync()
 repaint()
}

function setAnniversaryAge(checkbox){
 if(!updateAgendaLayout({age:checkbox.checked}))checkbox.checked=agendaLayout.age
}

function calendarChoiceState(){
 const selected=[]
 for(const row of calendarChoiceRows.querySelectorAll('fieldset')){
  if(!row.querySelector('input[type=checkbox]').checked)continue
  const id=row.dataset.id
  selected.push({
   id,column:row.querySelector('input[type=text]').value.trim()||row.dataset.name,
   kind:row.querySelector('select').value,
   dashboard:row.querySelector('[data-dashboard]').checked
  })
 }
 return selected
}

function renderCalendarChoices(){
 singleGoogleCalendar.replaceChildren(new Option('Primaire Google-agenda',''))
 const chosen=config?.calendar||''
 for(const calendar of googleCalendars){
  if(!calendar.primary||calendar.id===chosen)singleGoogleCalendar.add(new Option(googleCalendarLabel(calendar),calendar.id))
 }
 if(chosen&&![...singleGoogleCalendar.options].some(option=>option.value===chosen))singleGoogleCalendar.add(new Option(chosen,chosen))
 singleGoogleCalendar.value=chosen
 if(!calendarListAccess){
  calendarListStatus.textContent=config?'Verbind opnieuw met Google om je lijst met agenda’s te openen.':'Verbind met Google om je agenda’s te kiezen.'
 }
 if(!multiCalendarMode())return
 calendarChoiceRows.replaceChildren()
 for(const calendar of googleCalendars){
  const saved=configuredCalendar(calendar.id)
  const row=document.createElement('fieldset')
  row.dataset.id=calendar.id
  row.dataset.name=googleCalendarLabel(calendar)
  row.innerHTML='<legend></legend><label><input type="checkbox" data-use> Tonen</label><label>Kolomnaam<input type="text" maxlength="60" placeholder="Bijvoorbeeld Privé"></label><label>Type agenda<select></select></label><label><input type="checkbox" data-dashboard> Toon op dashboard</label>'
  row.querySelector('legend').textContent=row.dataset.name
  row.querySelector('[data-use]').checked=!!saved
  row.querySelector('input[type=text]').value=saved?.column||row.dataset.name
  const type=row.querySelector('select')
  for(const [id,label] of Object.entries(calendarKinds))type.add(new Option(label,id))
  type.value=saved?.kind||'normal'
  row.querySelector('[data-dashboard]').checked=saved?.dashboard!==false
  calendarChoiceRows.append(row)
 }
 updateDefaultCalendarChoices()
}

function updateDefaultCalendarChoices(){
 const preferred=defaultAppointmentCalendar.value||agendaLayout.defaultCalendar
 defaultAppointmentCalendar.replaceChildren(new Option('Eerste schrijfbare agenda',''))
 for(const {id} of calendarChoiceState()){
  const calendar=googleCalendars.find(entry=>entry.id===id)
  if(writableGoogleCalendar(calendar))defaultAppointmentCalendar.add(new Option(googleCalendarLabel(calendar),id))
 }
 if([...defaultAppointmentCalendar.options].some(option=>option.value===preferred))defaultAppointmentCalendar.value=preferred
}

async function loadGoogleCalendars(){
 if(!token||!calendarListAccess||outlookConnection)return
 const serial=++calendarListRequest,access=token
 try{
  const entries=[]
  const url=new URL('https://www.googleapis.com/calendar/v3/users/me/calendarList')
  url.search=new URLSearchParams({minAccessRole:'reader',fields:'nextPageToken,items(id,summary,summaryOverride,accessRole,primary)'})
  do{
   const response=await fetch(url,{headers:{Authorization:'Bearer '+access},credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)})
   if(!response.ok)throw Error()
   const result=await response.json()
   if(serial!==calendarListRequest||access!==token)return
   entries.push(...(result.items||[]))
   if(!result.nextPageToken)break
   url.searchParams.set('pageToken',result.nextPageToken)
  }while(true)
  googleCalendars=entries
  renderCalendarChoices()
  calendarListStatus.textContent=!entries.length?'Google geeft geen beschikbare agenda’s terug.':multiCalendarMode()?'Geef agenda’s dezelfde kolomnaam om ze samen te tonen.':''
 }catch{
  if(serial===calendarListRequest)calendarListStatus.textContent='Agenda’s ophalen mislukt. Controleer je Google-toestemming.'
 }
}

function saveSingleCalendar(id){
 if(!config|| (id&&!googleCalendars.some(calendar=>calendar.id===id))){
  singleGoogleCalendar.value=config?.calendar||''
  return
 }
 const next={...config,calendar:id}
 try{localStorage.setItem(configKey,JSON.stringify(next))}
 catch{
  singleGoogleCalendar.value=config.calendar||''
  calendarListStatus.textContent='Opslaan mislukt.'
  return
 }
 config=next
 calendarField.value=id
 scheduleCloud()
 reloadAgendaLayout()
}

function saveCalendarChoices(){
 if(!calendarListAccess||!googleCalendars.length)return
 const calendars=calendarChoiceState()
 if(!updateAgendaLayout({calendars,defaultCalendar:defaultAppointmentCalendar.value}))return
 calendarListStatus.textContent='Agenda-indeling opgeslagen.'
 reloadAgendaLayout()
}

function agendaEventDescription(fields){
 const profileIds=fields.eventProfiles.disabled?[]:[...fields.eventProfiles.querySelectorAll('input:checked')].map(input=>Number(input.value))
 const tags=profileIds.length?profileIds.filter(i=>people[i]).map(tag):[]
 const kind=fields.eventType.disabled?'':calendarKindTags[fields.eventType.value]
 if(kind)tags.push(kind)
 for(const [name,field] of [['heen',fields.travelOut],['terug',fields.travelBack]]){
  const value=field.valueAsNumber
  if(!field.disabled&&Number.isInteger(value)&&value>0&&value<=1440)tags.push('#'+name+':'+value)
 }
 return [fields.notes.value.trim(),tags.join(' ')].filter(Boolean).join('\n\n')
}

function prepareAppointmentFields(form){
 const fields=form.elements,multi=multiCalendarMode()
 fields.eventType.disabled=multi
 document.getElementById('appointmentTypeLabel').hidden=multi
 fields.eventProfiles.disabled=multi
 fields.eventProfiles.hidden=multi
 const options=document.getElementById('appointmentProfiles')
 options.replaceChildren()
 for(const [i,[name]] of people.entries()){
  const label=document.createElement('label')
  const checkbox=document.createElement('input')
  checkbox.type='checkbox'
  checkbox.value=i
  label.append(checkbox,' '+name)
  options.append(label)
 }
 updateAppointmentAudience()
}

function updateAppointmentAudience(){
 const selected=document.querySelector('#appointmentProfiles input:checked')
 document.getElementById('appointmentAudience').textContent=selected?'Geselecteerde profielen':'Algemeen'
}

function multiAgendaMarkup(n,week){
 const groups=new Map()
 for(const entry of agendaLayout.calendars){
  if(!groups.has(entry.column))groups.set(entry.column,[])
  groups.get(entry.column).push(entry)
 }
 if(!groups.size)return '<p>Kies eerst welke Google-agenda’s je wilt tonen.</p><button class="border" onclick="openGoogleAgendaSettings()">Agenda’s kiezen</button>'
 const mon=n-(date(n).getDay()+6)%7
 const days=week?Array.from({length:7},(_,i)=>mon+i):[n]
 const all=agendaItems()
 return '<div class="calendarSourceColumns">'+[...groups].map(([name,calendars])=>{
  const sources=new Set(calendars.map(entry=>entry.id))
  const agendaNames=calendars.map(entry=>googleCalendars.find(calendar=>calendar.id===entry.id)).filter(Boolean).map(googleCalendarLabel)
  return '<section><h2>'+esc(name)+'</h2>'+(agendaNames.length>1?'<small>'+esc(agendaNames.join(' · '))+'</small>':'')+days.map(d=>{
   const rows=all.filter(event=>event.date===key(d)&&sources.has(event.calendarId)).sort((a,b)=>(a.a||'').localeCompare(b.a||''))
   return (week?'<h3><button type="button" class="border" onclick="showDay('+d+')">'+fmt(d,{weekday:'short',day:'numeric',month:'short'})+'</button></h3>'+highlights(d,true,true):'')+
    (rows.length?rows.map(event=>'<button type="button" class="card" style="'+(featured(event)?highlightPaint(event,true):eventPaint(event))+'" onclick="editEvent('+all.indexOf(event)+')"><time>'+
      (event.allDay?'Hele dag':event.a+'–'+event.b)+'</time><strong>'+esc(anniversaryTitle(event))+'</strong></button>').join(''):'<p>Geen afspraken</p>')
  }).join('')+'</section>'
 }).join('')+'</div>'
}

function openGoogleAgendaSettings(){
 editNames()
 document.getElementById('connection').open=true
 agendaMode.focus()
}
