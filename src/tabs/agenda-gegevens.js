function profileColor(i){
 return hexColor(profileColors[i])?profileColors[i]:templates[i%templates.length][1]
}
function columnTint(i){
 const color=profileColor(i)
 const depth=255-Math.min(...color.slice(1).match(/../g).map(c=>parseInt(c,16)))
 return googleShade(color,100*(1-Math.min(.52,34/depth)))
}
function uncategorizedColor(i){
 const color=profileColor(i)
 const rgb=color.slice(1).match(/../g).map(c=>parseInt(c,16))
 // Deep colors get a softer fill. Give pale colors enough depth to stand out.
 if(Math.min(...rgb)>=180)return '#'+rgb.map(c=>Math.round(c*.88).toString(16)).join('')
 return googleShade(color,28)
}
const style=i=>'style="--bg:'+columnTint(i)+';--accent:'+profileColor(i)+'"'
function esc(s){let e=document.createElement('span');e.textContent=s;return e.innerHTML}
const isWaste=x=>/(?:^|[^#\p{L}\d_])#afval(?![\p{L}\d_-])/iu.test(x.notes)
const isBirthday=x=>/(?:^|[^#\p{L}\p{N}_])#verjaardag(?![\p{L}\p{N}_-])/iu.test(x.notes)
const featured=x=>x.holiday||isWaste(x)||isBirthday(x)||isAnniversary(x)
const isBand=x=>x.allDay||x.early||featured(x)
const binIcon=uiIcon('trash-2')
const balloons=uiIcon('party-popper')
const isAnniversary=x=>/(?:^|[^#\p{L}\p{N}_])#(?:jubileum|trouwdag)(?![\p{L}\p{N}_-])/iu.test(x.notes)
const rings=uiIcon('gem')
function highlightPaint(x,compact){
 if(x.holiday){
  const color=readHolidayColor()
  return color==='#e1e9fa'?'background:#e1e9fa;color:#29446b':paint(color,'plain')
 }
 const cat=labels.get(x.category)
 // Keep featured day notices visually distinct from their Google category.
 // Their own classes provide green for waste, pink for birthdays and gold for weddings.
 if(!compact)return ''
 if(!isBirthday(x)&&!isWaste(x))return ''
 const tint=cat?googleShade(cat.color,76):isBirthday(x)?'#f8e4ee':'#e1efd5'
 return 'background-color:'+tint
}
const tomorrowWasteTitle=x=>'Morgen '+String(anniversaryTitle(x)).replace(/^Ophaaldag\b/i,'ophaaldag')
function holidayTheme(title){
 const name=title.toLowerCase()
 if(/kerst|christmas|weihnacht|noël/.test(name))return 'Christmas'
 if(/pasen|paas(?:dag|zondag|maandag)|easter|ostern|pâques/.test(name))return 'Easter'
 if(/jaarwisseling|oud(?:e)?jaars|oud\s+en\s+nieuw|nieuwjaar|new year|neujahr|nouvel an/.test(name))return 'NewYear'
 return ''
}
function highlights(n,compact=false,holidays=false,staticBadge=false,agendaOnly=false){
 const day=key(n)
 const rows=agendaItems().filter(x=>x.date===day&&!!x.holiday===holidays&&featured(x)&&!hiddenEvent(x.notes)&&(!agendaOnly||holidays||group(x).some(i=>agendaProfiles[i]!==false)))
 if(!rows.length)return ''
 return '<div class="'+(holidays?'holidayBadges':'highlights')+'">'+rows.map(x=>{
  const icons=''+(isWaste(x)?binIcon:'')+(isBirthday(x)?balloons:'')+(isAnniversary(x)?rings:'')
  const kind=(x.holiday?'Feestdag ':'')+(isWaste(x)?'Afval ':'')+(isBirthday(x)?'Verjaardag ':'')+(isAnniversary(x)?'Jubileum ':'')
  if(holidays){
   const theme=holidayTheme(x.t)
   const badgeClass='holidayBadge'+(theme?' holidayBadge'+theme:'')
   const content='<span><span class="srKind">Feestdag </span>'+esc(x.t)+'</span>'
   const style=' class="'+badgeClass+'" style="'+highlightPaint(x,compact)+'"'
   return staticBadge?'<span'+style+'>'+content+'</span>':'<button type="button"'+style+' onclick="editEvent('+agendaItems().indexOf(x)+')">'+content+'</button>'
  }
  return '<button class="'+(isAnniversary(x)?'wedding':isBirthday(x)?'birthday':'collection')+'" style="'+highlightPaint(x,compact)+'" onclick="editEvent('+agendaItems().indexOf(x)+')">'+icons+'<span><span class="srKind">'+kind+'</span>'+caption(x,anniversaryTitle(x))+bandTime(x)+'</span></button>'
 }).join('')+'</div>'
}
const hiddenEvent=notes=>/#verberg(?![\p{L}\p{N}_-])/iu.test(notes||'')
function group(x){
 if(x.trip&&isCancelledCare(x))return []
 if(hiddenEvent(x.notes))return []
 // Demo events keep their original column when a user renames it.
 const all=people.map((_,i)=>i)
 if(x.demoNotes!==undefined){
  const original=defaults.map((_,i)=>i).filter(i=>x.demoNotes.includes(tagFor(defaults[i])))
  if(!original.length||original.length===defaults.length)return all
  return original.filter(i=>i<people.length)
 }
 const tags=new Set((x.notes||'').normalize('NFC').toLowerCase().match(/#[\p{L}\p{N}_-]+/gu)||[])
 const ids=all.filter(i=>tags.has(tag(i))||(extras[i]||[]).some(t=>tags.has(t)))
 return ids.length?ids:all
}
for(let n=-14;n<=14;n++){
if(!hasChildProfiles()){
 const exampleDay=key(n)
 for(const [a,b,t] of [['09:30','10:30','Afspraak'],['12:30','13:00','Lunchpauze'],['16:00','16:45','Wandeling']]){
  items.push({date:exampleDay,a,b,t,notes:'',demoNotes:''})
 }
 continue
}
const examples=[
 [['Oma is jarig','#verjaardag'],['Vrije dag','#papa'],['Gft-container buitenzetten','#afval']],
 [['Thuiswerken','#mama'],['Opvang gesloten','#kind']],
 [['Samen vrij','#mama #papa']],
 [['Logeren bij opa en oma','#kind']],
 [['Dagje uit','#mama #kind']],
 [['Weekendje weg','']],
 []]
for(const [t,notes] of examples[(n%7+7)%7])items.push({date:key(n),t,notes,demoNotes:notes,allDay:true})
let free=[0,6].includes(date(n).getDay())
function add(a,b,t,s){items.push({date:key(n),a,b,t,notes:s,demoNotes:s})}
add('08:00','08:30','Samen ontbijten','#mama #papa #kind')
add('09:30','10:30',free?'Naar de markt':'Teamoverleg','#mama')
add('10:00','11:30',free?'Babyzwemmen':'Wandelen','#papa #kind')
add('12:30','14:00','Middagslaapje',n%2===0?'#kind #oppas':'#kind')
add('14:30','15:30',['Op bezoek bij oma','Bibliotheek','Boodschappen'][Math.abs(n)%3],n%2?'#papa':'#mama #kind')
add('17:00','17:45','Koken','#papa')

}
