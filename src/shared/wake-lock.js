// Keep the visible dashboard awake, including after app switches.
;(()=>{
 if(!navigator.wakeLock?.request)return
 let lock=null,pending=false,retry=0
 function schedule(){
  clearTimeout(retry)
  if(document.visibilityState==='visible')retry=setTimeout(acquire,60000)
 }
 async function acquire(){
  if(document.visibilityState!=='visible'||pending||(lock&&!lock.released))return
  clearTimeout(retry)
  pending=true
  try{
   const current=await navigator.wakeLock.request('screen')
   lock=current
   current.addEventListener('release',()=>{
    if(lock===current){lock=null;schedule()}
   },{once:true})
   if(current.released){lock=null;schedule()}
  }catch{schedule()}
  finally{pending=false}
 }
 document.addEventListener('visibilitychange',acquire)
 window.addEventListener('pageshow',acquire)
 window.addEventListener('focus',acquire)
 acquire()
})()
