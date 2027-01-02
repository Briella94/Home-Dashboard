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
function popupBackdropHit(event){
 const dialog=event.target
 if(!(dialog instanceof HTMLDialogElement)||!dialog.open)return null
 const bounds=dialog.getBoundingClientRect()
 return event.clientX<bounds.left||event.clientX>=bounds.right||event.clientY<bounds.top||event.clientY>=bounds.bottom?dialog:null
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
let backdropPointerDialog=null
document.addEventListener('pointerdown',event=>{
 backdropPointerDialog=event.button===0?popupBackdropHit(event):null
},true)
document.addEventListener('pointercancel',()=>{backdropPointerDialog=null},true)
document.addEventListener('click',event=>{
 const dialog=popupBackdropHit(event),startedOutside=backdropPointerDialog===dialog
 backdropPointerDialog=null
 if(dialog&&startedOutside){event.preventDefault();requestPopupClose(dialog)}
},true)
mountPopupCloseControls()
