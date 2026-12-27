const outlookKey='thuis.outlook.v1'
const outlookAttemptKey='thuis.outlook.attempt'
const outlookApi='https://graph.microsoft.com/v1.0/me'
let outlookConnection=readOutlookConnection()
let outlookRows=[],outlookAccess=null,outlookRefresh=null,outlookPending='',outlookLoaded='',outlookRequest=0

function readOutlookConnection(){
 try{
  const saved=JSON.parse(localStorage.getItem(outlookKey))
  return typeof saved?.session==='string'?saved:null
 }catch{return null}
}

function outlookStatus(message){
 document.getElementById('outlookStatusText').textContent=message
}

function prepareOutlook(){
 outlookWrite.checked=outlookConnection?.write===true
 outlookDisconnect.hidden=!outlookConnection
 if(!outlookStatusText.textContent)outlookStatus(outlookConnection?'Outlook gekoppeld.':'Nog niet verbonden.')
}

async function connectOutlook(){
 if(config)return
 if(dirty()){outlookStatus('Sla de gewijzigde profielen en tags eerst op.');return}
 outlookConnect.disabled=true
 try{
  const write=outlookWrite.checked
  const {url,csrf}=await persistentGoogleRequest('start',{provider:'microsoft',write})
  const consent=new URL(url)
  if(consent.origin!=='https://login.microsoftonline.com'||typeof csrf!=='string'||!csrf)throw Error()
  sessionStorage.setItem(outlookAttemptKey,JSON.stringify({csrf,write,created:Date.now()}))
  location.assign(consent.href)
 }catch{outlookStatus('Outlook verbinden lukt niet. Controleer of de Outlook-instellingen van de backend actief zijn.')}
 finally{outlookConnect.disabled=false}
}

function receiveOutlook(){
 const url=new URL(location.href)
 const params=new URLSearchParams(url.hash.slice(1))
 const state=params.get('oauth_state')
 if(!state)return false
 let draft
 try{draft=JSON.parse(sessionStorage.getItem(outlookAttemptKey))}catch{return false}
 if(state!==draft?.csrf)return false
 url.hash=''
 history.replaceState(history.state,'',url)
 sessionStorage.removeItem(outlookAttemptKey)
 if(config)return true
 const session=params.get('oauth_session')
 if(params.get('oauth_provider')!=='microsoft'||!session||session.length>16000||Date.now()-draft.created>600000){
  outlookStatus('Outlook-verbinding niet voltooid. Probeer opnieuw in Instellingen.')
  return true
 }
 try{
  const connection={session,write:draft.write===true}
  localStorage.setItem(outlookKey,JSON.stringify(connection))
  outlookConnection=connection
  outlookAccess=null
  outlookRows=[]
  outlookLoaded=outlookPending=''
  outlookRequest++
  prepareOutlook()
  updateCalendarProviderOptions()
  syncOutlook(true)
 }catch{outlookStatus('De Outlook-verbinding kon niet worden opgeslagen.')}
 return true
}

function disconnectOutlook(){
 try{localStorage.removeItem(outlookKey)}catch{outlookStatus('Loskoppelen mislukt.');return}
 outlookConnection=outlookAccess=null
 outlookRows=[]
 outlookLoaded=outlookPending=''
 outlookRequest++
 prepareOutlook()
 updateCalendarProviderOptions()
 outlookStatus('Outlook is losgekoppeld van dit apparaat.')
 repaint()
}

function disableOutlookWrite(){
 if(outlookWrite.checked||!outlookConnection?.write)return
 try{
  const connection={...outlookConnection,write:false}
  localStorage.setItem(outlookKey,JSON.stringify(connection))
  outlookConnection=connection
 }catch{outlookWrite.checked=true;outlookStatus('Opslaan mislukt.')}
}

function outlookToken(){
 if(outlookAccess?.until>Date.now())return Promise.resolve(outlookAccess)
 if(outlookRefresh)return outlookRefresh
 const session=outlookConnection?.session
 if(!session)return Promise.resolve(null)
 outlookRefresh=(async()=>{
  try{
   const result=await persistentGoogleRequest('token',{session})
   if(outlookConnection?.session!==session)return null
   const scopes=String(result.scope||'').toLowerCase().split(/\s+/).map(scope=>scope.split('/').pop())
   const write=scopes.includes('calendars.readwrite')
   if(result.provider!=='microsoft'||!result.access_token||!(write||scopes.includes('calendars.read')))throw Error()
   if(result.session){
    const connection={...outlookConnection,session:result.session}
    localStorage.setItem(outlookKey,JSON.stringify(connection))
    outlookConnection=connection
   }
   outlookAccess={token:result.access_token,write,until:Date.now()+Math.max(1,(Number(result.expires_in)||3600)-60)*1000}
   return outlookAccess
  }catch(error){
   if(outlookConnection?.session===session){
    outlookStatus(error.status===401?'Outlook-toegang verlopen. Verbind opnieuw.':'Outlook is tijdelijk niet bereikbaar.')
   }
   return null
  }finally{outlookRefresh=null}
 })()
 return outlookRefresh
}

function outlookOptions(access,options={}){
 return {...options,headers:{Authorization:'Bearer '+access.token,...options.headers},
  credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)}
}

function outlookEvent(event){
 const convert=part=>event.isAllDay?{date:part.dateTime.slice(0,10)}:{dateTime:part.dateTime}
 if(event.isCancelled||!event.id||!event.start?.dateTime||!event.end?.dateTime)return null
 return {
  id:'outlook:'+event.id,
  recurringEventId:event.seriesMasterId?'outlook:'+event.seriesMasterId:undefined,
  summary:event.subject,description:event.body?.content||'',
  start:convert(event.start),end:convert(event.end)
 }
}

async function syncOutlook(force=false){
 if(!outlookConnection)return
 const n=(isHome||extraTab==='kids')?0:offset,first=n-(date(n).getDay()+6)%7
 const stamp=key(first)
 if(outlookPending===stamp||(!force&&outlookLoaded===stamp))return
 const serial=++outlookRequest
 outlookPending=stamp
 if(outlookLoaded!==stamp)outlookRows=[]
 try{
  const access=await outlookToken()
  if(!access||serial!==outlookRequest)return
  let url=new URL(outlookApi+'/calendarView')
  url.search=new URLSearchParams({
   startDateTime:midnight(first-1).toISOString(),
   endDateTime:midnight(first+8).toISOString(),
   '$select':'id,subject,body,start,end,isAllDay,isCancelled,seriesMasterId',
   '$top':'100'
  })
  const events=[]
  const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
  while(url){
   const response=await fetch(url,outlookOptions(access,{headers:{Prefer:'outlook.timezone="'+timezone+'", outlook.body-content-type="text"'}}))
   if(serial!==outlookRequest)return
   if(response.status===401){outlookAccess=null;throw Error('expired')}
   if(!response.ok)throw Error()
   const data=await response.json()
   if(serial!==outlookRequest)return
   events.push(...data.value.map(outlookEvent).filter(Boolean))
   url=data['@odata.nextLink']?new URL(data['@odata.nextLink']):null
   if(url&&url.origin!=='https://graph.microsoft.com')throw Error()
  }
  outlookRows=calendarRows(events,first)
  outlookLoaded=stamp
  outlookStatus('Outlook · bijgewerkt om '+hhmm(new Date()))
  repaint()
 }catch{
  if(serial===outlookRequest)outlookStatus('Outlook-afspraken konden niet worden opgehaald. Controleer de verbinding en agendarechten.')
 }finally{
  if(serial===outlookRequest)outlookPending=''
 }
}

async function saveOutlookEvent(summary,description,times,transactionId){
 const access=await outlookToken()
 if(!outlookConnection?.write||!access?.write)throw Object.assign(Error(),{status:403})
 const convert=part=>({
  dateTime:part.date?part.date+'T00:00:00':part.dateTime.replace(/Z$/,''),
  timeZone:part.date?(Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'):'UTC'
 })
 const response=await fetch(outlookApi+'/events',outlookOptions(access,{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({subject:summary,body:{contentType:'text',content:description},
   start:convert(times.start),end:convert(times.end),isAllDay:!!times.start.date,transactionId})
 }))
 if(!response.ok){
  if(response.status===401)outlookAccess=null
  throw Object.assign(Error(),{status:response.status})
 }
}

async function createOutlookEvent(form,summary,description,times){
 const signature=JSON.stringify({provider:'outlook',summary,description,times})
 if(eventDraft?.signature!==signature)eventDraft={signature,id:crypto.randomUUID()}
 const submit=form.querySelector('button[type="submit"]')
 const provider=form.elements.provider
 eventSaving=true
 submit.disabled=provider.disabled=true
 newEventStatus.textContent='Opslaan in Outlook Agenda…'
 try{
  await saveOutlookEvent(summary,description,times,eventDraft.id)
  eventDraft=null
  newEventDialog.close()
  notice('Afspraak opgeslagen in Outlook Agenda.')
  outlookRequest++
  outlookPending=''
  syncOutlook(true)
 }catch(error){
  newEventStatus.textContent=error.status===403?'Outlook geeft geen schrijfrecht. Verbind opnieuw met het vinkje voor afspraken toevoegen aan.'
   :error.status===401?'Outlook-toegang verlopen. Probeer opnieuw om de toegang te vernieuwen.'
   :'Opslaan kon niet worden bevestigd. Tik opnieuw op Opslaan om dezelfde afspraak te proberen.'
 }finally{eventSaving=false;submit.disabled=provider.disabled=false}
}
