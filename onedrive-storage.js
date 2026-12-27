const oneDriveSessionKey='dashboard.onedrive.session.v1'
const oneDriveAttemptKey='dashboard.onedrive.attempt.v1'
const graphDrive='https://graph.microsoft.com/v1.0/me/drive'
let oneDriveAccess=null,oneDriveRefresh=null,oneDriveSyncPaused=false

function oneDriveSession(){
 try{return localStorage.getItem(oneDriveSessionKey)||''}catch{return ''}
}

function prepareOneDrive(){
 oneDriveDisconnect.hidden=!oneDriveSession()
 if(!oneDriveStatus.textContent)oneDriveStatus.textContent=oneDriveSession()?'OneDrive gekoppeld.':'Nog niet verbonden.'
}

async function connectOneDrive(){
 if(oneDriveConnect.disabled)return
 if(config?.cloud&&!oneDriveSession()&&!confirm('OneDrive gebruiken voor synchronisatie en herstelkopieën? Google Drive-synchronisatie pauzeert zolang OneDrive gekoppeld is.'))return
 oneDriveConnect.disabled=true
 try{
  const {url,csrf}=await persistentGoogleRequest('start',{provider:'onedrive'})
  const consent=new URL(url)
  if(consent.origin!=='https://login.microsoftonline.com'||typeof csrf!=='string'||!csrf)throw Error()
  sessionStorage.setItem(oneDriveAttemptKey,JSON.stringify({csrf,created:Date.now()}))
  location.assign(consent.href)
 }catch{oneDriveStatus.textContent='Verbinden lukt niet. Controleer of de nieuwste Cloudflare Worker actief is.'}
 finally{oneDriveConnect.disabled=false}
}

function disconnectOneDrive(){
 if(cloudRunning||addressSyncRunning){oneDriveStatus.textContent='Wacht tot de synchronisatie klaar is.';return}
 try{localStorage.removeItem(oneDriveSessionKey)}
 catch{oneDriveStatus.textContent='Loskoppelen mislukt.';return}
 oneDriveAccess=null
 oneDriveSyncPaused=false
 addressSyncPaused=false
 oneDriveStatus.textContent='OneDrive is losgekoppeld van dit apparaat.'
 prepareOneDrive()
}

function receiveOneDrive(){
 const url=new URL(location.href),params=new URLSearchParams(url.hash.slice(1))
 let attempt
 try{attempt=JSON.parse(sessionStorage.getItem(oneDriveAttemptKey))}catch{return false}
 if(!attempt?.csrf||params.get('oauth_state')!==attempt.csrf)return false
 url.hash=''
 history.replaceState(history.state,'',url)
 sessionStorage.removeItem(oneDriveAttemptKey)
 const session=params.get('oauth_session')
 if(params.get('oauth_provider')!=='onedrive'||!session||session.length>16000||Math.abs(Date.now()-attempt.created)>600000){
  oneDriveStatus.textContent='OneDrive-verbinding niet voltooid. Probeer opnieuw in Instellingen.'
  return true
 }
 try{localStorage.setItem(oneDriveSessionKey,session)}
 catch{oneDriveStatus.textContent='De OneDrive-verbinding kon niet worden opgeslagen.';return true}
 oneDriveAccess=null
 oneDriveSyncPaused=false
 addressSyncPaused=false
 oneDriveStatus.textContent='OneDrive gekoppeld. Sluit Instellingen om te synchroniseren.'
 prepareOneDrive()
 return true
}

function oneDriveToken(){
 const session=oneDriveSession()
 if(!session)return Promise.resolve(null)
 if(oneDriveAccess?.session===session&&oneDriveAccess.until>Date.now())return Promise.resolve(oneDriveAccess)
 if(oneDriveRefresh)return oneDriveRefresh
 oneDriveRefresh=(async()=>{
  try{
   const result=await persistentGoogleRequest('token',{session})
   if(oneDriveSession()!==session)return null
   const scopes=String(result.scope||'').toLowerCase().split(/\s+/).map(item=>item.split('/').pop())
   if(result.provider!=='onedrive'||!result.access_token||!scopes.includes('files.readwrite.appfolder'))throw Error()
   const rotated=result.session||session
   if(result.session)localStorage.setItem(oneDriveSessionKey,rotated)
   oneDriveAccess={session:rotated,token:result.access_token,until:Date.now()+Math.max(1,(Number(result.expires_in)||3600)-60)*1000}
   return oneDriveAccess
  }catch(error){
   if(oneDriveSession()===session)oneDriveStatus.textContent=error.status===401?'OneDrive-toegang verlopen. Verbind opnieuw.':'OneDrive is tijdelijk niet bereikbaar.'
   return null
  }finally{oneDriveRefresh=null}
 })()
 return oneDriveRefresh
}

function oneDriveFiles(access){
 const item=id=>'/items/'+encodeURIComponent(id)
 const active=()=>oneDriveSession()===access.session
 async function request(path,options={},allowMissing=false){
  if(!active())throw Error('session')
  const url=new URL(path.startsWith('https:')?path:graphDrive+path)
  if(url.origin!=='https://graph.microsoft.com'||!url.pathname.startsWith('/v1.0/'))throw Error('url')
  const response=await fetch(url,{...options,headers:{Authorization:'Bearer '+access.token,...options.headers},
   credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)})
  if(!active())throw Error('session')
  if(response.status===401&&oneDriveAccess===access)oneDriveAccess=null
  if(allowMissing&&response.status===404)return null
  if(!response.ok)throw Object.assign(Error('OneDrive'),{status:response.status})
  return response.json()
 }
 async function rootId(){
  if(!access.rootId)access.rootId=(await request('/special/approot?$select=id')).id
  return access.rootId
 }
 const metadata=file=>({id:file.id,version:file.eTag,modifiedTime:file.lastModifiedDateTime,size:file.size,name:file.name})
 return {
  name:'OneDrive',active,
  async find(name){
   const file=await request(item(await rootId())+':/'+encodeURIComponent(name),{},true)
   return file?metadata(file):null
  },
  async list(prefix){
   let path=item(await rootId())+'/children?$select=id,name,lastModifiedDateTime,size,eTag'
   const matches=[]
   while(path){
    const data=await request(path)
    matches.push(...(data.value||[]).filter(file=>file.name?.startsWith(prefix)).map(metadata))
    path=data['@odata.nextLink']
   }
   return matches.sort((a,b)=>String(b.modifiedTime).localeCompare(String(a.modifiedTime)))
  },
  async read(id){
   const file=await request(item(id)+'?$select=id,@microsoft.graph.downloadUrl,parentReference')
   const download=new URL(file['@microsoft.graph.downloadUrl'])
   if(download.protocol!=='https:'||file.parentReference?.id!==await rootId()||!active())throw Error('file')
   const response=await fetch(download,{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(20000)})
   if(!response.ok||!active())throw Error('download')
   return response.json()
  },
  async write(name,data,file){
   const path=file?item(file.id)+'/content':item(await rootId())+':/'+encodeURIComponent(name)+':/content?@microsoft.graph.conflictBehavior=fail'
   const headers={'Content-Type':'application/json'}
   if(file?.version)headers['If-Match']=file.version
   return metadata(await request(path,{method:'PUT',headers,body:JSON.stringify(data)}))
  }
 }
}
