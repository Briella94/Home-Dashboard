const onDashboard=x=>!x.calendarId||configuredCalendar(x.calendarId)?.dashboard!==false
const dashboardEvent=x=>onDashboard(x)&&x.place!=='car'&&!taggedRide(x)
function dashboardWorkIcon(x){
 if(x.col==null||!['office','home'].includes(x.place))return ''
 const label=x.place==='office'?'Op kantoor':'Thuiswerken'
 return '<span class="workPlaceMark" role="img" aria-label="'+label+'" title="'+label+'">'+workIcon(x.place)+'</span>'
}
const tomorrowCardKey='thuis.dashboard.tomorrow.v1'
function tomorrowCardEnabled(){
 try{return localStorage.getItem(tomorrowCardKey)!=='off'}catch{return true}
}
function saveTomorrowCard(checkbox){
 try{
  if(checkbox.checked)localStorage.removeItem(tomorrowCardKey)
  else localStorage.setItem(tomorrowCardKey,'off')
 }catch{
  checkbox.checked=tomorrowCardEnabled()
  notice('Opslaan mislukt.')
 }
}
function dashboardDayNotes(day){
 return agendaItems().filter(x=>x.date===day&&dashboardEvent(x)&&!x.holiday&&isBand(x)&&group(x).length)
}
function dashboardAppointmentKind(x){
 if(isWaste(x))return ['wasteToday',binIcon]
 if(isBirthday(x))return ['birthday',balloons]
 if(isAnniversary(x))return ['wedding',rings]
 return ['', '']
}
function dashboardDayMarkup(rows,n,nowMinutes,reminders=[]){
 const items=agendaItems()
 const remindersHTML=reminders.map(x=>'<button class="wasteTomorrow" onclick="editEvent('+items.indexOf(x)+')">'+binIcon+esc(tomorrowWasteTitle(x))+'</button>').join('')
 const allDay=rows.filter(x=>x.allDay).map(x=>{
  const [kind,icon]=dashboardAppointmentKind(x)
  const title=anniversaryTitle(x)
  const label=isCancelledCare(x)?cancelledLabel(x):x.sick?sickLabel(title):esc(title)
  return '<button class="'+kind+'" onclick="editEvent('+items.indexOf(x)+')">'+icon+label+'</button>'
 }).join('')
 const badges=remindersHTML+allDay
 return (badges?'<div class="briefTags">'+badges+'</div>':'')+
  rows.filter(x=>!x.allDay).map(x=>dashboardAppointmentRow(x,n,nowMinutes)).join('')
}
function dashboardAppointmentRow(x,n,nowMinutes){
 const active=nowMinutes!=null&&minutes(x.a)<=nowMinutes&&!isCancelledCare(x)
 const ids=x.col==null?group(x):[x.col]
 const who=ids.length===people.length&&ids.length>1?'Iedereen':ids.map(i=>people[i][0]).join(', ')
 const title=x.col==null?anniversaryTitle(x):x.t.split(' · ')[0]
 const dots=ids.slice(0,4).map(i=>'<i style="background:'+profileColor(i)+'"></i>').join('')
 const action=x.col==null?'editEvent('+agendaItems().indexOf(x)+')':'showDay('+n+')'
 const [kind,icon]=dashboardAppointmentKind(x)
 const when=active?'<b>Nu</b>':x.a
 const detail='<small>'+(active?'tot ':'')+x.b+'</small>'
 const label=isCancelledCare(x)?cancelledLabel(x):x.sick?sickLabel(title):esc(title)+dashboardWorkIcon(x)
 return '<button class="briefRow '+kind+'" onclick="'+action+'"><span class="briefTime">'+when+detail+'</span><strong>'+
  (icon?'<span class="scheduleKind">'+icon+'</span>':'')+label+'</strong><span class="briefWho"><span>'+dots+'</span>'+esc(who)+'</span></button>'
}
function dashboardAppointments(n,nowMinutes){
 const notes=dashboardDayNotes(key(n))
 const timed=list(n).filter(dashboardEvent)
 if(nowMinutes==null)return notes.concat(timed).sort((a,b)=>(a.a||'').localeCompare(b.a||''))
 const ongoing=timed.filter(x=>(x.b==='00:00'||minutes(x.b)>nowMinutes)&&minutes(x.a)<=nowMinutes)
  .sort((a,b)=>(a.b==='00:00'?1440:minutes(a.b))-(b.b==='00:00'?1440:minutes(b.b)))
 const upcoming=timed.filter(x=>minutes(x.a)>nowMinutes)
 const visibleNotes=notes.filter(x=>!x.early||x.allDay||featured(x)||x.b==='00:00'||minutes(x.b)>nowMinutes)
 return visibleNotes.concat(ongoing,upcoming)
}
function tomorrowPanel(){
 if(!tomorrowCardEnabled()||careOn())return ''
 const agendaReady=!config||loaded===key(currentMonday())
 const rows=agendaReady?dashboardDayMarkup(dashboardAppointments(1),1):''
 const supper=readMeal(1)
 const meal=supper?'<button class="briefRow nextMeal" onclick="editMeal(1)"><span class="briefTime">Avondeten</span><strong>'+esc(supper.name)+'</strong></button>':''
 const empty=rows||meal?'':'<p class="briefEmpty">'+(agendaReady?'Geen afspraken gepland.':'Agenda voor morgen nog niet geladen.')+'</p>'
 return '<section class="tomorrowPanel"><div class="briefHead"><h2>Morgen</h2><button onclick="showDay(1)">'+fmt(1,{weekday:'long',day:'numeric',month:'long'})+' →</button></div>'+rows+meal+empty+'</section>'
}
function homeDinner(){
 const mealToday=readMeal(0)
 if(!mealToday)return ''
 return '<aside class="supper">'+dish+'<button type="button" onclick="editMeal(0)"><span class="supperLabel">Vanavond eten we</span><strong>'+esc(mealToday.name)+'</strong></button>'+recipeLinks(mealToday.url,mealToday.name)+'</aside>'
}
function renderHomeSchedule(now){
 if(careOn())return renderCareSchedule(now)
 const m=now.getHours()*60+now.getMinutes()
 const items=agendaItems()
 const rows=dashboardAppointments(0,m)
 const reminders=tomorrowCardEnabled()?[]:items.filter(x=>x.date===key(1)&&isWaste(x)&&dashboardEvent(x)&&!hiddenEvent(x.notes)&&!rows.some(today=>today.id===x.id))
 return '<div class="briefHead"><h2>Vandaag</h2>'+careSwitch()+'</div>'+
  dashboardDayMarkup(rows,0,m,reminders)+
  (rows.length?'':'<p class="briefEmpty">'+(config&&!token?'Verbind met Google om je afspraken te zien.':pending?'Agenda ophalen…':'Geen afspraken meer gepland.')+'</p>')
}
function homeZoneTime(now,zone=selectedZone()){
 if(!zone)return ''
 const time=new Intl.DateTimeFormat('nl-NL',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)
 return zoneCity(zone)+' · '+time
}
function updateToday(now,force=false){
 if(force&&isHome)saveCurrentView()
 const time=document.getElementById('homeTime'),profiles=document.getElementById('homeSchedule')
 if(!time||!profiles)return
 const away=document.getElementById('homeAwayTime')
 if(away){
  const label=homeZoneTime(now)
  if(away.textContent!==label)away.textContent=label
  away.hidden=!label
 }
 const value=now.toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})
 if(!force&&time.textContent===value)return
 time.textContent=value
 const html=renderHomeSchedule(now)
 if(profiles.lastSummary!==html){profiles.innerHTML=html;profiles.lastSummary=html}
 const tomorrow=document.getElementById('homeTomorrow')
 if(tomorrow){
  const summary=tomorrowPanel()
  if(tomorrow.lastSummary!==summary){tomorrow.innerHTML=summary;tomorrow.lastSummary=summary}
  tomorrow.hidden=!summary
 }
 radioCareHint()
}
installDriveRoutes()
