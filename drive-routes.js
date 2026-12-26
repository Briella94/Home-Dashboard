const driveStorage='dashboard.drives.v1'
let driveConfig=null,drivePanel=null,drivePanelPeriod='',driveResults=[],drivePending=new Set(),driveVersion=0
function migrateDrives(c){
 if(!c||c.schedule)return c
 const same=c.from1===c.to2&&c.to1===c.from2
 const days=c.days||Array(5).fill('both')
 // Preserve the actual trips previously selected, including the old return direction.
 return {...c,routeCount:2,from2:c.to2,to2:c.from2,schedule:[
  days.map(v=>same?v:['both','out'].includes(v)?'out':'off'),
  days.map(v=>!same&&['both','back'].includes(v)?'back':'off')
 ]}
}
const maxDriveRoutes=6
let driveEditCount=0
const driveNumbers=count=>Array.from({length:count},(_,i)=>i+1)
function driveCount(c){
 const saved=Number(c?.routeCount)
 const inferred=Math.max(2,c?.schedule?.length||0,c?.owners?.length||0)
 return Math.min(maxDriveRoutes,Number.isInteger(saved)&&saved>=2?saved:inferred)
}
const driveFields=count=>driveNumbers(count).flatMap(n=>['from'+n,'to'+n]).concat('tomKey')
function routeFields(n){
 const optional=n>2?' (optioneel)':''
 return '<fieldset><legend>Route '+n+optional+'</legend><label>Van<input '+(n<3?'required ':'')+'maxlength="250" name="from'+n+'" list="driveLocationOptions"></label><label>Naar<input '+(n<3?'required ':'')+'maxlength="250" name="to'+n+'" list="driveLocationOptions"></label><label style="grid-column:1/-1">Koppelen aan <select name="owner'+n+'"></select></label><label style="grid-column:1/-1" hidden>Agendatags<input name="routeTags'+n+'" placeholder="#sport #halen" maxlength="160" title="Gebruik één of meer tags, gescheiden door spaties of komma’s"></label></fieldset>'
}
function profileLocationLabel(i){
 const type=rosterTypes[i]
 return (type==='none'?'Vaste locatie':rosterLabels[type])+' · '+people[i][0]
}
function parseRouteRoster(owner){
 const match=/^@roster:(work|daycare|school):(.+)$/.exec(owner||'')
 return match?{type:match[1],name:match[2]}:null
}
function renderDriveLocations(source){
 driveHome.value=source?.locations?.home||''
 driveProfileLocations.innerHTML=people.map(([name],i)=>'<label>'+esc(profileLocationLabel(i))+'<input class="driveProfileLocation" maxlength="250" autocomplete="street-address" data-profile="'+i+'" oninput="updateDriveLocationOptions()"></label>').join('')
 driveProfileLocations.querySelectorAll('input').forEach((input,i)=>input.value=source?.locations?.profiles?.[i]||'')
 updateDriveLocationOptions()
}
function updateDriveLocationOptions(){
 const options=[]
 const add=(label,value)=>{value=value.trim();if(value){const option=new Option('',value);option.label=label;options.push(option)}}
 add('Thuis',driveHome.value)
 driveProfileLocations.querySelectorAll('input').forEach((input,i)=>add(profileLocationLabel(i),input.value))
 driveLocationOptions.replaceChildren(...options)
}
function renderDriveEditor(source){
 renderDriveLocations(source)
 driveRoutes.innerHTML=driveNumbers(driveEditCount).map(routeFields).join('')
 for(const n of driveNumbers(driveEditCount)){
  const select=driveForm.elements['owner'+n]
  const tagInput=driveForm.elements['routeTags'+n]
  select.replaceChildren(new Option('Niet gekoppeld',''),new Option('Agendatags','@tags'),new Option('Oppas (#oppas + #route)','@oppas'))
  const owner=source?.owners?.[n-1]||''
  people.forEach(([name],i)=>{
   const type=rosterTypes[i]
   if(type!=='none')select.add(new Option(rosterLabels[type]+' · '+name,'@roster:'+type+':'+name))
   if(type==='work'&&owner===name)select.add(new Option('Werk · '+name+' (bestaande koppeling)',name))
  })
  const isTagRoute=owner.startsWith('@tags:')
  select.value=isTagRoute?'@tags':owner
  tagInput.value=isTagRoute?owner.slice(6):''
  select.onchange=()=>{
   const enabled=select.value==='@tags'
   tagInput.parentElement.hidden=!enabled
   tagInput.disabled=!enabled
  }
  select.onchange()
  if(select.selectedIndex<0){select.add(new Option('Koppeling niet actief',owner));select.value=owner}
 }
 const numbers=driveNumbers(driveEditCount)
 document.getElementById('driveGrid').style.setProperty('--routes',driveEditCount)
 document.getElementById('driveGrid').style.minWidth=82+driveEditCount*103+'px'
 document.getElementById('driveGrid').innerHTML='<span></span>'+numbers.map(n=>'<b>Route '+n+'</b>').join('')+['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag'].map((day,i)=>
  '<span>'+day+'</span>'+numbers.map(n=>'<select aria-label="'+day+' route '+n+'" name="driveDay'+n+'_'+i+'"><option value="both">Beide</option><option value="out">Heen</option><option value="back">Terug</option><option value="off">Uit</option></select>').join('')
 ).join('')
 for(const k of driveFields(driveEditCount))driveForm.elements[k].value=source?.[k]||''
 for(const n of numbers)for(let i=0;i<5;i++)driveForm.elements['driveDay'+n+'_'+i].value=source?.schedule?.[n-1]?.[i]||'both'
 editDriveWindows(source?.windows)
 addDriveRoute.hidden=driveEditCount>=maxDriveRoutes
 removeDriveRoute.hidden=driveEditCount<=2
}
function driveDraft(){
 const data=Object.fromEntries(driveFields(driveEditCount).map(k=>[k,driveForm.elements[k]?.value.trim()||'']))
 data.routeCount=driveEditCount
 data.locations={home:driveHome.value.trim(),profiles:Array.from(driveProfileLocations.querySelectorAll('input'),input=>input.value.trim())}
 data.owners=driveNumbers(driveEditCount).map(n=>{
  const owner=driveForm.elements['owner'+n].value
  return owner==='@tags'?'@tags:'+driveForm.elements['routeTags'+n].value.trim():owner
 })
 data.schedule=driveNumbers(driveEditCount).map(n=>Array.from({length:5},(_,i)=>driveForm.elements['driveDay'+n+'_'+i].value))
 data.windows=readDriveWindows()
 return data
}
function changeDriveCount(change){
 if(change>0&&driveEditCount>=maxDriveRoutes||change<0&&driveEditCount<=2)return
 const draft=driveDraft()
 if(change>0){driveEditCount++;draft.owners.push('');draft.schedule.push(Array(5).fill('both'));draft.windows.push(null,null)}
 else{driveEditCount--;draft.owners.length=driveEditCount;draft.schedule.length=driveEditCount;draft.windows.length=driveEditCount*2}
 draft.routeCount=driveEditCount
 renderDriveEditor(draft)
}
function editDrives(){
 driveEditCount=driveCount(driveConfig)
 renderDriveEditor(driveConfig)
 driveEditor.showModal()
}
function renameDriveOwners(previousNames,nextNames,originalNames){
 if(!driveConfig)return
 const updates=new Map(originalNames.map((name,i)=>[name,nextNames[i]]))
 const owners=driveConfig.owners?.map(owner=>{
  const binding=parseRouteRoster(owner)
  if(binding&&updates.has(binding.name))return '@roster:'+binding.type+':'+updates.get(binding.name)
  if(!owner||owner.startsWith('@')||!updates.has(owner))return owner
  return updates.get(owner)
 })
 const locations=driveConfig.locations
 const profiles=locations?originalNames.map(name=>locations.profiles?.[previousNames.indexOf(name)]||''):null
 if(JSON.stringify(owners)===JSON.stringify(driveConfig.owners)&&(!locations||JSON.stringify(profiles)===JSON.stringify(locations.profiles)))return
 const data={...driveConfig,owners,...(locations?{locations:{...locations,profiles}}:{})}
 try{localStorage.setItem(driveStorage,JSON.stringify(data))}
 catch{notice('De nieuwe profielen zijn opgeslagen. Routekoppelingen konden niet worden bijgewerkt.');return}
 applyDriveConfig(data)
}
function applyDriveConfig(data){
 driveConfig=data;driveVersion++;drivePending=new Set();driveResults=[];drivePanel=null;drivePoints.clear()
}
function sharedDrives(raw){
 const p=migrateDrives(JSON.parse(raw))
 if(p.routeCount!==undefined&&(!Number.isInteger(p.routeCount)||p.routeCount<2||p.routeCount>maxDriveRoutes))throw Error()
 const count=driveCount(p),fields=Object.fromEntries(driveFields(count).map(k=>[k,p[k]??'']))
 if(Object.values(fields).some(v=>typeof v!=='string')||!Array.isArray(p.schedule)||p.schedule.length!==count||p.schedule.some(row=>!Array.isArray(row)||row.length!==5||row.some(v=>!['out','back','both','off'].includes(v))))throw Error()
 const windows=p.windows??[]
 if(!Array.isArray(windows)||windows.length>count*2||windows.some(w=>w!==null&&(!Array.isArray(w)||w.length!==2||w.some(t=>typeof t!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))||w[0]>=w[1])))throw Error()
 const owners=p.owners
 if(owners!==undefined&&(!Array.isArray(owners)||owners.length!==count||owners.some(x=>typeof x!=='string')))throw Error()
 const locations=p.locations??{home:'',profiles:[]}
 if(!locations||typeof locations.home!=='string'||locations.home.length>250||!Array.isArray(locations.profiles)||locations.profiles.length>20||locations.profiles.some(x=>typeof x!=='string'||x.length>250))throw Error()
 return JSON.stringify({...fields,routeCount:count,schedule:p.schedule,windows,owners,locations:{home:locations.home,profiles:locations.profiles}})
}
function drivePeriod(d=new Date(),pairs=drivePairs(driveConfig,d)){return d.toDateString()+(d.getHours()<12?'am':'pm')+':'+pairs.map(pair=>pair[3]).join(',')}
function parseRouteTags(value){
 const tags=value.trim().normalize('NFC').toLowerCase().split(/[\s,]+/)
 return tags.every(tag=>/^#[\p{L}\p{N}_-]+$/u.test(tag))?tags:null
}
function driveAgenda(day){
 const cancellations=cancelledCare()[day]||[]
 return items.filter(event=>!event.trip&&event.date===day&&!event.sick&&!hiddenEvent(event.notes)
  &&!(isCareEvent(event)&&cancellations.includes(careRef(event)))).map(event=>{
   const notes=(event.notes||'').normalize('NFC').toLowerCase()
   return new Set(Array.from(notes.matchAll(/(?:^|[^#\p{L}\p{N}_])(?<tag>#[\p{L}\p{N}_-]+)/gu),match=>match.groups.tag))
 })
}
function drivePairs(c,d=new Date()){
 if(!c||!driveWeekday(d))return []
 const pairs=[]
 const day=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
 let agendaTags
 for(const n of driveNumbers(driveCount(c))){
  const owner=c.owners?.[n-1]
  if(owner==='@oppas'||owner?.startsWith('@tags:')){
   const tags=owner==='@oppas'?['#oppas','#route']:parseRouteTags(owner.slice(6))
   agendaTags??=driveAgenda(day)
   if(!tags||!agendaTags.some(eventTags=>tags.every(tag=>eventTags.has(tag))))continue
  }else if(owner){
   const binding=parseRouteRoster(owner)
   const profile=people.findIndex(([name])=>name===(binding?.name||owner))
   if(profile<0||rosterTypes[profile]!==(binding?.type||'work'))continue
   const plan=activePlan(profile)
   if(plan?.sick?.[day]===true||plan?.changes?.[day]?.length===0)continue
   if(binding){
    const blocks=partsFor(plan,day)
    if(binding.type==='work'?!blocks.some(part=>part[2]==='office'):!blocks.length)continue
   }
  }
  if(!c['from'+n]||!c['to'+n])continue
  const choice=c.schedule[n-1]?.[d.getDay()-1]
  const a=c['from'+n],b=c['to'+n]
  if(d.getHours()<12&&(choice==='both'||choice==='out'))pairs.push([a,b,'Route '+n+' · Heen',2*n-2])
  if(d.getHours()>=12&&(choice==='both'||choice==='back'))pairs.push([b,a,'Route '+n+' · Terug',2*n-1])
 }
 return pairs
}
function driveRefreshMs(pair,d=new Date()){
 const m=d.getHours()*60+d.getMinutes()
 const w=driveConfig.windows?.[pair[3]]
 return w&&minutes(w[0])<=m&&m<minutes(w[1])?60000:900000
}
function editDriveWindows(saved=driveConfig?.windows){
 const box=document.getElementById('driveWindows')
 box.innerHTML=''
 for(let i=0;i<driveEditCount*2;i++){
  const row=document.createElement('div'),label='Route '+(1+(i>>1))+(i%2?' terug':' heen')
  row.className='driveGrid'
  row.innerHTML='<span>'+label+'</span>'+['van','tot'].map(t=>'<input type="time" aria-label="'+label+' '+t+'">').join('')+'<button type="button" aria-label="'+label+' wissen">Wis</button>'
  const [a,b]=row.querySelectorAll('input')
  const w=saved?.[i]
  a.min=i%2?'12:00':'00:00';a.max=i%2?'23:59':'11:59'
  b.min=i%2?'12:01':'00:01';b.max=i%2?'23:59':'12:00'
  a.value=w?.[0]||'';b.value=w?.[1]||''
  row.querySelector('button').onclick=()=>{a.value=b.value='';readDriveWindows()}
  box.append(row)
 }
 driveForm.oninput=readDriveWindows
 readDriveWindows()
}
function readDriveWindows(){
 const form=driveForm.elements
 const windows=Array.from(document.getElementById('driveWindows').children,row=>{
  const [a,b]=row.querySelectorAll('input')
  a.required=!!b.value;b.required=!!a.value
  b.setCustomValidity(a.value&&b.value&&a.value>=b.value?'Kies een eindtijd na de begintijd.':'')
  return a.value&&b.value?[a.value,b.value]:null
 })
 const today=new Date(),month=today.getMonth()
 let total=0
 for(let d=new Date(today.getFullYear(),month,1,12);d.getMonth()===month;d.setDate(d.getDate()+1)){
  if(!driveWeekday(d))continue
  windows.forEach((w,i)=>{
   const n=1+(i>>1),day=form['driveDay'+n+'_'+(d.getDay()-1)].value
   if(!form['from'+n]?.value.trim()||!form['to'+n]?.value.trim())return
   if(day!=='both'&&day!==(i%2?'back':'out'))return
   const fast=w?Math.max(0,minutes(w[1])-minutes(w[0])):0
   total+=fast+Math.ceil((720-fast)/15)
  })
 }
 const info=document.getElementById('driveUsage')
 info.textContent='Schatting voor '+today.toLocaleDateString('nl-NL',{month:'long'})+' bij continu beeld op één apparaat: '+total.toLocaleString('nl-NL')+' van 20.000 gratis routeaanvragen. Handmatig verversen en andere apparaten tellen extra mee.'+(total>20000?' Verkort de tijdvakken om onder de limiet te blijven.':'')
 info.style.color=total>20000?'#a02f24':''
 return windows
}
function driveURL(pair){
 return 'https://www.google.com/maps/dir/?'+new URLSearchParams({api:'1',origin:pair[0],destination:pair[1],travelmode:'driving'})
}
function driveWeekday(d){return d.getDay()>0&&d.getDay()<6}
const drivePoints=new Map()
async function tomRequest(path,params,token){
 const request=await fetch('https://api.tomtom.com/'+path+'?'+new URLSearchParams({...params,key:token}),{cache:'no-store',signal:AbortSignal.timeout(15000)})
 if(!request.ok)throw Error([401,403].includes(request.status)?'Controleer je TomTom-sleutel en API-toegang.':request.status===429?'TomTom-limiet bereikt.':'Route niet beschikbaar.')
 return request.json()
}
function drivePoint(address,token){
 if(!drivePoints.has(address)){
  const request=tomRequest('search/2/geocode/'+encodeURIComponent(address)+'.json',{limit:1,language:'nl-NL',lat:52.1,lon:5.3},token).then(data=>{
   const point=data.results?.[0]?.position
   if(!Number.isFinite(point?.lat)||!Number.isFinite(point.lon))throw Error('Controleer het adres.')
   return point.lat+','+point.lon
  }).catch(err=>{if(drivePoints.get(address)===request)drivePoints.delete(address);throw err})
  drivePoints.set(address,request)
 }
 return drivePoints.get(address)
}
function crashSections(route){
 const points=route.legs?.[0]?.points||[]
 return (route.sections||[]).filter(s=>s.sectionType==='TRAFFIC'&&s.tec?.causes?.some(c=>c.mainCauseCode===2)).map(s=>{
  const start=points[s.startPointIndex],end=points[s.endPointIndex]
  return {id:s.eventId,points:[start,end].filter(p=>Number.isFinite(p?.longitude)&&Number.isFinite(p?.latitude))}
 })
}
function crashLabel(p){
 const road=p?.roadNumbers?.filter(Boolean).join(' / ')
 const area=p?.from&&p?.to&&p.from!==p.to?' tussen '+p.from+' en '+p.to:p?.from||p?.to?' bij '+(p.from||p.to):''
 return 'Ongeval'+(road?' op de '+road:area?'':' op je route')+area
}
async function locateCrashes(results,token){
 const crashes=results.flatMap(x=>x.value?.crashes||[]).filter(c=>c.id&&c.points.length)
 if(!crashes.length)return
 const pts=crashes.flatMap(c=>c.points),xs=pts.map(p=>p.longitude),ys=pts.map(p=>p.latitude)
 const bbox=[Math.min(...xs)-.003,Math.min(...ys)-.003,Math.max(...xs)+.003,Math.max(...ys)+.003].join(',')
 const data=await tomRequest('traffic/services/5/incidentDetails',{bbox,language:'nl-NL',categoryFilter:1,timeValidityFilter:'present',fields:'{incidents{properties{id,iconCategory,from,to,roadNumbers}}}'},token)
 for(const c of crashes){
  const matches=data.incidents?.filter(x=>x?.properties?.iconCategory===1&&x.properties.id?.endsWith(c.id))
  if(matches?.length===1)c.label=crashLabel(matches[0].properties)
 }
}
function crashHTML(r){
 return [...new Set((r?.crashes||[]).map(c=>c.label||'Ongeval op je route'))].map(label=>'<div class="driveCrash">⚠ '+esc(label)+'</div>').join('')
}
async function liveDrive([a,b],token,visible){
 const points=await Promise.all([a,b].map(address=>drivePoint(address,token)))
 if(!visible())return null
 const data=await tomRequest('routing/1/calculateRoute/'+points.join(':')+'/json',{traffic:true,travelMode:'car',routeRepresentation:'polyline',sectionType:'traffic'},token)
 const r=data.routes?.[0]?.summary
 if(!Number.isFinite(r?.travelTimeInSeconds))throw Error('Geen reistijd beschikbaar.')
 return {crashes:crashSections(data.routes[0]),minutes:Math.round(r.travelTimeInSeconds/60),delay:Number.isFinite(r.trafficDelayInSeconds)?Math.round(r.trafficDelayInSeconds/60):null}
}
function mountDrives(d=new Date(),pairs=drivePairs(driveConfig,d)){
 const slot=document.getElementById('driveSlot')
 if(!slot)return
 const period=drivePeriod(d,pairs)
 if(drivePanelPeriod!==period){
  const visibleIds=pairs.map(pair=>pair[3])
  if(drivePanelPeriod.split(':')[0]!==period.split(':')[0])driveResults=[]
  else driveResults.forEach((_,id)=>{if(!visibleIds.includes(id))delete driveResults[id]})
  driveVersion++;drivePending=new Set();drivePanel=null
  drivePanelPeriod=period
  slot.replaceChildren()
 }
 if(driveConfig&&!pairs.length)return
 if(!drivePanel){
  drivePanel=document.createElement('section')
  drivePanel.id='drives'
  drivePanel.innerHTML='<div class="briefHead"><h2>Actuele reistijd</h2>'+(driveConfig?'':'<button onclick="editDrives()">Routes instellen</button>')+'</div>'
  if(driveConfig){
   drivePanel.insertAdjacentHTML('beforeend','<div class="driveTabs"></div><small role="status"></small>')
   renderDrives(pairs)
  }
 }
 slot.append(drivePanel)
 if(!document.hidden&&!driveEditor.open)refreshDrives(-1,d,pairs)
}
function renderDrives(pairs){
 drivePanel.querySelector('.driveTabs').innerHTML=pairs.map((pair,i)=>{
  const result=driveResults[pair[3]],r=result?.value
  const delay=r?.delay
  const status=delay==null?'—':delay>0?'+'+delay+' min':'+0 min'
  const error=result?.reason?.message
  const detail=r?'<strong>'+r.minutes+' min</strong><b title="Vertraging" style="color:'+(delay>9?'#a02f24':delay>0?'#874909':'#21634e')+'">'+status+'</b>':result?'<span>'+esc(result.reason?.name==='Error'?error:'TomTom niet bereikbaar.')+'</span>':''
  const refresh=driveConfig.tomKey?'<button class="driveReload" aria-label="'+pair[2]+' verversen" onclick="refreshDrives('+i+')" '+(drivePending.has(i)?'disabled>…':'>↻')+'</button>':''
  return '<div class="driveItem"><a title="'+esc(pair[0]+' → '+pair[1]+' · Google Maps').replaceAll('"','&quot;')+'" href="'+esc(driveURL(pair))+'" target="_blank" rel="noopener noreferrer"><span>'+esc(pair[0])+'</span> → <span>'+esc(pair[1])+'</span></a>'+detail+refresh+crashHTML(r)+'</div>'
 }).join('')
 drivePanel.querySelector('small').textContent=!driveConfig.tomKey?'Voeg een TomTom-sleutel toe voor live verkeer.':''
}
function driveVisible(i){
 if(!isHome||dashboard.hidden||document.hidden||!drivePanel?.isConnected||drivePanelPeriod!==drivePeriod()||document.querySelector('dialog[open]'))return false
 const card=drivePanel.querySelectorAll('.driveItem')[i]
 if(!card)return false
 const rect=card.getBoundingClientRect()
 let top=0,bottom=innerHeight,left=0,right=innerWidth
 for(let el=card.parentElement;el;el=el.parentElement){
  const css=getComputedStyle(el),box=el.getBoundingClientRect()
  if(css.overflowY!=='visible'){top=Math.max(top,box.top);bottom=Math.min(bottom,box.bottom)}
  if(css.overflowX!=='visible'){left=Math.max(left,box.left);right=Math.min(right,box.right)}
 }
 return Math.min(rect.bottom,bottom)>Math.max(rect.top,top)&&Math.min(rect.right,right)>Math.max(rect.left,left)
}
async function refreshDrives(only=-1,d=new Date(),pairs=drivePairs(driveConfig,d)){
 if(!driveConfig?.tomKey||!drivePanel?.isConnected)return
 if(drivePanelPeriod!==drivePeriod(d,pairs))return mountDrives(d,pairs)
 const version=driveVersion,now=Date.now()
 const ids=pairs.map((_,i)=>i).filter(i=>!drivePending.has(i)&&driveVisible(i)&&(only===-1?now-(driveResults[pairs[i][3]]?.stamp||0)>=driveRefreshMs(pairs[i]):only===i))
 if(!ids.length)return
 ids.forEach(i=>drivePending.add(i));renderDrives(pairs)
 const batch=await Promise.allSettled(ids.map(i=>liveDrive(pairs[i],driveConfig.tomKey,()=>version===driveVersion&&driveVisible(i))))
 if(version!==driveVersion)return
 if(drivePanelPeriod!==drivePeriod())return mountDrives()
 batch.forEach((result,j)=>{
  if(result.value!==null)driveResults[pairs[ids[j]][3]]={...result,stamp:now}
 })
 ids.forEach(i=>drivePending.delete(i));renderDrives(pairs)
 const shown=ids.filter(driveVisible).map(i=>driveResults[pairs[i][3]]).filter(Boolean)
 if(shown.some(x=>x.value?.crashes?.length)){
  try{await locateCrashes(shown,driveConfig.tomKey)}catch{return}
  if(version===driveVersion&&drivePanelPeriod===drivePeriod())renderDrives(pairs)
 }
}
function checkDrives(){
 if(document.hidden)return
 const d=new Date(),pairs=drivePairs(driveConfig,d)
 if(drivePanelPeriod!==drivePeriod(d,pairs))return mountDrives(d,pairs)
 if(!driveEditor.open)refreshDrives(-1,d,pairs)
}

function installDriveRoutes(){
 try{driveConfig=JSON.parse(localStorage.getItem(driveStorage))}catch{}
 driveConfig=migrateDrives(driveConfig)
 driveForm.onsubmit=e=>{
  e.preventDefault()
  const data=driveDraft()
  for(const n of driveNumbers(driveEditCount))if(Boolean(data['from'+n])!==Boolean(data['to'+n]))return notice('Vul voor route '+n+' beide adressen in of laat ze allebei leeg.')
  if(data.owners.some(owner=>owner.startsWith('@tags:')&&!parseRouteTags(owner.slice(6))))return notice('Vul voor de tagroute geldige tags in, zoals #sport #halen.')
  if(driveFields(2).slice(0,4).some(k=>!data[k]))return notice('Vul voor route 1 en 2 beide adressen in.')
  try{localStorage.setItem(driveStorage,JSON.stringify(data))}catch{return notice('Opslaan lukt niet.')}
  driveEditor.close()
  applyDriveConfig(data);scheduleCloud()
  if(isHome&&namesDialog.hidden)home()
 }
 document.addEventListener('visibilitychange',checkDrives)
 let driveScrollTimer
 document.addEventListener('scroll',()=>{
  if(!drivePanel?.isConnected)return
  clearTimeout(driveScrollTimer)
  driveScrollTimer=setTimeout(checkDrives,300)
 },true)
}
