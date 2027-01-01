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
