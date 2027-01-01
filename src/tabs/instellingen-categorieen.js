const configKey='thuis.google.v1'
let canReadLabels=false
let labels=new Map(),labelStatus='',labelAccess=false

const hexColor=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)
const lightKey='thuis.category.lightness'
function readLight(){
 try{
  const v=JSON.parse(localStorage.getItem(lightKey))?.percent
  if(Number.isInteger(v)&&v>=-50&&v<=100)return v
 }catch{}
 return 18
}
function previewLight(percent){
 googleLight.value=-percent
 const description=percent===0?'0% (origineel)':Math.abs(percent)+'% '+(percent>0?'lichter':'krachtiger')
 lightValue.textContent=description
 googleLight.setAttribute('aria-valuetext',description)
 for(const cat of labels.values()){
  if(!cat.source)continue
  cat.base=googleShade(cat.source,percent)
  if(!cat.custom)cat.color=cat.base
  cat.refresh?.()
 }
}
function saveLight(percent){
 try{localStorage.setItem(lightKey,JSON.stringify({percent}))}
 catch{previewLight(readLight());notice('Opslaan mislukt');return}
 previewLight(percent)
 scheduleCloud()
}
function googleShade(hex,percent=readLight()){
 const channels=hex.slice(1).match(/../g).map(pair=>parseInt(pair,16))
 const minimum=Math.min(...channels)
 const spread=Math.max(...channels)-minimum
 return '#'+channels.map(channel=>{
  // Boost toward a fully saturated color of the same hue. Leave neutrals neutral.
  const target=percent>=0?255:spread===0?channel:255*(channel-minimum)/spread
  return Math.round(channel+(target-channel)*Math.abs(percent)/100).toString(16).padStart(2,'0')
 }).join('')
}
function paint(color,pattern){
 if(!hexColor(color))return ''
 const [r,g,b]=color.slice(1).match(/../g).map(c=>parseInt(c,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
 const dark=.2126*r+.7152*g+.0722*b<.179
 const ink=dark?'#ffffff':'#000000',tint=ink+'18'
 const image={
  stripe:'repeating-linear-gradient(135deg,'+tint+' 0 2px,transparent 2px 10px)',
  dot:'radial-gradient('+tint+' 1.5px,transparent 1.6px)',
  grid:'linear-gradient('+tint+' 1px,transparent 1px),linear-gradient(90deg,'+tint+' 1px,transparent 1px)'
 }
 const line=(angle,step)=>'repeating-linear-gradient('+angle+'deg,'+tint+' 0 1px,transparent 1px '+step+'px)'
 const point=(x,y)=>'radial-gradient(circle at '+x+'px '+y+'px,'+ink+'30 1px,transparent 1.3px)'
 const weave=ink+'0c'
 image.pin=line(90,8)
 image.linen='repeating-linear-gradient(0deg,'+weave+' 0 1px,transparent 1px 5px),repeating-linear-gradient(90deg,'+weave+' 0 1px,transparent 1px 4px)'
 image.diamond=line(45,12)+','+line(135,12)
 image.offset=point(3,3)+','+point(10,10)
 image.cross='linear-gradient(35deg,transparent 46%,'+tint+' 47% 53%,transparent 54%),linear-gradient(-35deg,transparent 46%,'+tint+' 47% 53%,transparent 54%)'
 image.band='repeating-linear-gradient(135deg,'+ink+'0f 0 12px,transparent 12px 24px)'
 const sizes={dot:'9px 9px',grid:'12px 12px',offset:'14px 14px',cross:'16px 22px'}
 const size=Object.hasOwn(sizes,pattern)?sizes[pattern]:'auto'
 return 'background-color:'+color+';background-image:'+(Object.hasOwn(image,pattern)?image[pattern]:'none')+';background-size:'+size+';color:'+ink+';border-left-color:'+ink+'55;'
}
const taggedRide=x=>x.trip||x.col==null&&!featured(x)&&/(?:^|[^#\p{L}\p{N}_])#onderweg(?![\p{L}\p{N}_-])/iu.test(x.notes||'')
function eventPaint(x,i){
 if(x.place==='daycare'){
  const pattern=profilePatterns[x.col]?.[3]
  const color=activityPaletteValues(activityColors[x.col])[2]
  return color==='#e8e1f7'&&(!pattern||pattern==='plain')?'':paint(color,pattern)
 }
 if(x.col!=null||taggedRide(x)){
  const col=x.col??i??group(x)[0]
  const [office,ride]=activityPaletteValues(activityColors[col])
  return x.place==='car'||x.col==null?paint(sharedRide||ride,sharedRide?sharedPattern:profilePatterns[col]?.[2]):paint(office,profilePatterns[col]?.[x.place==='home'?4:1])
 }
 const cat=labels.get(x.category)
 if(cat)return paint(cat.color,cat.pattern)
 const ids=i==null?group(x):[i]
 return ids.length===1?paint(uncategorizedColor(ids[0]),profilePatterns[ids[0]]?.[0]):''
}
function sickLabel(title='Werk'){
 return '<s>'+esc(title)+'</s> <span class="sickLabel">'+uiIcon('thermometer')+'Ziek</span>'
}
function caption(x,title=x.t){
 if(isCancelledCare(x))return cancelledLabel(x)
 if(x.sick)return sickLabel(title)
 const name=labels.get(x.category)?.name
 return esc(title)+(name?' · '+esc(name):'')
}
const swatchFamilies=[
 ['Leisteen','e3e9ee','a6bac9','40566c'],
 ['Denim','dce9f8','94b7df','305b8a'],
 ['Petrol','d5ebe9','80b9b6','216466'],
 ['Salie','e1ecdf','a0c0a3','43664d'],
 ['Oker','f6ebcf','dfbe78','815c24'],
 ['Terracotta','f5dfd4','db9e82','924b34'],
 ['Oudroze','f2dfe6','ce95aa','88445f'],
 ['Lavendel','e9e3f5','b2a1d6','5e4d88']
]
let colorTarget
function previewShade(value){
 shadeCustom.value=value
 shadePreview.style.cssText=paint(value,'plain')
 shadeCode.textContent=value.toUpperCase()
 for(const b of shadeGrid.children)b.setAttribute('aria-pressed',String(b.value===value))
}
namesDialog.onclick=e=>{
 const field=e.target
 if(!field.matches('input[type=color]'))return
 e.preventDefault()
 colorTarget=field
 shadeTitle.textContent=field.closest('label')?.textContent.trim()||'Google-categorie'
 shadeGrid.innerHTML=['Licht','Gedempt','Diep'].map((tone,i)=>swatchFamilies.map(row=>{
  const value='#'+row[i+1],name=row[0]+' · '+tone
  return '<button type="button" value="'+value+'" title="'+name+'" aria-label="'+name+'" style="'+paint(value,'plain')+'"></button>'
 }).join('')).join('')
 previewShade(field.value)
 shadePicker.showModal()
}
shadeGrid.onclick=e=>{if(e.target.value)previewShade(e.target.value)}
shadeCustom.oninput=()=>previewShade(shadeCustom.value)
shadeApply.onclick=()=>{
 const field=colorTarget
 shadePicker.close()
 if(!field?.isConnected)return
 field.value=shadeCustom.value
 field.dispatchEvent(new Event('input',{bubbles:true}))
 field.dispatchEvent(new Event('change',{bubbles:true}))
}

function renderLabels(){
 previewLight(readLight())
 categoryRows.innerHTML=''
 categoryStatus.textContent=labelStatus||'Vink categorieën aan en verbind opnieuw met Google.'
 for(const cat of labels.values()){
  const row=document.createElement('div')
  row.className='categoryRow'
  row.innerHTML='<strong></strong><input type="text" maxlength="50" aria-label="Categorienaam op dashboard" style="flex:1;min-width:145px;padding:9px"><input type="color" aria-label="Kleur categorie"><select aria-label="Patroon">'+Object.entries(patterns).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select><button type="button">Herstel</button>'
  const [sample,alias,color,pattern,reset]=row.children
  alias.placeholder=cat.original||'Vul een naam in'
  function preview(){
   alias.value=cat.alias
   sample.textContent=cat.name||'Kleur '+cat.base.toUpperCase()
   color.value=cat.color;pattern.value=cat.pattern
   sample.style.cssText=paint(cat.color,cat.pattern)
   pattern.updateTexture?.()
  }
  row.onchange=()=>{
   try{localStorage.setItem(cat.key,JSON.stringify({alias:alias.value.trim(),color:color.value===cat.base?null:color.value,pattern:pattern.value}))}
   catch{notice('Opslaan mislukt');preview();return}
   cat.alias=alias.value.trim();cat.name=cat.alias||cat.original
   cat.custom=color.value!==cat.base
   scheduleCloud();cat.color=color.value;cat.pattern=pattern.value;preview()
  }
  reset.onclick=()=>{alias.value='';color.value=cat.base;pattern.value='plain';row.onchange()}
  cat.refresh=preview
  preview();categoryRows.appendChild(row);setupTexture(pattern)
 }
}
async function loadLabels(){
 const calendarAtStart=config.calendar
 const login=loginNo
 labelStatus='Categorieën ophalen…'
 try{
  const url=new URL('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(config.calendar||'primary'))
  url.searchParams.set('eventLabelVersion','1')
  url.searchParams.set('fields','id,summary,labelProperties(eventLabels(id,name,backgroundColor))')
  const request=()=>fetch(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)})
  let response=await request()
  if(response.status===400&&login===loginNo){url.searchParams.delete('eventLabelVersion');response=await request()}
  if(!response.ok)throw Error()
  const data=await response.json()
  if(login!==loginNo||calendarAtStart!==config?.calendar)return
  const next=new Map()
  for(const entry of data.labelProperties?.eventLabels||[]){
   if(!entry.id||!hexColor(entry.backgroundColor))continue
   const key='thuis.category.'+encodeURIComponent(data.id)+'.'+entry.id
   let value
   try{value=JSON.parse(localStorage.getItem(key))}catch{}
   const base=googleShade(entry.backgroundColor)
   const alias=typeof value?.alias==='string'?value.alias.trim().slice(0,50):''
   const original=entry.name?.trim()||''
   next.set(entry.id,{key,source:entry.backgroundColor,custom:hexColor(value?.color),base,alias,original,name:alias||original,color:hexColor(value?.color)?value.color:base,pattern:Object.hasOwn(patterns,value?.pattern)?value.pattern:'plain'})
  }
  labels=next
  const count=[...labels.values()].filter(c=>c.original).length
  labelStatus=(data.summary||'Gekoppelde agenda')+' · '+(labels.size?count+' van '+labels.size+' kleuren met een naam van Google. Een eigen naam geldt alleen voor het dashboard.':'Google geeft geen categorieën door.')
 }catch{
  if(login!==loginNo||calendarAtStart!==config?.calendar)return
  labelStatus='Categorieën ophalen mislukt. Controleer de leesrechten voor agenda’s.'
 }
 if(!namesDialog.hidden)renderLabels()
 else if(loaded&&!pending)repaint()
}

