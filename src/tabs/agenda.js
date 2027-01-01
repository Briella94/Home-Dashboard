function currentTime(){return new Date().toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'})}

function showDay(n,w=false){
setExtra('')
offset=n;week=w;isHome=false;saveCurrentView();syncCalendar();agenda.className='on';overview.className=''
let mon=n-(date(n).getDay()+6)%7,short={day:'numeric',month:'short'}
const mealControl=w?'':readMeal(n)?'<div class="dailyMeal">'+meal(n)+'</div>':mealPlus(n)
const todayButton='<button class="border" onclick="showDay(0,week)">Vandaag</button>'
head.innerHTML='<div class="row dateNav">'+todayButton+'<button class="border" aria-label="Vorige" onclick="showDay(offset-(week?7:1),week)">‹</button><button class="border" aria-label="Volgende" onclick="showDay(offset+(week?7:1),week)">›</button><time id="agendaTime">'+currentTime()+'</time></div><div class="dateInfo"><div class="refreshTitle"><h1>'+(w?fmt(mon,short)+' – '+fmt(mon+6,short):fmt(n,{weekday:'long',day:'numeric',month:'long'}))+'</h1>'+(w?'':highlights(n,false,true))+refreshIcon+'</div></div><div class="row agendaActions">'+newEventButton(n)+mealControl+(w?'':careButton(n))+'<div class="switch"><button class="'+(!w?'on':'')+'" onclick="showDay(offset)">Dag</button><button class="'+(w?'on':'')+'" onclick="showDay(offset,true)">Week</button></div></div>'
dinner.innerHTML=''
fillCalendar(board,n,w)
if(w)fitWeek()
else markTime()
}
function fillCalendar(target,n,w){
 if(multiCalendarMode()){
  target.className=''
  target.innerHTML=multiAgendaMarkup(n,w)
  return
 }
const mon=n-(date(n).getDay()+6)%7,short={day:'numeric',month:'short'}
const columns=agendaColumns()
target.style.setProperty('--count',columns.length||1)
if(!columns.length){
 target.className=''
 target.innerHTML='<p>Er staan geen profielen in de agenda.</p><button class="border" onclick="editNames()">Profielen instellen</button>'
 return
}
target.className=w?'grid week':'grid timeline'
const headers=columns.map(i=>'<section class="person" style="'+paint(profileColor(i),'plain')+'"><h2><span>'+esc(people[i][0])+'</span></h2></section>').join('')
if(!w){target.innerHTML=timeline(n,headers);return}
const meals=mon>=currentMonday()||(mon===firstMealDay()&&Array.from({length:7},(_,i)=>mon+i).some(d=>readMeal(d)))
if(!meals)target.className+=' noMeals'
let html='<div aria-hidden="true"></div>'+headers+(meals?'<h2 class="meal" aria-label="Avondeten">'+dish+'<span>Avondeten</span></h2>':'')
for(let d=mon;d<mon+7;d++)html+='<div class="weekRow'+(d===0?' isToday':'')+'"><div class="weekDay"><button class="date '+(d===n?'selected':'')+'" onclick="showDay('+d+')">'+'<span>'+fmt(d,{weekday:'short'})+'</span><span>'+fmt(d,{day:'numeric',month:'short'})+'</span></button>'+highlights(d,true,true)+'</div>'+trio(d,true)+(meals?meal(d,true):'')+'</div>'
target.innerHTML=html
}
