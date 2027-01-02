function fitDayScreen(){
 const view=window.visualViewport
 if(!view||view.scale!==1)return
 const height=Math.floor(Math.min(view.height,window.innerHeight,document.documentElement.clientHeight))
 if(height>0)document.documentElement.style.setProperty('--visible-height',height+'px')
}
fitDayScreen()
window.visualViewport?.addEventListener('resize',fitDayScreen)
window.addEventListener('resize',fitDayScreen)
window.addEventListener('pageshow',fitDayScreen)
function fitWeek(target=board){
 const viewport=target.parentElement
 if(!viewport||!viewport.clientHeight||!target.classList.contains('week'))return
 target.classList.remove('compactWeek','tightWeek')
 if(!window.matchMedia('(orientation: landscape)').matches)return
 for(const mode of ['compactWeek','tightWeek']){
  if(target.scrollHeight<=viewport.clientHeight+1)break
  target.classList.add(mode)
 }
}
if(window.ResizeObserver)new ResizeObserver(()=>fitWeek()).observe(board.parentElement)
const refreshIcon='<button class="refreshIcon" type="button" aria-label="Verversen" title="Verversen" onclick="checkUpdate(true)">'+uiIcon('refresh-cw')+'</button>'

// A shared close control and light-dismiss behavior for native modal pop-ups.
function requestPopupClose(dialog){
 if(!dialog?.open)return
 if(typeof dialog.requestClose==='function')dialog.requestClose()
 else if(dialog.dispatchEvent(new Event('cancel',{cancelable:true}))&&dialog.open)dialog.close()
}
function popupOutside(dialog,event){
 const bounds=dialog.getBoundingClientRect()
 return event.clientX<bounds.left||event.clientX>=bounds.right||event.clientY<bounds.top||event.clientY>=bounds.bottom
}
function popupBackdropHit(event){
 const target=event.target instanceof Element?event.target.closest('dialog:modal'):null
 const dialog=target||document.activeElement?.closest('dialog:modal')||Array.from(document.querySelectorAll('dialog:modal')).at(-1)
 return dialog?.open&&popupOutside(dialog,event)?dialog:null
}
function mountPopupCloseControls(){
 for(const dialog of document.querySelectorAll('dialog')){
  if(dialog.querySelector(':scope > .popupCloseBar'))continue
  const bar=document.createElement('div')
  bar.className='popupCloseBar'
  const button=document.createElement('button')
  button.type='button';button.className='border';button.textContent='Sluiten'
  button.onclick=()=>requestPopupClose(dialog)
  bar.append(button);dialog.append(bar)
 }
}
let backdropPointer=null, dismissedTap=null
document.addEventListener('pointerdown',event=>{
 dismissedTap=null
 const dialog=event.button===0?popupBackdropHit(event):null
 backdropPointer=dialog?{dialog,id:event.pointerId}:null
 if(dialog){
  // On touch, do not spend the first tap merely moving focus into the dialog.
  event.preventDefault()
  try{dialog.setPointerCapture(event.pointerId)}catch{}
 }
},true)
document.addEventListener('pointercancel',()=>{backdropPointer=null},true)
document.addEventListener('pointerup',event=>{
 const pointer=backdropPointer
 backdropPointer=null
 if(!pointer||pointer.id!==event.pointerId||!pointer.dialog.open||!popupOutside(pointer.dialog,event))return
 event.preventDefault()
 dismissedTap={x:event.clientX,y:event.clientY,until:Date.now()+700}
 requestPopupClose(pointer.dialog)
},true)
document.addEventListener('click',event=>{
 // A synthetic click may follow pointerup after the dialog is gone.
 // Never let that same tap activate the underlying navigation or a link.
 if(dismissedTap&&Date.now()<=dismissedTap.until&&Math.abs(event.clientX-dismissedTap.x)<20&&Math.abs(event.clientY-dismissedTap.y)<20){
  event.preventDefault();event.stopImmediatePropagation()
 }
 dismissedTap=null
},true)
mountPopupCloseControls()
