const agendaLayoutKey='thuis.agenda.layout.v1'
const calendarListScope='https://www.googleapis.com/auth/calendar.calendarlist.readonly'
const calendarKinds={normal:'Standaard',birthday:'Verjaardagen',anniversary:'Jubilea',waste:'Afvalophaaldagen'}
const calendarKindTags={birthday:'#verjaardag',anniversary:'#jubileum',waste:'#afval'}
let agendaLayout=readAgendaLayout()
let googleCalendars=[],calendarListAccess=false,calendarListRequest=0

function readAgendaLayout(){
 const fallback={mode:'tags',age:true,ageDisplay:'replace',calendars:[],defaultCalendar:''}
 try{
  const data=JSON.parse(localStorage.getItem(agendaLayoutKey))
  if(!data)return fallback
  return {
   mode:data.mode==='calendars'?'calendars':'tags',
   age:data.age!==false,
   ageDisplay:data.ageDisplay==='append'?'append':'replace',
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
 anniversaryAgeDisplay.value=agendaLayout.ageDisplay
 anniversaryAgeDisplay.disabled=!agendaLayout.age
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
 anniversaryAgeDisplay.disabled=!agendaLayout.age
}

function setAnniversaryAgeDisplay(select){
 if(!updateAgendaLayout({ageDisplay:select.value}))select.value=agendaLayout.ageDisplay
}

function calendarChoiceState(){
 const selected=[]
 for(const row of calendarChoiceRows.querySelectorAll('fieldset')){
  if(!row.querySelector('[data-use]').checked)continue
  const id=row.dataset.id
  selected.push({
   id,column:row.querySelector('input[type=text]').value.trim()||row.dataset.name,
   kind:row.querySelector('select').value,
   dashboard:row.querySelector('[data-dashboard]').checked
  })
 }
 return selected
}

function renderCalendarChoices(preserveDraft=false){
 const draft=new Map()
 const preferred=preserveDraft?defaultAppointmentCalendar.value:agendaLayout.defaultCalendar
 if(preserveDraft){
  for(const row of calendarChoiceRows.querySelectorAll('fieldset')){
   draft.set(row.dataset.id,{
    use:row.querySelector('[data-use]').checked,
    column:row.querySelector('input[type=text]').value,
    kind:row.querySelector('select').value,
    dashboard:row.querySelector('[data-dashboard]').checked
   })
  }
 }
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
  const saved=configuredCalendar(calendar.id),pending=draft.get(calendar.id)
  const row=document.createElement('fieldset')
  row.dataset.id=calendar.id
  row.dataset.name=googleCalendarLabel(calendar)
  row.innerHTML='<legend></legend><label><input type="checkbox" data-use> Tonen</label><label>Kolomnaam<input type="text" maxlength="60" placeholder="Bijvoorbeeld Privé"></label><label>Type agenda<select></select></label><label><input type="checkbox" data-dashboard> Toon op dashboard</label>'
  row.querySelector('legend').textContent=row.dataset.name
  row.querySelector('[data-use]').checked=pending?.use??!!saved
  row.querySelector('input[type=text]').value=pending?.column??(saved?.column||row.dataset.name)
  const type=row.querySelector('select')
  for(const [id,label] of Object.entries(calendarKinds))type.add(new Option(label,id))
  type.value=pending?.kind??(saved?.kind||'normal')
  row.querySelector('[data-dashboard]').checked=pending?.dashboard??(saved?.dashboard!==false)
  calendarChoiceRows.append(row)
 }
 updateDefaultCalendarChoices(preferred)
}

function updateDefaultCalendarChoices(preferred=defaultAppointmentCalendar.value){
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
  if(JSON.stringify(googleCalendars)!==JSON.stringify(entries)){
   const preserveDraft=!namesDialog.hidden&&googleCalendars.length>0&&multiCalendarMode()
   googleCalendars=entries
   renderCalendarChoices(preserveDraft)
  }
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
 const profileIds=fields.eventProfiles.disabled||document.getElementById('appointmentGeneral').checked?[]:[...fields.eventProfiles.querySelectorAll('#appointmentProfileChoices input:checked')].map(input=>Number(input.value))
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
 const options=document.getElementById('appointmentProfileChoices')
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

function updateAppointmentAudience(changed){
 const general=document.getElementById('appointmentGeneral')
 const profiles=[...document.querySelectorAll('#appointmentProfileChoices input')]
 if(changed===general&&general.checked){
  for(const profile of profiles)profile.checked=false
 }
 general.checked=!profiles.some(profile=>profile.checked)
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

const anniversaryMonths=['januari','februari','maart','april','mei','juni','juli','augustus','september','oktober','november','december']

function anniversaryReference(value){
 const title=String(value||'')
 const years=[...title.matchAll(/\b(?:19|20)\d{2}\b/g)]
 if(years.length!==1)return null
 const [yearText]=years[0]
 const year=Number(yearText)
 const iso=title.match(/\b((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})\b/)
 const numeric=title.match(/\b(\d{1,2})([./-])(\d{1,2})\2((?:19|20)\d{2})\b/)
 const named=title.match(new RegExp('\\b(\\d{1,2})\\s+('+anniversaryMonths.join('|')+')\\s+((?:19|20)\\d{2})\\b','i'))
 const full=iso||numeric||named
 if(!full)return {year,start:years[0].index,end:years[0].index+yearText.length}
 const month=iso?Number(iso[2]):numeric?Number(numeric[3]):anniversaryMonths.indexOf(named[2].toLowerCase())+1
 const day=Number(iso?iso[3]:full[1])
 const date=new Date(Date.UTC(year,month-1,day))
 if(date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return null
 return {year,month,day,start:full.index,end:full.index+full[0].length}
}

function anniversaryTitle(event){
 const title=event.t
 if(!agendaLayout.age||(!isBirthday(event)&&!isAnniversary(event)))return title
 const fromTitle=anniversaryReference(title)
 const reference=fromTitle||(!/\b(?:19|20)\d{2}\b/.test(title)?anniversaryReference(event.original):null)
 if(!reference)return title
 const [year,month,day]=event.date.split('-').map(Number)
 const beforeAnniversary=reference.month!=null&&(month<reference.month||(month===reference.month&&day<reference.day))
 const age=year-reference.year-Number(beforeAnniversary)
 if(!(age>=1&&age<=125))return title
 if(agendaLayout.ageDisplay==='append'||!fromTitle){
  return /\b\d{1,3}\s*(?:jaar|jr)\b/i.test(title)?title:title+' ('+age+' jaar)'
 }
 const before=title.slice(0,reference.start),after=title.slice(reference.end)
 const enclosed=before.match(/\(\s*$/)&&after.match(/^\s*(?:,\s*\d{1,3}\s*(?:jaar|jr))?\s*\)/i)
 const name=(enclosed?before.replace(/\(\s*$/,'')+' '+after.slice(enclosed[0].length):before+' '+after)
  .replace(/\s+/g,' ').replace(/^[\s,–—-]+|[\s,–—-]+$/g,'')
 if(/\b\d{1,3}\s*(?:jaar|jr)\b/i.test(name))return name
 return name?name+' ('+age+' jaar)':age+' jaar'
}
