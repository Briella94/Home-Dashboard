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

