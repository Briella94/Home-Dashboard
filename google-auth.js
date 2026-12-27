const persistentGoogleURL='https://home-dashboard-auth.nathaliefijan.workers.dev'
const persistentGoogleKey='dashboard.google.session.v2'
const persistentGoogleStateKey='dashboard.google.state.v2'
let persistentGoogleRefresh=null,persistentLastRefresh=0
function persistentSession(){
 try{return localStorage.getItem(persistentGoogleKey)||''}catch{return ''}
}
function forgetPersistentSession(){
 try{localStorage.removeItem(persistentGoogleKey)}catch{}
}
async function persistentGoogleRequest(action,body){
 const response=await fetch(persistentGoogleURL+'/auth/'+action,{method:'POST',
  headers:{'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'omit',
  cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!response.ok)throw Object.assign(Error('Google-koppeling niet bereikbaar'),{status:response.status})
 return response.json()
}
async function connectPersistentGoogle(){
 if(outlookConnection)return
 if(dirty()){googleStatus('Sla de gewijzigde profielen en tags eerst op.');return}
 if(connectBtn.disabled)return
 const draft={calendar:calendarField.value.trim(),categories:useLabels.checked,
  cloud:useDrive.checked,write:useAgendaWrite.checked,calendarList:true}
 if(draft.calendar&&!/^[^\s/:@]+@[^\s/:@]+$/.test(draft.calendar)){
  googleStatus('Kies een geldige Google-agenda of gebruik de primaire agenda.');return
 }
 connectBtn.disabled=true
 googleStatus('Google-verbinding starten…')
 try{
  const {url,csrf}=await persistentGoogleRequest('start',{provider:'google',...draft})
  const consent=new URL(url)
  if(consent.origin!=='https://accounts.google.com'||typeof csrf!=='string'||!csrf)throw Error()
  sessionStorage.setItem(persistentGoogleStateKey,JSON.stringify({csrf,draft,created:Date.now()}))
  location.assign(consent.href)
 }catch{googleStatus('Verbinden met Google lukt tijdelijk niet. Probeer het opnieuw.')}
 finally{connectBtn.disabled=false}
}
function receivePersistentGoogle(){
 const url=new URL(location.href), params=new URLSearchParams(url.hash.slice(1))
 if(!params.has('oauth_provider')&&!params.has('oauth_error'))return
 url.hash=''
 history.replaceState(history.state,'',url)
 let attempt
 try{
  attempt=JSON.parse(sessionStorage.getItem(persistentGoogleStateKey))
  sessionStorage.removeItem(persistentGoogleStateKey)
 }catch{return}
 if(!attempt?.csrf||params.get('oauth_state')!==attempt.csrf||Math.abs(Date.now()-attempt.created)>600000)return
 const session=params.get('oauth_session')
 if(outlookConnection)return
 if(params.get('oauth_provider')!=='google'||!session||session.length>16000){
  googleStatus('Google-verbinding niet voltooid. Probeer opnieuw in Instellingen.')
  return
 }
 try{
  localStorage.setItem(persistentGoogleKey,session)
  localStorage.setItem(configKey,JSON.stringify(attempt.draft))
 }catch{forgetPersistentSession();googleStatus('Opslaan van de Google-verbinding is niet gelukt.');return}
 clearAccess(false)
 config=attempt.draft
 refreshPersistentGoogle()
}
function refreshPersistentGoogle(){
 if(persistentGoogleRefresh)return persistentGoogleRefresh
 const session=persistentSession(),attempt=loginNo
 if(!config||!session)return Promise.resolve(false)
 persistentGoogleRefresh=(async()=>{
  try{
   const result=await persistentGoogleRequest('token',{session})
   if(attempt!==loginNo||session!==persistentSession())return false
   if(result.provider!=='google'||!result.access_token||!hasCalendarScope(result.scope))throw Error('Ongeldige sessie')
   if(result.session)try{localStorage.setItem(persistentGoogleKey,result.session)}catch{}
   persistentLastRefresh=Date.now()
   installGoogleAccess(result)
   return true
  }catch(error){
   if(attempt!==loginNo||session!==persistentSession())return false
   if(error.status===401){
    forgetPersistentSession()
    expireAccess()
   }else{
    clearTimeout(expiryTimer)
    expiryTimer=setTimeout(expireAccess,60000)
    googleStatus('Google tijdelijk niet bereikbaar. De app probeert het opnieuw.')
   }
   return false
  }finally{persistentGoogleRefresh=null}
 })()
 return persistentGoogleRefresh
}
