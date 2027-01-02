function rememberExtraTab(tab){
 try{
  const url=new URL(location.href)
  if(url.hash&&!/^#tab=(energy|tasks|cleaning)$/.test(url.hash))return
  url.hash=['energy','tasks','cleaning'].includes(tab)?'tab='+tab:''
  if(url.href!==location.href)history.replaceState(history.state,'',url)
 }catch{}
}
function setExtra(tab){
 cancelCleaningRestore()
 rememberExtraTab(tab)
 closePlaceMenu()
 extraTab=tab
 kidsTab.className=tab==='kids'?'on':''
 recipesTab.className=tab==='recipes'?'on':''
 energyTab.className=tab==='energy'?'on':''
 cleaningTab.className=['tasks','cleaning'].includes(tab)?'on':''
 addressTab.className=tab==='address'?'on':''
}
function openExtra(tab){
 if(tab==='cleaning'&&!cleaningEnabled)tab='tasks'
 if(tab==='kids'&&!childOptions)return showDay(0)
 isHome=false
 setExtra(tab)
 saveCurrentView()
 overview.className=agenda.className=''
 dinner.innerHTML=''
 board.className=''
 const kids=tab==='kids',address=tab==='address'
 if(address){renderAddressBook();return}
 if(tab==='energy'){renderEnergyTab();return}
 if(tab==='cleaning'){renderCleaning();return}
 if(tab==='tasks'){renderTasks();return}
 head.innerHTML='<div class="refreshTitle"><h1>'+(kids?'Kinderen':'Recepten')+'</h1>'+refreshIcon+'</div>'+(kids?careButton(0):'<button class="border" onclick="importAH()">AH-menu plakken</button>'+'<button class="primary" onclick="editBookmark()">+ Recept</button>')
 if(kids){
  syncCalendar()
  const panels=people.map(([name],i)=>{
   if(!childProfiles[i])return ''
   const all=agendaItems().filter(x=>onDashboard(x)&&x.date===key(0)&&isBand(x)&&!x.holiday&&group(x).includes(i))
   const rows=list(0,i)
   const top=all.map(x=>'<button class="card" onclick="editEvent('+agendaItems().indexOf(x)+')"><strong>'+caption(x)+'</strong><time>'+(x.allDay?'Hele dag':x.a+'–'+x.b)+'</time></button>').join('')
   return '<section style="background:'+columnTint(i)+'"><h2>'+esc(name)+'</h2>'+top+(rows.length?cards(0,i):top?'':'<p>Geen afspraken vandaag</p>')+'</section>'
  }).join('')
  board.innerHTML='<div class="childHeading"><strong>Vandaag · '+fmt(0,{weekday:'long',day:'numeric',month:'long'})+'</strong><button class="border" onclick="showDay(0)">Open agenda →</button></div><div class="extraGrid">'+(panels||'<section><p>Vink bij een profiel ‘Toon in Kinderen’ aan om hier de planning te zien.</p><button class="primary" onclick="editNames()">Profielen bekijken</button></section>')+'</div>'
 }else renderBook()
}
