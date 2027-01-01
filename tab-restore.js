// Loaded after dashboard-app.js. initialView still has the original session
// snapshot even when the dashboard fell back to Home during startup.
;(()=>{
 const requested=/^#tab=(energy|cleaning)$/.exec(location.hash)?.[1] || initialView?.extraTab
 const select=setExtra, open=openExtra
 function remember(tab){
  try{
   const url=new URL(location.href)
   if(url.hash&&!/^#tab=(energy|cleaning)$/.test(url.hash))return
   url.hash=['energy','cleaning'].includes(tab)?'tab='+tab:''
   if(url.href!==location.href)history.replaceState(history.state,'',url)
  }catch{}
 }
 setExtra=function(tab){
  if(tab!=='cleaning')cancelCleaningRestore()
  select(tab)
  remember(tab)
 }
 openExtra=function(tab){
  if(tab!=='cleaning'||cleaningEnabled||!cleaningRestorePending)return open(tab)
  // Never request sheet data until the Drive preference is confirmed.
  isHome=false
  setExtra(tab)
  saveCurrentView()
  overview.className=agenda.className=''
  dinner.innerHTML=''
  board.className=''
  head.innerHTML='<h1>Schoonmaak</h1>'
  board.innerHTML='<p role="status">Schoonmaak laden…</p>'
 }
 if(requested==='cleaning'){
  if(!cleaningEnabled)beginCleaningRestore()
  openExtra(requested)
 }else if(requested==='energy'){
  if(extraTab!=='energy')openExtra(requested)
  else remember(requested)
 }
})()
