function swipeDays(element){
 const viewport=board.parentElement
 let start=null,preview=null,pendingFinish=null,direction=0
 const motion=()=>viewport&&board.animate&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches
 function clear(){
  preview?.remove()
  preview=null;direction=0
  board.style.translate=''
  viewport?.classList.remove('sliding')
 }
 function move(from,dx){
  const dir=dx<0?1:-1
  if(dir!==direction){
   preview?.remove()
   direction=dir
   const n=from.day+dir*(from.weekly?7:1)
   preview=document.createElement('div')
   preview.inert=true
   preview.setAttribute('aria-hidden','true')
   fillCalendar(preview,n,from.weekly)
   preview.classList.add('swipePreview')
   preview.style.top=viewport.scrollTop+'px'
   preview.style.setProperty('--now-display','none')
   viewport.classList.add('sliding')
   viewport.appendChild(preview)
   if(from.weekly)fitWeek(preview)
  }
  const x=Math.max(-from.width,Math.min(dx,from.width))
  board.style.translate=x+'px'
  preview.style.translate=(x+dir*from.width)+'px'
 }
 function settle(from,advance){
  const next=from.day+direction*(from.weekly?7:1)
  const end=advance?-direction*from.width:0
  const gap=Math.abs(end-parseFloat(board.style.translate))
  const timing={duration:Math.min(290,100+210*gap/from.width),easing:'cubic-bezier(.22,.7,.25,1)',fill:'forwards'}
  const slide=(el,x)=>el.animate([{translate:el.style.translate},{translate:x+'px'}],timing)
  const outgoing=slide(board,end),incoming=slide(preview,end+direction*from.width)
  function finish(){
   if(pendingFinish!==finish)return
   pendingFinish=null
   outgoing.cancel();incoming.cancel();clear()
   if(advance&&!busy()&&!extraTab&&!isHome&&offset===from.day&&week===from.weekly)showDay(next,from.weekly)
  }
  pendingFinish=finish
  outgoing.onfinish=finish
 }
 element.addEventListener('touchstart',e=>{
  pendingFinish?.()
  if(preview)clear()
  start=null
  if(e.touches.length!==1||extraTab||isHome||busy())return
  const t=e.touches[0],scroller=e.target.closest('.scroll')
  if(scroller&&scroller.scrollWidth>scroller.clientWidth+1)return
  start={x:t.clientX,y:t.clientY,day:offset,weekly:week,width:viewport?.clientWidth||1}
 },{passive:true})
 element.addEventListener('touchmove',e=>{
  if(!start||e.touches.length!==1)return
  const dx=e.touches[0].clientX-start.x,dy=e.touches[0].clientY-start.y
  if(!start.drag){
   if(Math.max(Math.abs(dx),Math.abs(dy))<10)return
   if(Math.abs(dx)<1.8*Math.abs(dy)){start=null;return}
   start.drag=true
  }
  if(e.cancelable)e.preventDefault()
  if(motion())move(start,dx)
 },{passive:false})
 element.addEventListener('touchcancel',()=>{start=null;clear()},{passive:true})
 element.addEventListener('touchend',e=>{
  const from=start
  start=null
  if(!from||e.touches.length||busy()||extraTab||isHome||from.day!==offset||from.weekly!==week){if(preview)clear();return}
  const t=e.changedTouches[0],dx=t.clientX-from.x,dy=t.clientY-from.y
  const advance=Math.abs(dx)>=64&&Math.abs(dx)>=1.8*Math.abs(dy)
  if(!advance&&!from.drag)return
  if(e.cancelable)e.preventDefault()
  if(motion()){
   move(from,dx)
   settle(from,advance)
  }else{
   if(preview)clear()
   if(advance)showDay(offset+(dx<0?1:-1)*(week?7:1),week)
  }
 },{passive:false})
}
if(dashboard.addEventListener)swipeDays(dashboard)
