function cards(n,i,compact=false,rows=list(n,i)){return rows.filter(x=>!compact||(x.place!=='car'&&!taggedRide(x))).map(x=>{
 const title=(taggedRide(x)?workIcon('car'):x.col==null?'':workIcon(x.place))+caption(x)
 const body='<strong>'+title+'</strong><time>'+x.a+'–'+x.b+'</time>'
 return x.col==null?'<button class="card'+(x.trip?' workItem ride':'')+'" style="'+(compact?'':eventPaint(x,i))+'" onclick="editEvent('+agendaItems().indexOf(x)+')">'+body+'</button>':'<button style="'+(compact?'':eventPaint(x,i))+'" class="card workItem'+(x.place==='daycare'?' daycareItem':x.place==='car'?' ride':'')+'" onclick="showDay('+n+')">'+body+'</button>'
}).join('')||(compact?'':'<small>Geen afspraken</small>')}
const dayIcon=uiIcon('calendar-days')
function bandTime(x){return !x.allDay&&x.a?'<time>'+esc(x.a)+(x.b?'–'+esc(x.b):'')+'</time>':''}
function weekBadgeStyle(x){
 if(!x.allDay)return ''
 const color=labels.get(x.category)?.color
 return hexColor(color)?'background-color:'+googleShade(color,76)+';':''
}
function bands(n,compact=false){
 const day=key(n)
 const columns=agendaColumns(),visibleGroup=x=>group(x).filter(i=>agendaProfiles[i]!==false)
 const all=agendaItems().filter(x=>x.date===day&&isBand(x)&&!featured(x)&&(!compact||!taggedRide(x))&&visibleGroup(x).length)
 all.sort((a,b)=>visibleGroup(b).length-visibleGroup(a).length)
 const rows=[]
 return all.map(x=>{
  const ids=visibleGroup(x),positions=ids.map(i=>columns.indexOf(i)),names=ids.map(i=>esc(people[i][0]).replaceAll('"','&quot;')).join(' &amp; ')
  const split=positions.at(-1)-positions[0]+1!==positions.length
  const label=ids.length===columns.length?'Iedereen':names
  const title=caption(x)+(split?' · '+names:'')+bandTime(x)
  const solo=ids.length===1
  const badge=compact||!x.allDay?'':'Hele dag'
  const start=split?1:positions[0]+1, width=split?columns.length:positions.length
  const mask=((1n<<BigInt(width))-1n)<<BigInt(start-1)
  let row=0
  while((rows[row]||0n)&mask)row++
  rows[row]=(rows[row]||0n)|mask
  return '<button onclick="editEvent('+agendaItems().indexOf(x)+')" class="band '+(x.allDay?'allDay ':'')+(solo?'solo':'')+'" aria-label="'+(x.allDay?'Hele dag':esc(x.a||''))+', '+label+': '+esc(x.t).replaceAll('"','&quot;')+'" style="'+(compact?weekBadgeStyle(x):eventPaint(x))+'grid-column:'+start+' / span '+width+';grid-row:'+(row+1)+';--bg:'+columnTint(ids[0])+';--accent:'+profileColor(ids[0])+'">'+(taggedRide(x)?workIcon('car'):x.allDay?'':dayIcon)+'<span>'+title+'</span>'+(badge?'<small>'+badge+'</small>':'')+'</button>'
 }).join('')
}
function trio(n,compact){
 const ribbons=bands(n,compact)
 const top=ribbons?'<div class="day-bands">'+ribbons+'</div>':''
 const featuredRow=highlights(n,compact,false,false,true)
 const backgrounds='<div class="dayBackground" aria-hidden="true">'+agendaColumns().map(i=>'<span class="profileBackdrop" style="--bg:'+columnTint(i)+'"></span>').join('')+'</div>'
 return '<div class="trio">'+backgrounds+featuredRow+top+agendaColumns().map(i=>'<section class="events" '+style(i)+'>'+cards(n,i,compact)+'</section>').join('')+'</div>'
}
const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3))
function track(n,i){
 const events=list(n,i).map(x=>({x,start:Math.max(360,minutes(x.a)),end:x.b==='00:00'?1440:minutes(x.b)})).filter(e=>e.end>e.start)
 let finish=0,cluster,ends=[]
 for(const event of events){
  if(event.start>=finish){cluster={width:0};ends=[]}
  let col=ends.findIndex(t=>t<=event.start)
  if(col<0)col=ends.length
  ends[col]=event.end;finish=Math.max(finish,event.end)
  cluster.width=ends.length;event.col=col;event.cluster=cluster
 }
 return '<div class="track" '+style(i)+'>'+events.map(({x,start,end,col,cluster})=>{
  const label=esc(x.a+' – '+x.b+' · '+x.t+(x.col==null||x.place==='daycare'||x.place==='car'?'':' · '+placeName(x))).replaceAll('"','&quot;')
  const click=x.col==null?'editEvent('+agendaItems().indexOf(x)+')':x.place==='office'||x.place==='home'||x.place==='daycare'?'openShift('+n+','+i+')':'notice(this.title)'
  return '<button class="block'+(x.trip?' workItem ride':x.col==null?'':x.place==='daycare'?' workItem daycareItem':x.place==='car'?' workItem ride':' workItem')+'" '+(click?'onclick="'+click+'"':'disabled')+' title="'+label+'" style="'+eventPaint(x,i)+'top:'+((start-360)/10.8)+'%;height:'+((end-start)/10.8)+'%;left:'+(100*col/cluster.width)+'%;width:'+(100/cluster.width)+'%"><span>'+(taggedRide(x)?workIcon('car'):x.col==null?'':workIcon(x.place))+caption(x)+'</span><time>'+x.a+'–'+x.b+'</time></button>'
 }).join('')+'</div>'
}
function restoreWork(n,col){
 const d=key(n)
 if(workIndex(d)<5&&activePlan(col)?.changes[d]?.length===0){
  selectedShift={date:d,col}
  saveShift('reset')
 }
}
const zoneKey='thuis.zone.v1'
function selectedZone(){
 try{
  const id=JSON.parse(localStorage.getItem(zoneKey))?.id
  if(typeof id==='string'&&/^[A-Za-z_+0-9/-]+$/.test(id)){
   new Intl.DateTimeFormat('nl-NL',{timeZone:id})
   return id
  }
 }catch{}
 return ''
}
function zoneCity(id){return id.split('/').pop().replaceAll('_',' ')}
function zoneOptions(){
 const current=selectedZone(),filter=zoneFilter.value.trim().toLowerCase()
 const zones=Intl.supportedValuesOf?.('timeZone')||['Europe/Amsterdam','Europe/London','Europe/Athens','America/New_York','America/Los_Angeles','Asia/Tokyo','Asia/Bangkok','Australia/Sydney']
 const choices=[...new Set([...zones,'UTC',current])].filter(id=>id&&id.replaceAll('_',' ').toLowerCase().includes(filter)).sort((a,b)=>zoneCity(a).localeCompare(zoneCity(b)))
 zoneChoice.replaceChildren(new Option(choices.length?'Kies een stad':'Geen steden gevonden',''))
 for(const id of choices)zoneChoice.add(new Option(zoneCity(id)+' · '+id.split('/')[0],id))
 zoneChoice.value=choices.includes(current)?current:''
 zoneStatus.textContent=current?'Actief: '+zoneCity(current):'Extra tijdzone staat uit.'
}
function saveZone(id){
 try{
  if(id)localStorage.setItem(zoneKey,JSON.stringify({id}))
  else localStorage.removeItem(zoneKey)
 }catch{zoneStatus.textContent='Opslaan is niet gelukt.';return}
 zoneFilter.value='';zoneOptions();scheduleCloud()
}
function hourLabels(n,id){
 const fmt=id&&new Intl.DateTimeFormat('sv-SE',{timeZone:id,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
 const day=key(n)
 return Array.from({length:19},(_,i)=>{
  let label=String((i+6)%24).padStart(2,'0')+':00'
  if(fmt){
   const instant=date(n)
   instant.setHours(i+6,0,0,0)
   const p=Object.fromEntries(fmt.formatToParts(instant).map(x=>[x.type,x.value]))
   const there=[p.year,p.month,p.day].join('-')
   label=p.hour+':'+p.minute+(there===day?'':'<small>'+(there<day?'−1':'+1')+'</small>')
  }
  return '<time style="top:'+i*100/18+'%">'+label+'</time>'
 }).join('')
}
function timeline(n,headers){
 const hours=hourLabels(n),zone=selectedZone()
 const heading=zone?'<div class="zoneHeading"><strong title="'+zone+'">'+zoneCity(zone)+'</strong></div>':''
 const extra=zone?'<div class="hours awayHours">'+hourLabels(n,zone)+'</div>':'<div></div>'
 const d=key(n),j=workIndex(d)
 const columns=agendaColumns()
 const free=j>=5?'':columns.map((i,position)=>scheduled(activePlan(i),d).length&&activePlan(i).changes[d]?.length===0?'<button class="restoreWork" style="grid-column:'+(position+1)+'" onclick="restoreWork('+n+','+i+')">'+(isCareRoster(rosterTypes[i])?rosterLabels[rosterTypes[i]]+' herstellen':'Vrij · Werk herstellen')+'</button>':'').join('')
 const top=bands(n)+(free?'<div class="freeWork">'+free+'</div>':'')
 const axes='<div class="axisHeader">'+heading+'</div>'
 const lanes=columns.map((i,position)=>'<div class="lane"><div class="hours"'+(position?' aria-hidden="true"':'')+'>'+hours+'</div>'+track(n,i)+'</div>').join('')
 return highlights(n,false,false,false,true)+axes+headers+(top?'<div class="day-bands">'+top+'</div>':'')+extra+lanes
}
function markTime(){
 const now=new Date(),m=now.getHours()*60+now.getMinutes()
 board.style.setProperty('--now-display',offset===0&&m>=360?'block':'none')
 board.style.setProperty('--now',offset===0&&m>=360?((m-360)/10.8)+'%':'-5px')
}
