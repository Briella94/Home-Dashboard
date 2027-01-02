const addressKey='thuis.addressbook.v1'
let addressContacts=[],addressIndex=-1,addressView='contacts',addressLocationFilter='all'
const bytesTo64=bytes=>btoa(Array.from(bytes,b=>String.fromCharCode(b)).join(''))
const bytesFrom64=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0))
const parcelServices=['PostNL','DHL','DPD','UPS','Budbee','Homerr','GLS','InPost','Mondial Relay','Vinted Go','De Buren','Amazon Hub','FedEx']
const contactTypes={contact:{name:'Contact',view:'contacts'},company:{name:'Bedrijf / winkel / zorg / restaurant',view:'companies'},location:{name:'Locatie',view:'locations'}}
const companyCategories={company:{name:'Bedrijf',view:'companies'},shop:{name:'Winkel',view:'shops'},care:{name:'Zorginstelling',view:'care'},restaurant:{name:'Restaurant',view:'restaurants'}}
const addressLocationFilters={all:{label:'Alle',singular:'locatie',type:'company',category:'company'},companies:{label:'Bedrijven',singular:'bedrijf',type:'company',category:'company'},shops:{label:'Winkels',singular:'winkel',type:'company',category:'shop'},care:{label:'Zorginstellingen',singular:'zorginstelling',type:'company',category:'care'},restaurants:{label:'Restaurants',singular:'restaurant',type:'company',category:'restaurant'},locations:{label:'Overig',singular:'locatie',type:'location'}}
const inferredContactType=({company,location})=>location?'location':typeof company==='string'&&company.trim()?'company':'contact'
const contactTypeOf=contact=>Object.hasOwn(contactTypes,contact.type)?contact.type:inferredContactType(contact)
const companyCategoryOf=contact=>typeof contact.companyCategory==='string'&&Object.hasOwn(companyCategories,contact.companyCategory)?contact.companyCategory:'company'
const contactViewOf=contact=>contactTypeOf(contact)==='company'?companyCategories[companyCategoryOf(contact)].view:contactTypes[contactTypeOf(contact)].view
const contactFields={company:120,locationName:120,locationType:80,firstName:60,prefix:30,lastName:80,familyMembers:250,dogs:160,cats:160,address:300,phone:40,email:120,personPhone:40,personEmail:120,openingHours:700,notes:500}
const validContactAdults=value=>value==null||Array.isArray(value)&&value.length<=20&&value.every(adult=>typeof adult==='string'&&adult.length<=60||adult&&typeof adult.name==='string'&&adult.name.length<=60&&(adult.prefix==null||typeof adult.prefix==='string'&&adult.prefix.length<=30)&&(adult.lastName==null||typeof adult.lastName==='string'&&adult.lastName.length<=80)&&typeof adult.birthday==='string'&&(adult.birthday===''||/^\d{4}-\d\d-\d\d$/.test(adult.birthday))&&(adult.phone==null||typeof adult.phone==='string'&&adult.phone.length<=40)&&(adult.email==null||typeof adult.email==='string'&&adult.email.length<=120))
const validContactChildren=value=>value==null||Array.isArray(value)&&value.length<=20&&value.every(child=>child&&typeof child.name==='string'&&child.name.length<=60&&typeof child.birthday==='string'&&(child.birthday===''||/^\d{4}-\d\d-\d\d$/.test(child.birthday)))
function validContacts(value){
 return Array.isArray(value)&&value.length<=500&&value.every(contact=>contact&&Object.entries(contactFields).every(([key,max])=>contact[key]==null||typeof contact[key]==='string'&&contact[key].length<=max)&&validContactAdults(contact.adults)&&validContactChildren(contact.children)&&(contact.parcelServices==null||Array.isArray(contact.parcelServices)&&contact.parcelServices.length<=parcelServices.length&&contact.parcelServices.every(service=>parcelServices.includes(service)))&&(contact.family==null||typeof contact.family==='boolean')&&(contact.emergency==null||typeof contact.emergency==='boolean')&&(contact.location==null||typeof contact.location==='boolean')&&(contact.type==null||Object.hasOwn(contactTypes,contact.type))&&(contact.name==null||typeof contact.name==='string'&&contact.name.length<=80))
}
function normalizeContact(contact={}){
 const type=contactTypeOf(contact),location=type==='location'
 const explicitType=type===inferredContactType({location,company:contact.company})?{}:{type}
 const legacyAdults=typeof contact.familyMembers==='string'?contact.familyMembers.split(/\s*(?:,|&)\s*/).filter(Boolean):[]
 const adults=(Array.isArray(contact.adults)?contact.adults:legacyAdults).slice(0,20).map(adult=>({name:typeof adult==='string'?adult.trim().slice(0,60):typeof adult?.name==='string'?adult.name.trim().slice(0,60):'',prefix:typeof adult==='object'&&typeof adult?.prefix==='string'?adult.prefix.trim().slice(0,30):'',lastName:typeof adult==='object'&&typeof adult?.lastName==='string'?adult.lastName.trim().slice(0,80):'',birthday:typeof adult==='object'&&typeof adult?.birthday==='string'&&/^\d{4}-\d\d-\d\d$/.test(adult.birthday)?adult.birthday:'',phone:typeof adult?.phone==='string'?adult.phone.trim().slice(0,40):'',email:typeof adult?.email==='string'?adult.email.trim().slice(0,120):''})).filter(adult=>adult.name||adult.prefix||adult.lastName||adult.birthday||adult.phone||adult.email)
 const children=Array.isArray(contact.children)?contact.children.slice(0,20).map(child=>({name:typeof child?.name==='string'?child.name.trim().slice(0,60):'',birthday:typeof child?.birthday==='string'&&/^\d{4}-\d\d-\d\d$/.test(child.birthday)?child.birthday:''})).filter(child=>child.name||child.birthday):[]
 const services=Array.isArray(contact.parcelServices)?parcelServices.filter(service=>contact.parcelServices.includes(service)):[]
 return {...Object.fromEntries(Object.keys(contactFields).map(key=>[key,key==='familyMembers'?'':typeof contact[key]==='string'?contact[key].trim():key==='lastName'&&typeof contact.name==='string'?contact.name.trim():'' ])),adults,children,parcelServices:services,family:contact.family===true,emergency:contact.emergency===true,location,...(type==='company'?{companyCategory:companyCategoryOf(contact)}:{}),...explicitType}
}
const contactCollator=new Intl.Collator('nl-NL',{sensitivity:'base',numeric:true})
const personName=contact=>[contact.firstName,contact.prefix,contact.lastName].filter(Boolean).join(' ')
const adultContactName=adult=>typeof adult==='string'?adult:[adult?.name,adult?.prefix,adult?.lastName].filter(Boolean).join(' ')
const familyName=contact=>['Familie',contact.prefix,contact.lastName].filter(Boolean).join(' ')
function childContactName(child,now=new Date()){
 if(!child.name||!child.birthday)return child.name
 const [year,month,day]=child.birthday.split('-').map(Number)
 let age=now.getFullYear()-year
 if(now.getMonth()+1<month||now.getMonth()+1===month&&now.getDate()<day)age--
 if(age===0){
  let months=(now.getFullYear()-year)*12+now.getMonth()+1-month
  if(now.getDate()<day)months--
  months=Math.max(0,months)
  return child.name+' ('+months+' '+(months===1?'maand':'maanden')+')'
 }
 return child.name+(age>0&&age<30?' ('+age+' jaar)':'')
}
function joinContactNames(names){
 names=names.filter(Boolean)
 return names.length<2?names[0]||'':names.slice(0,-1).join(', ')+' & '+names.at(-1)
}
function familyContactLine(contact){
 return joinContactNames([...(contact.adults||[]).map(adultContactName),...(contact.children||[]).map(child=>childContactName(child))])
}
const regularContactNames=contact=>[personName(contact),...(contact.adults||[]).map(adultContactName)].filter(Boolean)
const formalPersonName=contact=>[contact.lastName,[contact.prefix,contact.firstName].filter(Boolean).join(' ')].filter(Boolean).join(', ')
const contactTitleText=contact=>contactTypeOf(contact)==='location'?contact.locationName||'Naamloze locatie'
 :contactTypeOf(contact)==='company'?contact.company||'Naamloos bedrijf'
 :(contact.family?familyName(contact):joinContactNames(regularContactNames(contact)))||'Naamloos contact'
const contactPersonLine=contact=>contactTypeOf(contact)==='company'?joinContactNames(regularContactNames(contact))
 :contactTypeOf(contact)==='contact'&&contact.family?familyContactLine(contact):''
function compareContacts(a,b){
 const left=a.location?[a.locationName]:contactTypeOf(a)==='company'?[a.company,a.lastName,a.prefix,a.firstName]:[a.lastName,a.prefix,a.firstName,a.company]
 const right=b.location?[b.locationName]:contactTypeOf(b)==='company'?[b.company,b.lastName,b.prefix,b.firstName]:[b.lastName,b.prefix,b.firstName,b.company]
 for(let i=0;i<left.length;i++){const order=contactCollator.compare(left[i]||'\uffff',right[i]||'\uffff');if(order)return order}
 return 0
}
async function addressKeyFromPin(pin,salt){
 const raw=await crypto.subtle.importKey('raw',new TextEncoder().encode(pin),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:250000},raw,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
function addressDatabase(){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open('thuis.secure.v1',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('keys')
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 })
}
async function addressDeviceKey(){
 const db=await addressDatabase()
 const existing=await new Promise((resolve,reject)=>{
  const request=db.transaction('keys').objectStore('keys').get('address')
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
 })
 if(existing)return existing
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
 await new Promise((resolve,reject)=>{
  const transaction=db.transaction('keys','readwrite')
  transaction.objectStore('keys').put(key,'address')
  transaction.oncomplete=resolve
  transaction.onerror=()=>reject(transaction.error)
 })
 return key
}
async function encryptedAddressBook(contacts){
 const key=await addressDeviceKey(),iv=crypto.getRandomValues(new Uint8Array(12))
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(JSON.stringify(contacts)))
 return {v:2,iv:bytesTo64(iv),data:bytesTo64(new Uint8Array(data))}
}
function storedAddressBook(){
 try{return JSON.parse(localStorage.getItem(addressKey)||'null')}catch{return null}
}
function addressGate(){
 head.innerHTML='<div class="refreshTitle"><h1>Adresboek</h1>'+refreshIcon+'</div>'
 board.innerHTML='<section class="addressGate"><h2>Oud adresboek omzetten</h2><p>Voer eenmalig de eerdere pincode in. Daarna opent het adresboek zonder vergrendeling.</p><form onsubmit="event.preventDefault();unlockAddressBook()"><label>Pincode<input id="addressPin" type="password" inputmode="numeric" pattern="[0-9]{4,8}" minlength="4" maxlength="8" autocomplete="off" required autofocus></label><p id="addressError" role="status"></p><button class="primary">Omzetten</button><button type="button" onclick="resetAddressBook()">Oud adresboek wissen</button></form></section>'
 document.getElementById('addressPin')?.focus()
}
async function unlockAddressBook(){
 const pin=document.getElementById('addressPin')?.value||''
 const error=document.getElementById('addressError')
 if(!/^\d{4,8}$/.test(pin)){error.textContent='Gebruik 4 tot 8 cijfers.';return}
 try{
  const saved=storedAddressBook()
  if(saved?.v!==1)throw Error()
  const key=await addressKeyFromPin(pin,bytesFrom64(saved.salt))
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytesFrom64(saved.iv)},key,bytesFrom64(saved.data))
  const contacts=JSON.parse(new TextDecoder().decode(plain))
  if(!validContacts(contacts))throw Error()
  await writeAddressBook(contacts.map(normalizeContact));scheduleAddressSync();renderAddressBook()
 }catch{error.textContent='Onjuiste pincode of beschadigd adresboek.'}
}
function resetAddressBook(){
 if(!confirm('Het oude adresboek definitief wissen? Dit kan niet ongedaan worden gemaakt.'))return
 try{localStorage.removeItem(addressKey)}catch{return}
 addressContacts=[];setEmergencyButton(addressContacts);scheduleAddressSync();renderAddressBook()
}
async function readAddressBook(){
 const saved=storedAddressBook()
 if(!saved)return []
 if(saved.v===1)return null
 if(saved.v!==2||typeof saved.iv!=='string'||typeof saved.data!=='string')throw Error()
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytesFrom64(saved.iv)},await addressDeviceKey(),bytesFrom64(saved.data))
 const contacts=JSON.parse(new TextDecoder().decode(plain))
 if(!validContacts(contacts))throw Error()
 return contacts.map(normalizeContact)
}
async function writeAddressBook(contacts){
 const normalized=contacts.map(normalizeContact)
 localStorage.setItem(addressKey,JSON.stringify(await encryptedAddressBook(normalized)))
 addressContacts=normalized
 setEmergencyButton(normalized)
}
function addressLink(label,value,kind,bare=false){
 if(!value)return ''
 const href=kind==='phone'?'tel:'+encodeURIComponent(value):kind==='email'?'mailto:'+encodeURIComponent(value):'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(value)
 return '<p><a href="'+href+'" '+(kind==='address'?'target="_blank" rel="noopener noreferrer"':'')+'>'+(bare?'':esc(label)+': ')+esc(value)+'</a></p>'
}
const addressAlphabet=['0-9',...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
function addressGroupKey(contact){
 const value=(contact.locationName||contact.company||contact.lastName||contact.firstName||contactTitleText(contact)).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase()
 return /^\d/.test(value)?'0-9':/^[A-Z]/.test(value)?value[0]:'#'
}
const addressGroupId=key=>'address-group-'+(key==='#'?'other':key.toLowerCase())
const openingDays=[['Ma','Maandag'],['Di','Dinsdag'],['Wo','Woensdag'],['Do','Donderdag'],['Vr','Vrijdag'],['Za','Zaterdag'],['Zo','Zondag']]
const openingDayIndex={ma:0,di:1,wo:2,do:3,vr:4,za:5,zo:6}
const openingDayToken='(?:ma(?:andag)?|di(?:nsdag)?|wo(?:ensdag)?|do(?:nderdag)?|vr(?:ijdag)?|za(?:terdag)?|zo(?:ndag)?)'
const openingLinePattern=new RegExp('^('+openingDayToken+')(?:\\s*[–—-]\\s*('+openingDayToken+'))?\\s*:?\\s+(.+)$','i')
function parseOpeningHours(value=''){
 const days=Array(7).fill(''),extra=[]
 for(const line of String(value).split(/\r?\n/).map(line=>line.trim()).filter(Boolean)){
  const match=line.match(openingLinePattern)
  if(!match){extra.push(line);continue}
  const start=openingDayIndex[match[1].slice(0,2).toLowerCase()],end=match[2]?openingDayIndex[match[2].slice(0,2).toLowerCase()]:start
  if(start==null||end==null||end<start){extra.push(line);continue}
  for(let day=start;day<=end;day++)days[day]=match[3].trim()
 }
 return {days,extra:extra.join(' / ')}
}
// Opening status is based on the saved weekly schedule, not live business data.
function openingIntervals(value){
 const text=String(value||'').trim().toLowerCase()
 if(!text)return null
 if(/^(gesloten|dicht|niet open)$/.test(text))return []
 if(/^(24\s*\/\s*7|24\s*(?:uur|u)(?:\s*open)?|dag en nacht|hele dag(?: open)?|doorlopend|altijd open)$/.test(text))return [[0,1440]]
 const intervals=[]
 for(const segment of text.split(/\s*(?:[,;/]|\ben\b)\s*/)){
  const match=segment.trim().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(?:uur|u)?\s*(?:[-–—]|tot)\s*(\d{1,2})(?:[:.](\d{2}))?\s*(?:uur|u)?$/)
  if(!match)return null
  const toMinutes=(h,m)=>Number(h)*60+Number(m||0)
  const start=toMinutes(match[1],match[2]),end=toMinutes(match[3],match[4])
  if(start>=1440||end>1440||Number(match[2]||0)>=60||Number(match[4]||0)>=60||start===end)return null
  intervals.push([start,end<start?end+1440:end])
 }
 return intervals
}
function openingStatusFor(value,now=new Date()){
 const parsed=parseOpeningHours(value)
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Amsterdam',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]))
 const day=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(parts.weekday)
 const minute=Number(parts.hour)*60+Number(parts.minute)
 const today=openingIntervals(parsed.days[day]),previous=openingIntervals(parsed.days[(day+6)%7])
 if(previous?.some(([start,end])=>end>1440&&minute<end-1440))return 'open'
 if(today===null)return null
 return today.some(([start,end])=>minute>=start&&minute<end)?'open':'closed'
}
function openingStatusHTML(value,now=new Date()){
 if(!value)return ''
 const status=openingStatusFor(value,now)
 return '<span class="openingStatus" data-opening-hours="'+encodeURIComponent(value)+'" data-status="'+(status||'')+'" title="Volgens de opgeslagen reguliere openingstijden"'+(status?'':' hidden')+'>'+(status==='open'?'Open':status==='closed'?'Gesloten':'')+'</span>'
}
function refreshEmergencyOpeningStatus(now=new Date()){
 if(!emergencyDialog.open)return
 emergencyList.querySelectorAll('[data-opening-hours]').forEach(badge=>{
  const status=openingStatusFor(decodeURIComponent(badge.dataset.openingHours),now)
  badge.dataset.status=status||''
  badge.textContent=status==='open'?'Open':status==='closed'?'Gesloten':''
  badge.hidden=!status
 })
}
function companyPeople(contact){
 return [{name:personName(contact),phone:contact.personPhone,email:contact.personEmail},...(contact.adults||[]).map(adult=>({name:adultContactName(adult),phone:adult.phone,email:adult.email}))].filter(person=>person.name||person.phone||person.email)
}
function companyPeopleHTML(contact){
 const people=companyPeople(contact)
 return people.length?'<div class="companyPeople"><h3>Contactpersonen</h3>'+people.map(person=>'<div class="companyPerson">'+(person.name?'<strong>'+esc(person.name)+'</strong>':'')+addressLink('Telefoon',person.phone,'phone',true)+addressLink('E-mail',person.email,'email',true)+'</div>').join('')+'</div>':''
}
function setContactOpeningHours(value){
 const parsed=parseOpeningHours(value)
 contactOpeningHours.querySelectorAll('[data-opening-day]').forEach((input,index)=>input.value=parsed.days[index]||'')
 contactOpeningHoursExtra.value=parsed.extra
}
function readContactOpeningHours(){
 const lines=Array.from(contactOpeningHours.querySelectorAll('[data-opening-day]'),(input,index)=>input.value.trim()?openingDays[index][0]+' '+input.value.trim():'').filter(Boolean)
 const extra=contactOpeningHoursExtra.value.trim();if(extra)lines.push(extra)
 return lines.join('\n')
}
function openingHoursHTML(value,withStatus=false){
 const parsed=parseOpeningHours(value),rows=parsed.days.map((hours,index)=>hours?'<dt>'+openingDays[index][0]+'</dt><dd>'+esc(hours)+'</dd>':'').join('')+(parsed.extra?'<dt>Info</dt><dd>'+esc(parsed.extra)+'</dd>':'')
 return '<div class="openingHours">'+(withStatus?'<div class="emergencyHoursHeading">'+openingStatusHTML(value)+'<h3>Openingstijden</h3></div>':'<h3>Openingstijden</h3>')+'<dl class="openingHoursGrid">'+rows+'</dl></div>'
}
const dogContactIcon=uiIcon('dog')
const catContactIcon=uiIcon('cat')
const parcelBadgesHTML=services=>services?.length?'<div class="locationServiceBadges">'+services.map(service=>'<span class="parcelBadge" data-service="'+service+'">'+service+'</span>').join('')+'</div>':''
function contactCardHTML({contact,index}){
 const title=contactTitleText(contact),person=contactPersonLine(contact)
 const pets=[contact.dogs?'<span aria-label="Hond">'+dogContactIcon+esc(contact.dogs)+'</span>':'',contact.cats?'<span aria-label="Kat">'+catContactIcon+esc(contact.cats)+'</span>':''].filter(Boolean).join('')
 const organization=contactTypeOf(contact)!=='contact'
 const notes=contact.notes?'<p class="contactNotes">'+esc(contact.notes)+'</p>':''
 const badges=parcelBadgesHTML(contact.parcelServices)
 const footer=organization&&(notes||badges)?'<div class="contactDetailsFooter">'+notes+badges+'</div>':''
 const details=addressLink('Adres',contact.address,'address',true)+addressLink('Telefoon',contact.phone,'phone',true)+addressLink('E-mail',contact.email,'email',true)
 return '<section class="contactCard'+(contactTypeOf(contact)!=='contact'?' companyCard':'')+(contact.family?' familyCard':'')+'"><button class="editContact" aria-label="Wijzig '+esc(title).replaceAll('"','&quot;')+'" onclick="editContact('+index+')">Wijzig</button><h2>'+esc(title)+'</h2>'+(contact.emergency?'<span class="emergencyBadge">'+uiIcon('triangle-alert')+'Noodcontact</span>':'')+(person&&contactTypeOf(contact)!=='company'?'<p class="contactPerson">'+esc(person)+'</p>':'')+(pets?'<p class="contactPets">'+pets+'</p>':'')+'<div class="contactCardBody"><div class="contactDetails">'+details+(contactTypeOf(contact)==='company'?companyPeopleHTML(contact):'')+footer+'</div>'+(contactTypeOf(contact)!=='contact'&&contact.openingHours?openingHoursHTML(contact.openingHours):'')+'</div>'+(!organization?notes+badges:'')+'</section>'
}

const emergencyFlag=document.createElement('label')
emergencyFlag.className='emergencyFlag'
emergencyFlag.innerHTML='<input id="contactEmergency" type="checkbox">Noodcontact'
contactDialog.querySelector('.contactNameRow').after(emergencyFlag)
const companyPersonFields=document.createElement('div')
companyPersonFields.className='companyPersonFields'
companyPersonFields.hidden=true
companyPersonFields.innerHTML='<label>Telefoon contactpersoon<input id="contactPersonPhone" type="tel" maxlength="40"></label><label>E-mail contactpersoon<input id="contactPersonEmail" type="email" maxlength="120"></label>'
emergencyFlag.before(companyPersonFields)
const locationFields=document.createElement('div')
locationFields.className='locationFields'
locationFields.hidden=true
locationFields.innerHTML='<label>Naam locatie<input id="contactLocationName" maxlength="120" placeholder="Bijvoorbeeld luierafvalpunt centrum"></label>'
const parcelEditor=document.createElement('fieldset')
parcelEditor.className='locationBadgeEditor'
parcelEditor.hidden=true
parcelEditor.innerHTML='<legend>Pakketdiensten</legend><div class="locationBadgeChoices">'+parcelServices.map(service=>'<label><input type="checkbox" value="'+service+'"><span class="parcelBadge" data-service="'+service+'">'+service+'</span></label>').join('')+'</div>'
contactCompany.closest('label').before(locationFields)
const companyCategoryField=document.createElement('label')
companyCategoryField.className='companyCategoryField'
companyCategoryField.hidden=true
companyCategoryField.innerHTML='Categorie<select id="contactCompanyCategory">'+Object.entries(companyCategories).map(([key,category])=>'<option value="'+key+'">'+category.name+'</option>').join('')+'</select>'
contactCompany.closest('label').after(companyCategoryField)
const companyCategorySelect=companyCategoryField.querySelector('select')
companyCategorySelect.addEventListener('change',()=>{if(contactType.value==='company')contactTitle.textContent=companyCategories[companyCategorySelect.value].name+(addressIndex<0?' toevoegen':' wijzigen')})
contactDialog.querySelector('.contactNameRow').after(parcelEditor)
function emergencyContactHTML(contact){
 const title=contactTitleText(contact),person=contactPersonLine(contact),company=contactTypeOf(contact)==='company'
 const pets=[contact.dogs?'<span aria-label="Hond">'+dogContactIcon+esc(contact.dogs)+'</span>':'',contact.cats?'<span aria-label="Kat">'+catContactIcon+esc(contact.cats)+'</span>':''].filter(Boolean).join('')
 const phone=contact.phone?'<p class="emergencyPhone"><a href="tel:'+encodeURIComponent(contact.phone)+'">'+esc(contact.phone)+'</a></p>':''
 const route=contact.address?'<div class="emergencyActions"><a href="https://www.google.com/maps/search/?api=1&amp;query='+encodeURIComponent(contact.address)+'" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg><span>Route</span></a></div>':''
 const companyContacts=company?companyPeople(contact):[]
 const emailOnly=contact.email&&!contact.phone&&!contact.address&&!companyContacts.some(p=>p.phone||p.email)
 const hours=contact.openingHours?openingHoursHTML(contact.openingHours,true):''
 const right=phone+(contact.notes?'<p class="emergencyNotes">'+esc(contact.notes)+'</p>':'')+hours
 return '<section class="contactCard emergencyContact'+(company?' companyCard':'')+(contact.family?' familyCard':'')+(right?' hasEmergencyRight':'')+'"><div class="emergencyLayout"><div class="emergencyLeft"><div class="emergencyName"><h2>'+esc(title)+'</h2></div>'+
  (person&&!company?'<p class="contactPerson">'+esc(person)+'</p>':'')+(pets?'<p class="contactPets">'+pets+'</p>':'')+
  '<div class="contactDetails">'+addressLink('Adres',contact.address,'address',true)+parcelBadgesHTML(contact.parcelServices)+route+(emailOnly?addressLink('E-mail',contact.email,'email',true):'')+(company?companyPeopleHTML(contact):'')+'</div>'+
  (!contact.phone&&!contact.email&&!contact.address&&!companyContacts.some(p=>p.phone||p.email)?'<p>Geen telefoonnummer, e-mailadres of adres ingevuld.</p>':'')+'</div>'+
  (right?'<div class="emergencyRight">'+right+'</div>':'')+'</div></section>'
}
let emergencyButtonRevision=0
function setEmergencyButton(contacts){
 emergencyButtonRevision++
 emergencyAvailable=!!contacts?.some(contact=>contact.emergency)
 sidebarEmergencyButton.hidden=!emergencyAvailable||!tabEnabled('emergency')
}
async function refreshEmergencyButton(){
 const revision=++emergencyButtonRevision
 const contacts=await readAddressBook().catch(()=>null)
 if(revision===emergencyButtonRevision)setEmergencyButton(contacts)
}
window.addEventListener('storage',event=>{
 if(event.key===addressKey||event.key===null)refreshEmergencyButton()
})
async function openEmergencyContacts(){
 let contacts
 try{contacts=await readAddressBook()}catch{emergencyList.innerHTML='<p>Het adresboek kon niet worden geladen.</p>';emergencyDialog.showModal();return}
 if(contacts===null){emergencyList.innerHTML='<p>Zet eerst het oude adresboek om via Adresboek.</p>';emergencyDialog.showModal();return}
 contacts=contacts.filter(contact=>contact.emergency).sort(compareContacts)
 emergencyList.innerHTML=contacts.length?contacts.map(emergencyContactHTML).join(''):'<p>Er zijn nog geen noodcontacten gemarkeerd. Open een contact in het adresboek en vink <strong>Noodcontact</strong> aan.</p>'
 emergencyDialog.showModal()
}
function scrollAddressGroup(key){
 document.getElementById(addressGroupId(key))?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})
}
function addressDirectoryHTML(rows,emptyText){
 const groups=new Map()
 for(const row of rows){const key=addressGroupKey(row.contact);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row)}
 const order=[...addressAlphabet,'#']
 const content=order.filter(key=>groups.has(key)).map(key=>'<section class="addressGroup" id="'+addressGroupId(key)+'"><h2 class="addressGroupHeader">'+(key==='0-9'?'0–9':key)+'</h2><div class="addressGroupCards">'+groups.get(key).map(contactCardHTML).join('')+'</div></section>').join('')||'<section class="addressEmpty"><p>'+emptyText+'</p></section>'
 const index=addressAlphabet.map(key=>'<button type="button" aria-label="Ga naar '+(key==='0-9'?'0 tot en met 9':key)+'" onclick="scrollAddressGroup(\''+key+'\')" '+(groups.has(key)?'':'disabled')+'>'+(key==='0-9'?'0–9':key)+'</button>').join('')
 return '<div class="addressDirectory"><div class="addressGroups">'+content+'</div><div class="addressAlphabet" role="navigation" aria-label="Alfabetische index">'+index+'</div></div>'
}
function setAddressLocationFilter(filter){
 if(!Object.hasOwn(addressLocationFilters,filter))return
 addressLocationFilter=filter
 return renderAddressBook(board.querySelector('.addressTools input[type=search]')?.value||'','locations')
}
async function renderAddressBook(query='',view=addressView){
 addressView=view==='locations'?'locations':'contacts'
 if(extraTab==='address')saveCurrentView()
 board.className=addressView==='locations'?'addressBookLocations':''
 try{addressContacts=await readAddressBook()}catch{board.textContent='Het adresboek kon niet worden geladen.';return}
 if(addressContacts===null){addressGate();return}
 const addLabel=addressView==='locations'?'Locatie':'Contact'
 head.innerHTML='<div class="refreshTitle"><h1>Adresboek</h1>'+refreshIcon+'</div><button class="primary" onclick="editContact()">+ '+addLabel+'</button>'
 const addressNavigation=[['contacts','Contacten'],['locations','Locaties en openingstijden']].map(([key,label])=>'<button class="'+(addressView===key?'on':'')+'" aria-pressed="'+(addressView===key)+'" onclick="renderAddressBook(\'\',\''+key+'\')">'+label+'</button>').join('')
 const filters=addressView==='locations'?'<div class="addressFilterRow"><div class="addressLocationFilters" role="group" aria-label="Filter locaties">'+Object.entries(addressLocationFilters).map(([key,filter])=>'<button class="'+(addressLocationFilter===key?'on':'')+'" aria-pressed="'+(addressLocationFilter===key)+'" onclick="setAddressLocationFilter(\''+key+'\')">'+filter.label+'</button>').join('')+'</div></div>':''
 board.innerHTML='<div class="addressTools"><div class="addressViews">'+addressNavigation+'</div><input type="search" aria-label="Zoek in adresboek" placeholder="Zoek naam, adres of telefoon" value="'+esc(query).replaceAll('"','&quot;')+'" oninput="filterAddressBook(this.value)">'+filters+'</div><div class="addressResults"></div>'
 filterAddressBook(query)
}
function filterAddressBook(query){
 const results=board.querySelector('.addressResults')
 if(!results)return
 const term=query.trim().toLocaleLowerCase('nl-NL')
 const inView=contact=>addressView==='contacts'?contactTypeOf(contact)==='contact':contactTypeOf(contact)!=='contact'&&(addressLocationFilter==='all'||contactViewOf(contact)===addressLocationFilter)
 const rows=addressContacts.map((contact,index)=>({contact,index})).filter(({contact})=>inView(contact)&&(!term||[contactTitleText(contact),...Object.entries(contact).filter(([field])=>!['type','locationType','companyCategory'].includes(field)).map(([,value])=>value)].flatMap(value=>Array.isArray(value)?value.flatMap(item=>typeof item==='string'?item:Object.values(item)):value).some(v=>typeof v==='string'&&v.toLocaleLowerCase('nl-NL').includes(term)))).sort((a,b)=>compareContacts(a.contact,b.contact))
 const singular=addressView==='contacts'?'contact':addressLocationFilters[addressLocationFilter].singular
 const emptyText=term?'Geen resultaten gevonden.':'Voeg je eerste '+singular+' toe.'
 results.innerHTML=addressDirectoryHTML(rows,emptyText)
}

function addContactAdult(adult={}){
 if(contactAdults.children.length>=20)return
 if(typeof adult==='string')adult={name:adult,prefix:'',lastName:'',birthday:''}
 const row=document.createElement('div')
 row.className='adultContactRow'
 row.innerHTML='<label>Voornaam<input maxlength="60" class="adultContactName"></label><label>Voorvoegsel<input maxlength="30" class="adultContactPrefix" placeholder="van, de, van der"></label><label>Achternaam<input maxlength="80" class="adultContactLastName"></label><label>Geboortedatum<input type="date" class="adultContactBirthday"></label><label class="companyAdultField">Telefoon<input type="tel" maxlength="40" class="adultContactPhone"></label><label class="companyAdultField">E-mail<input type="email" maxlength="120" class="adultContactEmail"></label><button type="button" aria-label="Volwassene verwijderen">Verwijder</button>'
 row.querySelector('.adultContactName').value=adult.name||''
 row.querySelector('.adultContactPrefix').value=adult.prefix||''
 row.querySelector('.adultContactLastName').value=adult.lastName||''
 row.querySelector('.adultContactPhone').value=adult.phone||''
 row.querySelector('.adultContactEmail').value=adult.email||''
 row.querySelectorAll('.companyAdultField input').forEach(input=>input.disabled=contactType.value!=='company')
 const birthday=row.querySelector('.adultContactBirthday');birthday.value=adult.birthday||'';birthday.max=new Date().toISOString().slice(0,10)
 row.querySelector('button').onclick=()=>row.remove()
 contactAdults.appendChild(row)
 if(contactDialog.open&&arguments.length===0)row.querySelector('.adultContactName').focus()
}
function setContactAdults(adults){
 contactAdults.replaceChildren()
 for(const name of adults||[])addContactAdult(name)
}
function readContactAdults(){
 return Array.from(contactAdults.querySelectorAll('.adultContactRow'),row=>({name:row.querySelector('.adultContactName').value.trim(),prefix:row.querySelector('.adultContactPrefix').value.trim(),lastName:row.querySelector('.adultContactLastName').value.trim(),birthday:row.querySelector('.adultContactBirthday').value,phone:row.querySelector('.adultContactPhone').value.trim(),email:row.querySelector('.adultContactEmail').value.trim()})).filter(adult=>adult.name||adult.prefix||adult.lastName||adult.birthday||adult.phone||adult.email)
}
function addContactChild(child={}){
 if(contactChildren.children.length>=20)return
 const row=document.createElement('div')
 row.className='childContactRow'
 row.innerHTML='<label>Naam<input maxlength="60" class="childContactName"></label><label>Geboortedatum<input type="date" class="childContactBirthday"></label><button type="button" aria-label="Kind verwijderen">Verwijder</button>'
 row.querySelector('.childContactName').value=child.name||''
 const birthday=row.querySelector('.childContactBirthday');birthday.value=child.birthday||'';birthday.max=new Date().toISOString().slice(0,10)
 row.querySelector('button').onclick=()=>row.remove()
 contactChildren.appendChild(row)
}
function setContactChildren(children){
 contactChildren.replaceChildren()
 for(const child of children||[])addContactChild(child)
}
function readContactChildren(){
 return Array.from(contactChildren.querySelectorAll('.childContactRow'),row=>({name:row.querySelector('.childContactName').value.trim(),birthday:row.querySelector('.childContactBirthday').value})).filter(child=>child.name||child.birthday)
}
function changeContactType(){
 const previous=contactDialog.dataset.contactType
 if(previous==='location'&&contactType.value==='company'&&!contactCompany.value.trim()){
  contactCompany.value=contactLocationName.value.trim()
 }
 if(previous==='company'&&contactType.value==='location'&&!contactLocationName.value.trim()){
  contactLocationName.value=contactCompany.value.trim()
 }
 toggleFamilyFields()
}
function toggleFamilyFields(){
 const type=contactType.value,isLocation=type==='location',isCompany=type==='company'
 const family=type==='contact'&&contactFamily.checked
 contactDialog.dataset.contactType=type
 contactTitle.textContent=(isCompany?companyCategories[companyCategorySelect.value].name:contactTypes[type].name)+(addressIndex<0?' toevoegen':' wijzigen')
 locationFields.hidden=!isLocation
 parcelEditor.hidden=type==='contact'
 contactCompany.closest('label').hidden=!isCompany
 companyCategoryField.hidden=!isCompany
 companyCategorySelect.disabled=!isCompany
 contactPersonHeading.hidden=!isCompany
 companyPersonFields.hidden=!isCompany
 contactPersonPhone.disabled=contactPersonEmail.disabled=!isCompany
 contactPhone.closest('label').firstChild.textContent=isCompany?'Telefoon bedrijf':'Telefoon'
 contactEmail.closest('label').firstChild.textContent=isCompany?'E-mail bedrijf':'E-mail'
 contactAdults.querySelectorAll('.companyAdultField input').forEach(input=>input.disabled=!isCompany)
 contactOpeningHours.closest('fieldset').hidden=type==='contact'
 contactDialog.querySelector('.contactNameRow').hidden=isLocation
 contactFamily.closest('label').hidden=type!=='contact'
 emergencyFlag.hidden=isLocation
 if(family&&!contactAdults.children.length)addContactAdult(contactFirstName.value.trim())
 contactFirstName.closest('.firstNameField').hidden=family
 const adultFields=contactAdults.closest('.familyAdults')
 adultFields.hidden=isLocation
 adultFields.querySelector('legend').textContent=isCompany?'Extra contactpersonen':family?'Volwassenen':'Extra volwassenen'
 adultFields.querySelector(':scope > button').textContent=isCompany?'＋ Contactpersoon toevoegen':'＋ Volwassene toevoegen'
 contactChildren.closest('.familyChildren').hidden=!family
 contactDogs.closest('.familyPets').hidden=type!=='contact'
}
function editContact(index=-1){
 addressIndex=index
 const saved=addressContacts[index]
 const contact=saved||normalizeContact()
 const defaults=addressView==='locations'?addressLocationFilters[addressLocationFilter]:{type:'contact'}
 contactType.value=saved?contactTypeOf(saved):defaults.type
 companyCategorySelect.value=saved?companyCategoryOf(saved):(defaults.category||'company')
 contactLocationName.value=contact.locationName;contactCompany.value=contact.company;parcelEditor.querySelectorAll('input').forEach(input=>input.checked=contact.parcelServices.includes(input.value));contactFamily.checked=contact.family;contactEmergency.checked=contact.emergency;setContactAdults(contact.adults);setContactChildren(contact.children);contactDogs.value=contact.dogs;contactCats.value=contact.cats;contactFirstName.value=contact.firstName;contactPrefix.value=contact.prefix;contactLastName.value=contact.lastName;contactPersonPhone.value=contact.personPhone;contactPersonEmail.value=contact.personEmail;contactAddress.value=contact.address;contactPhone.value=contact.phone;contactEmail.value=contact.email;setContactOpeningHours(contact.openingHours);contactNotes.value=contact.notes;toggleFamilyFields()
 removeContact.hidden=index<0;contactError.textContent='';contactDialog.showModal()
 const firstField=contactType.value==='location'?contactLocationName:contactType.value==='company'?contactCompany:contactFamily.checked?contactLastName:contactFirstName
 firstField.focus()
}
async function saveContact(remove=false){
 const type=contactType.value,isLocation=type==='location',isCompany=type==='company'
 const family=type==='contact'&&contactFamily.checked
 if(isLocation&&!contactLocationName.value.trim()&&!remove){contactError.textContent='Vul een naam voor de locatie in.';contactLocationName.focus();return}
 const previous=addressContacts[addressIndex],sameCompany=isCompany&&previous&&contactTypeOf(previous)==='company'
 const selectedServices=type==='contact'?[]:Array.from(parcelEditor.querySelectorAll('input:checked'),input=>input.value)
 const contact=normalizeContact({
  type,companyCategory:isCompany?companyCategorySelect.value:undefined,locationName:isLocation?contactLocationName.value:'',locationType:isLocation?(previous?.locationType||''):'',
  parcelServices:selectedServices,company:isCompany?contactCompany.value:'',family,emergency:!isLocation&&contactEmergency.checked,
  adults:isLocation?[]:readContactAdults(),children:family||sameCompany?readContactChildren():[],
  dogs:type==='contact'||sameCompany?contactDogs.value:'',cats:type==='contact'||sameCompany?contactCats.value:'',
  firstName:isLocation||family?'':contactFirstName.value,prefix:isLocation?'':contactPrefix.value,lastName:isLocation?'':contactLastName.value,
  address:contactAddress.value,phone:contactPhone.value,email:contactEmail.value,personPhone:contactPersonPhone.value,personEmail:contactPersonEmail.value,openingHours:type==='contact'?(previous?.openingHours||''):readContactOpeningHours(),notes:contactNotes.value
 })
 if(remove&&!confirm(contact.location?'Deze locatie verwijderen?':isCompany?'Dit bedrijf verwijderen?':'Dit contact verwijderen?'))return
 const next=addressContacts.slice()
 if(remove)next.splice(addressIndex,1);else if(addressIndex<0)next.push(contact);else next[addressIndex]=contact
 next.sort(compareContacts)
 try{
  await writeAddressBook(next);scheduleAddressSync();contactDialog.close()
  if(!remove){
   addressView=type==='contact'?'contacts':'locations'
   if(addressView==='locations'&&addressLocationFilter!=='all')addressLocationFilter=contactViewOf(contact)
  }
  await renderAddressBook()
  if(!remove&&previous&&contactViewOf(previous)!==contactViewOf(contact))scrollAddressGroup(addressGroupKey(contact))
 }catch{contactError.textContent='Opslaan is niet gelukt.'}
}
