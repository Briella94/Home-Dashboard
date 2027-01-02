const driveScope='https://www.googleapis.com/auth/drive.appdata'
const syncBase='thuis.cloud.base'
const addressSyncStateKey='thuis.addressbook.sync.v1'
const addressSyncBackupKey='thuis.addressbook.sync-backup.v1'
pruneMeals()
let cloudDone=Promise.resolve()
let driveOn=false,cloudRunning=false,cloudTimer,cloudAgain=false
function cloudMessage(t){
 if(oneDriveSession()){if(t)oneDriveStatus.textContent=t}
 else cloudStatus.textContent=t
 cloudHint.textContent=t
 cloudHint.hidden=!t
 updateSyncStrip()
}
function automaticCloudSyncKey(){
 return 'dashboard.autosync.'+(outlookConnection?'onedrive':'google')
}
function automaticCloudSyncEnabled(){
 try{return localStorage.getItem(automaticCloudSyncKey())!=='off'}catch{return true}
}
function prepareStorageOptions(){
 oneDrivePanel.hidden=!config&&!outlookConnection
 oneDriveControls.hidden=!outlookConnection
 storageHeading.textContent=(outlookConnection?'OneDrive':'Google Drive')+' en herstelkopieën'
 autoCloudSync.checked=automaticCloudSyncEnabled()
}
function saveAutomaticCloudSync(checkbox){
 try{
  if(checkbox.checked)localStorage.removeItem(automaticCloudSyncKey())
  else localStorage.setItem(automaticCloudSyncKey(),'off')
 }catch{checkbox.checked=automaticCloudSyncEnabled();notice('Opslaan mislukt.');return}
 if(checkbox.checked){
  oneDriveSyncPaused=false
  addressSyncPaused=false
  scheduleCloud();scheduleAddressSync()
 }else{
  clearTimeout(cloudTimer);clearTimeout(addressSyncTimer)
 }
}
function scheduleCloud(){
 if(!automaticCloudSyncEnabled()||(!driveOn&&!oneDriveSession()))return
 clearTimeout(cloudTimer)
 cloudTimer=setTimeout(syncCloud,500)
}
function sharedKey(k){
 return k===generalTasksKey||k.startsWith('thuis.cancelCare.v1.')||k===driveStorage||k===bookKey||k===addressKey||k===holidayKey||k===zoneKey||k===weatherKey||k===namesKey||k===partnerKey||k===careDefaultsKey||/^thuis\.(menu|oppas)\.v1\.\d{4}-\d\d-\d\d$/.test(k)||/^thuis\.(category\.|titles\.v1\.|sickEvents\.v1\.).+/.test(k)
}
function localData(includeGoogle=true){
 const data={calendar:includeGoogle?config?.calendar||'':'',categories:includeGoogle&&!!config?.categories}
 for(let i=0;i<localStorage.length;i++){
  const k=localStorage.key(i)
  if(k!==addressKey&&sharedKey(k))data[k]=k===driveStorage?sharedDrives(localStorage.getItem(k)):localStorage.getItem(k)
 }
 if(!data[namesKey])data[namesKey]=JSON.stringify({names:people.map(p=>p[0]),colors:profileColors,activityColors,sharedRide,sharedPattern,profilePatterns,extras,work,daycare,childProfiles,...profileOptions()})
 return retainedData(data)
}
function checkData(d){
 if(typeof d?.calendar!=='string'||(d.calendar&&!/^[^\s/:@]+@[^\s/:@]+$/.test(d.calendar))||typeof d.categories!=='boolean')throw Error()
 for(const [k,v] of Object.entries(d)){
  if(k==='calendar'||k==='categories')continue
  if(!sharedKey(k)||typeof v!=='string')throw Error()
  if(k===driveStorage){sharedDrives(v);continue}
  if(k===partnerKey)continue
  const p=JSON.parse(v)
  if(!p||typeof p!=='object')throw Error()
  if(k===generalTasksKey&&!validGeneralTasks(p))throw Error()
  if(k.startsWith('thuis.cancelCare.v1.')&&Object.values(p).some(ids=>!Array.isArray(ids)||ids.some(id=>typeof id!=='string')))throw Error()
  if(k.startsWith('thuis.sickEvents.v1.')&&Object.entries(p).some(([id,value])=>!id.startsWith('id:')||value!==true))throw Error()
  if(k.startsWith('thuis.oppas.')){
   const time=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t)
   for(const a of ['work','stand','food','partner'])if(!Array.isArray(p[a])||p[a].length!==(a==='partner'?1:2)||!p[a].every(time))throw Error()
   if(!p.show||!Array.isArray(p.meetings)||p.meetings.some(m=>!time(m.a)||!time(m.b)||typeof m.title!=='string')||validateCare(p))throw Error()
  }
 }
 const p=JSON.parse(d[namesKey])
 if(nameError(p.names))throw Error()
 return p
}
function installData(d,includeGoogle=true){
 const p=checkData(d)
 const previous=localData(includeGoogle)
 function write(data,other){
  for(const k of Object.keys(other))if(k!==addressKey&&sharedKey(k)&&!(k in data))localStorage.removeItem(k)
  for(const [k,v] of Object.entries(data))if(k!==addressKey&&sharedKey(k))localStorage.setItem(k,v)
  if(includeGoogle&&config)localStorage.setItem(configKey,JSON.stringify({...config,calendar:data.calendar,categories:data.categories}))
 }
 try{write(d,previous)}catch(err){write(previous,d);throw err}
 if(previous[driveStorage]!==d[driveStorage])applyDriveConfig(d[driveStorage]?JSON.parse(sharedDrives(d[driveStorage])):null)
 if(includeGoogle&&config){config.calendar=d.calendar;config.categories=d.categories}
 useNames(p.names)
 sharedRide=rideSetting(p.sharedRide)
 sharedPattern=safePattern(p.sharedPattern)
 profilePatterns=p.names.map((_,i)=>cleanPatterns(p.profilePatterns?.[i]))
 activityColors=p.names.map((_,i)=>activityPaletteValues(p.activityColors?.[i]))
 profileColors=p.names.map((_,i)=>hexColor(p.colors?.[i])?p.colors[i]:null)
 childProfiles=p.names.map((_,i)=>p.childProfiles?.[i]===true)
 loadProfileOptions(p)
 updateChildNavigation()
 extras=p.names.map((_,i)=>Array.isArray(p.extras?.[i])?p.extras[i].filter(t=>typeof t==='string'&&validExtra(t)):[])
 work=p.names.map((_,i)=>readWork(p.work?.[i]))
 labels.clear();labelAccess=!!config?.categories&&canReadLabels
 if(labelAccess)loadLabels()
 else if(config?.categories)labelStatus='Vink Google-categorieën aan en verbind opnieuw voor leestoegang.'
 requestNo++;loaded='';pending='';items=config?[]:demoItems;redraw()
}
function reconcile(base,local,remote){
 const result={}
 for(const k of new Set([...Object.keys(local),...Object.keys(remote),...Object.keys(base||{})])){
  let value=remote[k]
  if(local[k]!==remote[k]){
   if(!base||local[k]!==base[k]&&remote[k]!==base[k])return null
   if(remote[k]===base[k])value=local[k]
  }
  if(value!==undefined)result[k]=value
 }
 return result
}
const sameData=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>a[k]===b[k])
let restoringBackup=false
const fullBackupPrefix='home-dashboard-backup-'
const fullBackupExcluded=new Set([addressKey,syncBase,syncBase+'.onedrive',addressSyncStateKey,addressSyncStateKey+'.onedrive',addressSyncBackupKey,recipeCache,'thuis.spotify.tokens.v1','thuis.spotify.auth.v1','thuis.addressbook.recovery-backup.v1'])
const fullBackupKey=key=>(key.startsWith('thuis.')||key==='radio.receiver')&&!fullBackupExcluded.has(key)
async function fullBackupRequest(path,method='GET',body,type='application/json'){
 if(!driveOn||!token||Date.now()>=until)throw Error('login')
 const headers={Authorization:'Bearer '+token}
 if(body!=null)headers['Content-Type']=type
 const response=await fetch('https://www.googleapis.com/'+path,{method,headers,body,credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000)})
 if(!response.ok)throw Error(String(response.status))
 return response.json()
}
function googleDriveFiles(){
 const session=loginNo
 const active=()=>session===loginNo&&driveOn&&!!config&&!outlookConnection
 async function request(path,method,body,type){
  if(!active())throw Error('session')
  const result=await fullBackupRequest(path,method,body,type)
  if(!active())throw Error('session')
  return result
 }
 async function files(query){
  const search=new URLSearchParams(query)
  return (await request('drive/v3/files?'+search)).files||[]
 }
 return {
  name:'Google Drive',active,
  async find(name){
   const matches=await files({spaces:'appDataFolder',q:"trashed = false and name = '"+name+"'",fields:'files(id,version)'})
   if(matches.length>1)throw Error('multiple')
   return matches[0]
  },
  list(prefix){
   return files({spaces:'appDataFolder',q:"trashed = false and name contains '"+prefix+"'",orderBy:'modifiedTime desc',pageSize:'100',fields:'files(id,name,modifiedTime,size)'})
  },
  read(id){return request('drive/v3/files/'+encodeURIComponent(id)+'?alt=media')},
  write(name,data,file){
   const fields='id,version,name,modifiedTime'
   if(file)return request('upload/drive/v3/files/'+encodeURIComponent(file.id)+'?uploadType=media&fields='+fields,'PATCH',JSON.stringify(data))
   const boundary='dash_'+crypto.randomUUID()
   const body='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify({name,parents:['appDataFolder']})+'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify(data)+'\r\n--'+boundary+'--'
   return request('upload/drive/v3/files?uploadType=multipart&fields='+fields,'POST',body,'multipart/related; boundary='+boundary)
  }
 }
}
async function activeCloudStorage(automatic=false){
 if(automatic&&!automaticCloudSyncEnabled())return null
 let storage
 if(outlookConnection){
  const access=await oneDriveToken()
  if(access)storage=oneDriveFiles(access)
 }else if(config&&driveOn&&token&&Date.now()<until)storage=googleDriveFiles()
 if(!automatic||!storage)return storage||null
 const active=()=>automaticCloudSyncEnabled()&&storage.active()
 function guard(operation){
  return async (...args)=>{
   if(!active())throw Error('session')
   const result=await operation(...args)
   if(!active())throw Error('session')
   return result
  }
 }
 return {...storage,active,find:guard(storage.find),read:guard(storage.read),write:guard(storage.write)}
}
const backupStorageKey=(key,storage)=>fullBackupKey(key)&&(storage?.name!=='OneDrive'||key!==configKey)
async function fullBackupSnapshot(label='Handmatig',storageProvider){
 const contacts=await readAddressBook()
 if(contacts===null)throw Error('address')
 const storage={}
 for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i)
  if(backupStorageKey(key,storageProvider))storage[key]=localStorage.getItem(key)
 }
 return {format:'home-dashboard-backup',version:1,createdAt:new Date().toISOString(),label,storage,addressBook:contacts}
}
function validFullBackup(data){
 if(data?.format!=='home-dashboard-backup'||data.version!==1||typeof data.createdAt!=='string'||!data.storage||typeof data.storage!=='object'||Array.isArray(data.storage)||!validContacts(data.addressBook))return false
 const entries=Object.entries(data.storage)
 return entries.length<=2000&&entries.every(([key,value])=>fullBackupKey(key)&&typeof value==='string'&&value.length<=2_000_000)
}
async function uploadFullBackup(snapshot,storage){
 if(!validFullBackup(snapshot))throw Error('backup')
 const name=fullBackupPrefix+snapshot.createdAt.replaceAll(':','-')+'-'+crypto.randomUUID()+'.json'
 return storage.write(name,snapshot)
}
async function createFullBackup(label='Handmatig',quiet=false){
 const status=document.getElementById('fullBackupStatus')
 const storage=await activeCloudStorage()
 if(!storage){if(!quiet)status.textContent='Verbind eerst met OneDrive of Google Drive.';throw Error('login')}
 if(!quiet)status.textContent='Herstelkopie maken…'
 try{
  const snapshot=await fullBackupSnapshot(label,storage)
  await uploadFullBackup(snapshot,storage)
  if(!quiet)status.textContent='Volledige herstelkopie gemaakt om '+hhmm(new Date())+'.'
  return snapshot
 }catch(error){
  if(!quiet)status.textContent=error.message==='address'?'Zet eerst het oude adresboek om.':'Herstelkopie maken is niet gelukt. Verbind opnieuw en probeer het nogmaals.'
  throw error
 }
}
async function showFullBackups(){
 const status=document.getElementById('fullBackupStatus')
 const storage=await activeCloudStorage()
 if(!storage){status.textContent='Verbind eerst met OneDrive of Google Drive.';return}
 status.textContent='Herstelkopieën laden…'
 try{
  const files=await storage.list(fullBackupPrefix)
  fullBackupList.replaceChildren()
  for(const file of files){
   const button=document.createElement('button'),date=document.createElement('strong'),size=document.createElement('small')
   button.type='button';button.className='border'
   date.textContent=new Date(file.modifiedTime).toLocaleString('nl-NL',{dateStyle:'medium',timeStyle:'short'})
   size.textContent=Math.max(1,Math.round(Number(file.size||0)/1024))+' kB'
   button.append(date,size);button.onclick=()=>restoreFullBackup(file.id,date.textContent,storage.name)
   fullBackupList.append(button)
  }
  if(!files.length)fullBackupList.innerHTML='<p>Er zijn nog geen volledige herstelkopieën.</p>'
  fullBackupDialogStatus.textContent='';fullBackupDialog.showModal();status.textContent=''
 }catch{status.textContent='Herstelkopieën laden is niet gelukt. Verbind opnieuw en probeer het nogmaals.'}
}
async function applyFullBackup(snapshot,storage){
 if(!validFullBackup(snapshot))throw Error('backup')
 const remove=[]
 for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(backupStorageKey(key,storage))remove.push(key)}
 remove.forEach(key=>localStorage.removeItem(key))
 for(const [key,value] of Object.entries(snapshot.storage))if(backupStorageKey(key,storage))localStorage.setItem(key,value)
 await writeAddressBook(snapshot.addressBook.map(normalizeContact))
 localStorage.removeItem(syncBase)
 localStorage.removeItem(addressSyncStateKey)
 localStorage.removeItem(syncBase+'.onedrive')
 localStorage.removeItem(addressSyncStateKey+'.onedrive')
}
async function restoreFullBackup(id,label,provider){
 const storage=await activeCloudStorage()
 if(!storage||storage.name!==provider){fullBackupDialogStatus.textContent='Open de herstelkopieën opnieuw.';return}
 if(cloudRunning||addressSyncRunning||restoringBackup){fullBackupDialogStatus.textContent='Wacht tot de synchronisatie klaar is.';return}
 if(!confirm('Alle huidige dashboardgegevens vervangen door de herstelkopie van '+label+'? Eerst wordt automatisch een nieuwe veiligheidskopie gemaakt.'))return
 restoringBackup=true
 fullBackupDialogStatus.textContent='Veiligheidskopie maken…'
 let current
 try{
  current=await fullBackupSnapshot('Automatisch voor herstel',storage)
  await uploadFullBackup(current,storage)
  fullBackupDialogStatus.textContent='Herstelkopie terugzetten…'
  const snapshot=await storage.read(id)
  if(!validFullBackup(snapshot))throw Error('backup')
  driveOn=false;clearTimeout(cloudTimer)
  try{await applyFullBackup(snapshot,storage)}catch(error){await applyFullBackup(current,storage);throw error}
  fullBackupDialog.close()
  alert('Alle dashboardgegevens zijn teruggezet. Het dashboard wordt opnieuw geladen.')
  location.reload()
 }catch{fullBackupDialogStatus.textContent='Terugzetten is niet gelukt. De huidige gegevens zijn behouden.'}
 finally{restoringBackup=false}
}
async function recoverAddressBook(){
 const status=document.getElementById('addressRecoveryStatus')
 if(!driveOn||!token||Date.now()>=until){status.textContent='Verbind eerst opnieuw met Google en probeer het daarna nogmaals.';return}
 if(!confirm('Recente Drive-versies controleren? Om oude inhoud te kunnen lezen kunnen maximaal acht kleine versies permanent worden bewaard in je Google Drive-opslag.'))return
 status.textContent='Herstelkopieën zoeken…'
 const request=async(path,method='GET',body)=>{
  const headers={Authorization:'Bearer '+token}
  if(body)headers['Content-Type']='application/json'
  const response=await fetch('https://www.googleapis.com/'+path,{method,headers,body:body&&JSON.stringify(body),credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(20000)})
  if(!response.ok)throw Error(String(response.status))
  return response.json()
 }
 const candidate=(data,modifiedTime)=>{
  try{
   const contacts=JSON.parse(data?.[addressKey]||'null')
   return validContacts(contacts)&&contacts.length?{contacts:contacts.map(normalizeContact),modifiedTime}:null
  }catch{return null}
 }
 try{
  const query=new URLSearchParams({spaces:'appDataFolder',q:"trashed = false and name = 'home-dashboard-v1.json'",fields:'files(id,modifiedTime)'})
  const files=(await request('drive/v3/files?'+query)).files||[]
  if(files.length!==1){status.textContent='Het synchronisatiebestand kon niet eenduidig worden gevonden.';return}
  const file=files[0],found=[]
  const current=candidate(await request('drive/v3/files/'+encodeURIComponent(file.id)+'?alt=media'),file.modifiedTime)
  if(current)found.push(current)
  const fields=encodeURIComponent('revisions(id,modifiedTime,keepForever),nextPageToken')
  const listed=(await request('drive/v3/files/'+encodeURIComponent(file.id)+'/revisions?pageSize=1000&fields='+fields)).revisions||[]
  const sorted=listed.slice().sort((a,b)=>String(b.modifiedTime).localeCompare(String(a.modifiedTime)))
  const recent=sorted.filter(revision=>Date.now()-Date.parse(revision.modifiedTime)<48*60*60*1000).slice(0,8)
  const revisions=recent.length?recent:sorted.slice(0,8)
  for(const revision of revisions){
   let data
   try{data=await request('drive/v3/files/'+encodeURIComponent(file.id)+'/revisions/'+encodeURIComponent(revision.id)+'?alt=media')}
   catch{
    try{
     await request('drive/v3/files/'+encodeURIComponent(file.id)+'/revisions/'+encodeURIComponent(revision.id)+'?fields=id%2CkeepForever','PATCH',{keepForever:true})
     data=await request('drive/v3/files/'+encodeURIComponent(file.id)+'/revisions/'+encodeURIComponent(revision.id)+'?alt=media')
    }catch{continue}
   }
   const copy=candidate(data,revision.modifiedTime)
   if(copy&&!found.some(item=>JSON.stringify(item.contacts)===JSON.stringify(copy.contacts)))found.push(copy)
  }
  if(!found.length){status.textContent='In de beschikbare Drive-versies is geen gevuld adresboek gevonden.';return}
  found.sort((a,b)=>b.contacts.length-a.contacts.length||String(b.modifiedTime).localeCompare(String(a.modifiedTime)))
  const best=found[0],when=best.modifiedTime?new Date(best.modifiedTime).toLocaleString('nl-NL'):'onbekende datum'
  if(!confirm('Herstel '+best.contacts.length+' contacten uit de versie van '+when+'? De huidige lokale versie wordt eerst als versleutelde reservekopie bewaard.')){status.textContent='Herstelkopie gevonden, maar nog niet teruggezet.';return}
  const saved=storedAddressBook()
  if(saved)localStorage.setItem('thuis.addressbook.recovery-backup.v1',JSON.stringify({savedAt:new Date().toISOString(),book:saved}))
  await writeAddressBook(best.contacts)
  localStorage.removeItem(addressSyncStateKey);scheduleAddressSync()
  status.textContent=best.contacts.length+' contacten zijn hersteld.'
  if(!dashboard.hidden&&!isHome&&extraTab==='address')renderAddressBook()
 }catch{status.textContent='Zoeken is niet gelukt. Verbind opnieuw met Google en probeer het nogmaals.'}
}
const addressSyncFile='home-dashboard-addressbook-v1.json'
let addressSyncRunning=false,addressSyncAgain=false,addressSyncTimer,addressSyncPaused=false
const normalizedAddressContacts=contacts=>contacts.map(normalizeContact).sort(compareContacts)
async function addressContactsHash(contacts){
 const bytes=new TextEncoder().encode(JSON.stringify(contacts))
 return bytesTo64(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)))
}
// Older sync baselines predate companyCategory. Only an implicit default
// is equivalent to that legacy form; explicit Winkel/Zorg changes are real.
async function addressMatchesBase(contacts,hash,state){
 if(hash===state.hash)return true
 if(state.hashSchema===2||contacts.some(contact=>contact.companyCategory&&contact.companyCategory!=='company'))return false
 const legacy=contacts.map(contact=>{
  const copy={...contact}
  if(copy.companyCategory==='company')delete copy.companyCategory
  return copy
 })
 return await addressContactsHash(legacy)===state.hash
}
function addressCloudData(contacts){return {format:'home-dashboard-addressbook',version:1,updatedAt:new Date().toISOString(),contacts}}
function validAddressCloud(data){return data?.format==='home-dashboard-addressbook'&&data.version===1&&typeof data.updatedAt==='string'&&validContacts(data.contacts)}
const storageStateKey=(key,storage)=>storage.name==='OneDrive'?key+'.onedrive':key
function addressSyncState(storage){try{return JSON.parse(localStorage.getItem(storageStateKey(addressSyncStateKey,storage))||'null')}catch{return null}}
function saveAddressSyncState(storage,file,hash){localStorage.setItem(storageStateKey(addressSyncStateKey,storage),JSON.stringify({id:file.id,version:file.version,hash,hashSchema:2}))}
function scheduleAddressSync(){
 if(!automaticCloudSyncEnabled()||(!driveOn&&!oneDriveSession())||addressSyncPaused)return
 clearTimeout(addressSyncTimer);addressSyncTimer=setTimeout(syncAddressBook,500)
}
async function uploadAddressCloud(storage,meta,contacts){
 const current=await storage.find(addressSyncFile)
 if(current?.id!==meta?.id||String(current?.version)!==String(meta?.version)){addressSyncAgain=true;return null}
 return storage.write(addressSyncFile,addressCloudData(contacts),meta)
}
async function installAddressCloud(storage,file,contacts,hash){
 const saved=storedAddressBook()
 if(saved)localStorage.setItem(addressSyncBackupKey,JSON.stringify({savedAt:new Date().toISOString(),book:saved}))
 await writeAddressBook(contacts)
 saveAddressSyncState(storage,file,hash)
 if(!dashboard.hidden&&!isHome&&extraTab==='address')renderAddressBook()
 notice('Adresboek bijgewerkt')
}
async function chooseAddressVersion(storage,meta,local,localHash,remote,remoteHash){
 if(document.hidden||busy()){cloudMessage('Sluit het bewerkscherm om het adresboek te synchroniseren.');return}
 if(confirm('Het adresboek is op twee apparaten gewijzigd. Wil je de versie uit '+storage.name+' gebruiken?'))return installAddressCloud(storage,meta,remote,remoteHash)
 if(confirm('Wil je in plaats daarvan het adresboek van dit apparaat in '+storage.name+' bewaren?')){
  const saved=await uploadAddressCloud(storage,meta,local)
  if(saved)saveAddressSyncState(storage,saved,localHash)
  return
 }
 addressSyncPaused=true
 cloudMessage('Adresboeksynchronisatie gepauzeerd. Verbind opnieuw om een versie te kiezen.')
}
async function syncAddressBook(){
 if(!automaticCloudSyncEnabled()||restoringBackup||oneDriveSyncPaused||addressSyncPaused||(!driveOn&&!oneDriveSession()))return
 if(addressSyncRunning){addressSyncAgain=true;return}
 addressSyncRunning=true
 try{
  const storage=await activeCloudStorage(true)
  if(!storage)return
  const localVersion=localStorage.getItem(addressKey)
  const savedContacts=await readAddressBook()
  if(savedContacts===null)return
  const local=normalizedAddressContacts(savedContacts)
  const localHash=await addressContactsHash(local),state=addressSyncState(storage),meta=await storage.find(addressSyncFile)
  const stillLocal=()=>{
   if(!storage.active())return false
   if(localStorage.getItem(addressKey)!==localVersion){addressSyncAgain=true;return false}
   return true
  }
  if(!stillLocal())return
  const uploadLocal=async()=>{
   if(!stillLocal())return
   const saved=await uploadAddressCloud(storage,meta,local)
   if(saved)saveAddressSyncState(storage,saved,localHash)
  }
  if(!meta)return await uploadLocal()
  const known=state?.id===meta.id&&typeof state.hash==='string'
  const localMatches=known&&await addressMatchesBase(local,localHash,state)
  // A file version is only a read optimization, not evidence of changed contents.
  // Read the cloud copy before every local write, and once for legacy baselines.
  if(known&&state.hashSchema===2&&localMatches&&meta.version!=null&&String(meta.version)===String(state.version))return
  const remoteData=await storage.read(meta.id)
  if(!validAddressCloud(remoteData))throw Error('invalid')
  const remote=normalizedAddressContacts(remoteData.contacts),remoteHash=await addressContactsHash(remote)
  if(!stillLocal())return
  if(localHash===remoteHash){saveAddressSyncState(storage,meta,localHash);return}
  const remoteMatches=known&&await addressMatchesBase(remote,remoteHash,state)
  if(!stillLocal())return
  if(remoteMatches)return await uploadLocal()
  const installRemote=async()=>{
   if(!stillLocal())return
   if(document.hidden||busy()){cloudMessage('Sluit het bewerkscherm om het adresboek te synchroniseren.');return}
   await installAddressCloud(storage,meta,remote,remoteHash)
  }
  if(!known){
   if(!local.length&&remote.length)return await installRemote()
   if(local.length&&!remote.length)return await uploadLocal()
   return await chooseAddressVersion(storage,meta,local,localHash,remote,remoteHash)
  }
  if(localMatches){
   if(!remote.length&&local.length)return await chooseAddressVersion(storage,meta,local,localHash,remote,remoteHash)
   return await installRemote()
  }
  return await chooseAddressVersion(storage,meta,local,localHash,remote,remoteHash)
 }catch{
  if(driveOn||oneDriveSession())cloudMessage('Adresboek synchroniseren is niet gelukt. Je lokale contacten blijven bewaard.')
 }finally{
  addressSyncRunning=false
  if(addressSyncAgain){addressSyncAgain=false;scheduleAddressSync()}
 }
}
async function syncCloud(){
 if(!automaticCloudSyncEnabled()||restoringBackup||oneDriveSyncPaused||(!driveOn&&!oneDriveSession()))return
 if(cloudRunning){cloudAgain=true;return}
 cloudRunning=true
 let finishCloud
 cloudDone=new Promise(resolve=>{finishCloud=resolve})
 let storage
 try{
  storage=await activeCloudStorage(true)
  if(!storage)return
  const pause=()=>{if(storage.name==='Google Drive')driveOn=false;else oneDriveSyncPaused=true;cloudMessage('Synchronisatie gepauzeerd. Verbind opnieuw om te hervatten.')}
  const includeGoogle=storage.name==='Google Drive'
  const stateKey=storageStateKey(syncBase,storage)
  const file='home-dashboard-v1.json'
  const meta=await storage.find(file)
  const last=JSON.parse(localStorage.getItem(stateKey)||'null')
  const known=meta&&last?.id===meta.id
  const remote=!meta?null:known&&last.version===meta.version?last.data:await storage.read(meta.id)
  if(remote)checkData(remote)
  const local=localData(includeGoogle)
  checkData(local)
  let data=remote?reconcile(known?retainedData(last.data):null,local,retainedData(remote)):local
  if(!meta||!data){
   if(document.hidden||busy()){cloudMessage('Sluit het bewerkscherm om te synchroniseren.');return}
   if(!meta){
    if(!confirm('Er zijn geen dashboardinstellingen gevonden. Alle lokale instellingen, gerechten, aangepaste titels, oppasnotities, autoroutes en TomTom-sleutel opslaan via '+storage.name+'?'))return pause()
   }else if(confirm('Er zijn verschillende versies. Wil je de instellingen uit '+storage.name+' gebruiken? Dit vervangt alle lokale dashboardgegevens op dit apparaat.')){
    data=retainedData(remote)
   }else if(confirm('Wil je de instellingen in '+storage.name+' vervangen door die van dit apparaat, inclusief autoroutes en TomTom-sleutel? Annuleren pauzeert de synchronisatie.')){
    data=local
   }else return pause()
  }
  // On first pairing, a device may have no routes or only a blank key.
  if(remote&&(!known||!last.data[driveStorage])){
   const other=data===local?remote:local
   if(!data[driveStorage]&&other[driveStorage])data={...data,[driveStorage]:other[driveStorage]}
   const source=JSON.parse(other[driveStorage]||'null')
   const rides=JSON.parse(data[driveStorage]||'null')
   if(rides&&!rides.tomKey&&source?.tomKey)data={...data,[driveStorage]:sharedDrives(JSON.stringify({...rides,tomKey:source.tomKey}))}
  }
  if(remote&&!known&&data[driveStorage]&&data[driveStorage]!==remote[driveStorage]&&data!==local){
   if(document.hidden||busy())return
   if(!confirm('Ook je lokale autoroutes of TomTom-sleutel toevoegen aan '+storage.name+'? Annuleren pauzeert de synchronisatie.'))return pause()
  }
  const changed=!sameData(local,data)
  if(changed&&(document.hidden||busy())){cloudMessage('Nieuwe instellingen beschikbaar na het sluiten van het bewerkscherm.');return}
  let saved=meta
  if(!remote||!sameData(data,remote)){
   const current=await storage.find(file)
   if(current?.id!==meta?.id||current?.version!==meta?.version){cloudAgain=true;return}
   if(!sameData(local,localData(includeGoogle))){cloudAgain=true;return}
   saved=await storage.write(file,data,meta)
  }
  if(!storage.active())return
  if(changed&&(!sameData(local,localData(includeGoogle))||busy())){cloudAgain=true;return}
  if(changed)installData(data,includeGoogle)
  localStorage.setItem(stateKey,JSON.stringify({id:saved.id,version:saved.version,data}))
  cloudMessage('')
  const status=includeGoogle?cloudStatus:oneDriveStatus
  status.textContent='Gesynchroniseerd om '+hhmm(new Date())
 }catch{
  if(storage?.active())cloudMessage('Synchronisatie mislukt. Controleer je verbinding en toestemming. Je lokale gegevens blijven bewaard.')
 }finally{
  cloudRunning=false
  finishCloud()
  if(cloudAgain){cloudAgain=false;scheduleCloud()}
 }
}
setInterval(syncCloud,60000)
setInterval(syncAddressBook,60000)

