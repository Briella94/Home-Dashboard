function tick(){
 checkDrives()
 refreshEmergencyOpeningStatus()
 if(isHome){updateToday(new Date());window.dashboardAlerts?.()}
 markTime();const time=document.getElementById('agendaTime');if(time)time.textContent=currentTime()}
const appVersion=document.querySelector('meta[name="thuis-version"]')?.content||''
document.getElementById('thuisVersionLabel').textContent=appVersion?'Versie '+appVersion:''
const updateNoticeKey='thuis.updateNotice.v1'
function versionOrder(a,b){
 const left=String(a).split('.').map(Number),right=String(b).split('.').map(Number)
 if(left.some(Number.isNaN)||right.some(Number.isNaN))return a===b?0:1
 for(let i=0;i<Math.max(left.length,right.length);i++){
  const difference=(left[i]||0)-(right[i]||0)
  if(difference)return Math.sign(difference)
 }
 return 0
}
let checking=false, noticeTimer
function notice(text){
 message.textContent=text
 clearTimeout(noticeTimer)
 noticeTimer=setTimeout(()=>message.textContent='',4000)
}
function busy(allowSettings=false){return firstSetupDialog.open||driveEditor.open||bookmarkDialog.open||newEventDialog.open||contactDialog.open||careEdit.open||workDialog.open||detail.open||(!allowSettings&&!namesDialog.hidden)||menuDialog.open||ahDialog.open}
function canReloadSettings(){
 if(namesDialog.hidden)return true
 const edited=dirty()||JSON.stringify(selectedHolidayIds().sort())!==JSON.stringify(holidayIds().sort())||holidayColor.value!==readHolidayColor()||calendarField.value!==(config?.calendar||'')||
  useDrive.checked!==!!config?.cloud||useLabels.checked!==!!config?.categories||useAgendaWrite.checked!==!!config?.write
 return !edited||confirm('Verversen wist je niet-opgeslagen wijzigingen. Toch doorgaan?')
}
function redraw(){extraTab?openExtra(extraTab):isHome?home():showDay(offset,week)}
async function checkUpdate(manual=false){
 const fromSettings=manual&&!namesDialog.hidden
 if(manual)resumeSync()
 if(busy(fromSettings)||document.hidden||checking)return
 if(location.protocol==='file:'){if(manual&&canReloadSettings())location.reload();return}
 checking=true;document.body?.classList.add('refreshing')
 if(manual){notice('Controleren op updates…');syncCloud()}
 try{
  const response=await fetch(new URL('./version.txt',location.href),{cache:'no-cache',signal:AbortSignal.timeout(15000)})
  if(!response.ok)throw Error()
  const remoteVersion=(await response.text()).trim()
  if(!/^\d{4}\.\d{2}\.\d{2}\.\d+$/.test(remoteVersion))throw Error()
  if(busy(fromSettings)||document.hidden)return
  if(versionOrder(remoteVersion,appVersion)>0){
   if(!manual){
    let announced=''
    try{announced=localStorage.getItem(updateNoticeKey)||''}catch{}
    if(announced!==remoteVersion){
     notice('Nieuwe versie beschikbaar. Tik op Verversen om de update te laden.')
     try{localStorage.setItem(updateNoticeKey,remoteVersion)}catch{}
    }
    return
   }
   if(manual&&cloudRunning){
    notice('Update gevonden. Wachten op synchronisatie…')
    while(cloudRunning)await cloudDone
    if(busy(fromSettings)||document.hidden){notice('Update klaar. Tik opnieuw op Verversen.');return}
   }
   if(!canReloadSettings()){notice('Verversen geannuleerd. Je wijzigingen zijn behouden.');return}
   const target=new URL(location.href)
   const update=crypto.randomUUID()
   target.searchParams.set('update',update)
   if(!stageUpdateAccess(update)&&!confirm('Je browser kan de verbinding niet meenemen. Na deze update moet je opnieuw verbinden. Toch doorgaan?'))return
   saveCurrentView()
   try{location.replace(target.href)}catch(err){discardUpdateAccess();throw err}
   return
  }
  if(manual){
   try{localStorage.removeItem(updateNoticeKey)}catch{}
   if(!config&&namesDialog.hidden)redraw()
   notice('Dashboard is bijgewerkt')
  }
 }catch{if(manual)notice('Controle mislukt. Controleer je internetverbinding.')}
 finally{checking=false;document.body?.classList.remove('refreshing')}
}
function checkDay(){
 if(!busy()&&base.toDateString()!==new Date().toDateString()){
  base.setTime(Date.now());base.setHours(12,0,0,0);pruneMeals();scheduleCloud();redraw()
 }
}
