function resumeDashboard(){if(!document.hidden){checkDay();if(isHome){renderWeather();refreshEnergyCard()}if(token)refreshCleaningAccess();syncCloud();syncAddressBook();resumeSync();checkUpdate()}}
tick();setInterval(()=>{tick();checkDay()},10000)
setInterval(()=>{resumeSync();checkUpdate()},300000)
if(config)googleStatus(statusText)
document.addEventListener('visibilitychange',resumeDashboard)
window.addEventListener('online',resumeDashboard)
window.addEventListener('pageshow',event=>{if(event.persisted&&isHome)refreshEnergyCard()})
function saveCurrentView(){
 try{
  sessionStorage.setItem(viewStorageKey,JSON.stringify({
   offset,day:key(offset),week,isHome,extraTab:cleaningRestorePending&&extraTab==='tasks'?'cleaning':extraTab,addressView,addressLocationFilter,careModeDay,settings:!namesDialog.hidden
  }))
 }catch{}
}
function readCurrentView(){
 try{return JSON.parse(sessionStorage.getItem(viewStorageKey))}
 catch{return null}
}
function restoreCurrentView(view){
 const hashTab=/^#tab=(energy|tasks|cleaning)$/.exec(location.hash)?.[1]
 const requested=hashTab||view?.extraTab
 if(hashTab)view={...view,extraTab:hashTab}
 if(['contacts','locations'].includes(view?.addressView))addressView=view.addressView
 // Preserve previously selected organization tabs as filters in the combined directory.
 else if(['companies','shops','care'].includes(view?.addressView)){addressView='locations';addressLocationFilter=view.addressView}
 if(Object.hasOwn(addressLocationFilters,view?.addressLocationFilter))addressLocationFilter=view.addressLocationFilter
 if(childOptions&&view?.careModeDay===key(0))careModeDay=view.careModeDay
 if(['recipes','address','energy','tasks','cleaning'].includes(view?.extraTab)||(view?.extraTab==='kids'&&childOptions)){
  const pendingCleaning=requested==='cleaning'&&!cleaningEnabled&&tabEnabled('tasks')
  openExtra(pendingCleaning?'tasks':requested)
  if(pendingCleaning){beginCleaningRestore();rememberExtraTab('cleaning');saveCurrentView()}
 }else if(view?.isHome===false&&!view.extraTab){
  const day=typeof view.day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(view.day)?Date.parse(view.day+'T00:00:00Z'):NaN
  const days=(day-Date.parse(key(0)+'T00:00:00Z'))/86400000
  showDay(Number.isInteger(days)?days:Number.isInteger(view.offset)?view.offset:0,view.week===true)
 }else home()
 if(view?.settings===true)editNames()
}
const initialUrl=new URL(location.href)
const restoredAccess=restoreUpdateAccess(initialUrl.searchParams.get('update'))
if(initialUrl.searchParams.has('update')){
 initialUrl.searchParams.delete('update')
 history.replaceState(null,'',initialUrl)
}
applyTabVisibility()
const initialView=readCurrentView()
restoreCurrentView(initialView)
if(namesDialog.hidden)ensureVisibleView()
window.addEventListener('pagehide',saveCurrentView)
if(!receiveOneDrive()&&!receiveOutlook())receivePersistentGoogle()
if(config&&!token&&persistentSession())refreshPersistentGoogle()
receiveAllerhandeRecipe()
maybeOfferFirstSetup(initialView)
refreshEmergencyButton()
if((restoredAccess&&driveOn)||oneDriveSession()){syncCloud();syncAddressBook()}
