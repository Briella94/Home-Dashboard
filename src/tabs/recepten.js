function ahBookmark(name,raw){
 if(typeof name!=='string'||!name.trim()||!ahURL(raw))return null
 const url=recipeDestination(raw,name.trim())
 return ahURL(url)?{name:name.trim(),url}:null
}
function recipeIdentity(entry){
 const url=ahURL(entry.url)
 if(!url)return entry.url
 const path=new URL(recipeDestination(url,entry.name)).pathname
 const id=path.match(/^\/allerhande\/recept\/(R-R\d+)(?:\/|$)/i)
 return id?'allerhande:'+id[1].toUpperCase():'ah:'+path.replace(/\/$/,'')
}
function receiveAllerhandeRecipe(){
 const url=new URL(location.href)
 if(!url.hash.startsWith('#allerhande='))return
 const fragment=url.hash
 url.hash=''
 history.replaceState(history.state,'',url)
 if(fragment.length>48000){notice('Het gedeelde recept is te lang.');return}
 let imported
 try{imported=JSON.parse(new URLSearchParams(fragment.slice(1)).get('allerhande'))}
 catch{notice('Het gedeelde recept is ongeldig.');return}
 const name=typeof imported?.name==='string'?imported.name.trim():''
 const source=ahURL(imported?.url)
 const details=imported?.details
 const validLines=lines=>Array.isArray(lines)&&lines.length>0&&lines.length<=100
  &&lines.every(line=>typeof line==='string'&&line.trim()&&line.length<=3000)
 if(!name||name.length>200||!source||!/^\/allerhande\/recept\/R-R\d+(?:\/|$)/i.test(new URL(source).pathname)
    ||!validLines(details?.ingredients)||!validLines(details?.steps)){
  notice('Het gedeelde recept mist geldige ingrediënten, stappen of een AH-link.');return
 }
 const photo=photoLink(imported.photo)
 const shortText=value=>typeof value==='string'?value.trim().slice(0,120):''
 const record={name,url:source,details:{
  ingredients:details.ingredients.map(line=>line.trim()),
  steps:details.steps.map(line=>line.trim()),
  portions:shortText(details.portions),time:shortText(details.time)
 }}
 if(photo&&new URL(photo).hostname==='static.ah.nl')record.photo=photo
 try{
  const entries=readBook()
  const existing=entries.find(entry=>recipeIdentity(entry)===recipeIdentity(record))
  if(existing?.details?.ingredients?.length&&existing?.details?.steps?.length){
   openExtra('recipes')
   notice('Dit recept staat al in je receptenboek.')
   return
  }
  if(!confirm('Recept opslaan in je receptenboek?\n\n'+name))return
  if(existing){
   existing.details=record.details
   if(!existing.photo&&record.photo)existing.photo=record.photo
  }else entries.unshift(record)
  writeBook(entries)
  openExtra('recipes')
  notice('Recept opgeslagen in je receptenboek.')
 }catch{notice('Het recept kon niet worden opgeslagen.')}
}
function plannedBookmarks(entries){
 const known=new Set(entries.map(recipeIdentity)),choices=[]
 const threshold=storageKey(firstMealDay())
 const keys=[]
 for(let i=0;i<localStorage.length;i++){
  const k=localStorage.key(i)
  if(/^thuis\.menu\.v1\.\d{4}-\d\d-\d\d$/.test(k)&&k>=threshold)keys.push(k)
 }
 for(const k of keys.sort()){
  let meal
  try{meal=JSON.parse(localStorage.getItem(k))}catch{continue}
  const entry=ahBookmark(meal?.name,meal?.url)
  if(!entry)continue
  const id=recipeIdentity(entry)
  if(known.has(id))continue
  known.add(id)
  choices.push({...entry,key:k})
 }
 return choices
}
function addAHBookmark(entry){
 const entries=readBook()
 const id=recipeIdentity(entry)
 if(entries.some(r=>recipeIdentity(r)===id))return false
 writeBook([{name:entry.name,url:entry.url},...entries])
 return true
}
function savePlannedRecipe(k){
 try{
  const entry=plannedBookmarks(readBook()).find(x=>x.key===k)
  if(entry&&addAHBookmark(entry))notice('Toegevoegd aan je receptenboek')
  renderBook()
 }catch{notice('Recept opslaan is niet gelukt.')}
}
function photoLink(raw){
 const href=validLink(raw)
 if(!href)return ''
 const link=new URL(href)
 return link.username||link.password?'':href
}
function recipePhotoFailed(image){
 image.hidden=true
 image.nextElementSibling.hidden=false
}
function recipePicture(entry){
 const src=photoLink(entry.photo)
 return src?'<img class="recipePhoto" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+esc(src).replaceAll('"','&quot;')+'" onerror="recipePhotoFailed(this)"><span class="recipePhotoError" hidden>Foto niet beschikbaar</span>':''
}
function parseRecipeData(blocks){
 function find(data){
  if(!data||typeof data!=='object')return
  if(Array.isArray(data))return data.map(find).find(Boolean)
  if([data['@type']].flat().includes('Recipe'))return data
  return find(data['@graph'])||find(data.mainEntity)
 }
 function lines(value){
  if(Array.isArray(value))return value.flatMap(lines)
  if(typeof value==='string')return value.split(/\n+/).map(t=>t.trim()).filter(Boolean)
  return value?lines(value.itemListElement||value.text||value.name):[]
 }
 for(const raw of [blocks].flat()){
  try{
   const r=find(typeof raw==='string'?JSON.parse(raw):raw)
   if(!r)continue
   const ingredients=lines(r.recipeIngredient),steps=lines(r.recipeInstructions)
   if(!ingredients.length||!steps.length)continue
   const image=[r.image].flat()[0]
   const photo=photoLink(typeof image==='string'?image:image?.url||image?.contentUrl)
   const portions=String([r.recipeYield].flat()[0]||'')
   const time=String(r.totalTime||r.cookTime||r.prepTime||'').replace(/^PT/,'').replace('H',' uur ').replace('M',' min').trim()
   return {ingredients,steps,portions,time,photo}
  }catch{}
 }
 return null
}
function uniqueIngredients(lines){
 const result=[]
 for(let i=0;i<lines.length;i++){
  const item=String(lines[i]).trim()
  if(!item)continue
  result.push(item)
  const amount=String(lines[i+1]||'').trim(),name=String(lines[i+2]||'').trim()
  if(name&&item.endsWith(' '+name)&&amount&&item.split(' ')[0]===amount.split(' ')[0])i+=2
  else if(item===lines[i+1])i++
 }
 return result
}
function recipeSteps(lines){
 lines=lines.filter(x=>!/^(printen|delen|bewaar|bewaren|kookstand|kookmodus|start met koken)$/i.test(x))
 const end=lines.findIndex(x=>/^(vegantip|variatietip|bereidingstip|combinatietip|bewaartip|serveertip|algemeen|bekijk ook dit recept)$/i.test(x))
 return end===-1?lines:lines.slice(0,end)
}
const recipePortionKey='thuis.recipes.portions.v1'
function recipePortionCount(value){
 const match=String(value??'').trim().match(/^(\d{1,2})(?:\s+(?:persoon|personen|porties?|servings?))?$/i)
 const count=Number(match?.[1])
 return count>=1&&count<=99?count:0
}
function readDefaultRecipePortions(){
 try{return recipePortionCount(localStorage.getItem(recipePortionKey))}
 catch{return 0}
}
function saveDefaultRecipePortions(input){
 const value=input.value.trim(),count=recipePortionCount(value)
 if(input.validity.badInput||(value&&!count)){
  input.value=readDefaultRecipePortions()||''
  notice('Kies een aantal van 1 tot 99 personen.')
  return
 }
 try{
  if(count)localStorage.setItem(recipePortionKey,String(count))
  else localStorage.removeItem(recipePortionKey)
  notice('Standaard aantal personen opgeslagen.')
 }catch{
  input.value=readDefaultRecipePortions()||''
  notice('Opslaan is niet gelukt.')
 }
}
const recipeFractions={'¼':1/4,'½':1/2,'¾':3/4,'⅓':1/3,'⅔':2/3,'⅛':1/8,'⅜':3/8,'⅝':5/8,'⅞':7/8}
const recipeAmountPattern=String.raw`(?:\d+\s*)?[¼½¾⅓⅔⅛⅜⅝⅞]|(?:\d+\s+)?\d+\/\d+|\d+(?:[.,]\d+)?`
const recipeAmountAtStart=new RegExp('^('+recipeAmountPattern+')(?:\\s*([-–])\\s*('+recipeAmountPattern+'))?(?=\\s|$)')
const formatRecipeAmount=new Intl.NumberFormat('nl-NL',{maximumFractionDigits:2,useGrouping:false})
function recipeAmount(value){
 const unicode=recipeFractions[value.at(-1)]
 if(unicode)return Number(value.slice(0,-1).trim())+unicode
 const fraction=value.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/)
 if(fraction)return Number(fraction[1]||0)+Number(fraction[2])/Number(fraction[3])
 return Number(value.replace(',','.'))
}
function scaleRecipeIngredient(line,base,count){
 if(!base||base===count)return line
 const match=line.match(recipeAmountAtStart)
 if(!match)return line
 const amounts=[match[1],match[3]].filter(Boolean).map(recipeAmount)
 if(!amounts.every(Number.isFinite))return line
 return amounts.map(n=>formatRecipeAmount.format(n*count/base)).join(match[2]||'')+line.slice(match[0].length)
}
function changeRecipePortions(button,delta){
 const recipe=button.closest('.cooking')
 const count=recipePortionCount(recipe.dataset.portions)+delta
 if(count<1||count>99)return
 const base=recipePortionCount(recipe.dataset.basePortions)
 recipe.dataset.portions=String(count)
 recipe.querySelector('.recipeServingCount').textContent=count===1?'1 persoon':count+' personen'
 recipe.querySelector('.recipePortionLess').disabled=count<=1
 recipe.querySelector('.recipePortionMore').disabled=count>=99
 for(const item of recipe.querySelectorAll('[data-ingredient]')){
  item.textContent=scaleRecipeIngredient(item.dataset.ingredient,base,count)
 }
}
function importedRecipe(entry){
 const r=entry.details
 if(!Array.isArray(r?.ingredients)||!Array.isArray(r.steps))return ''
 const base=recipePortionCount(r.portions),count=base&&(readDefaultRecipePortions()||base)
 const controls=base?'<div class="recipeServing"><button type="button" class="border recipePortionLess" aria-label="Eén persoon minder" onclick="changeRecipePortions(this,-1)" '+(count===1?'disabled':'')+'>−</button><span class="recipeServingCount" aria-live="polite">'+(count===1?'1 persoon':count+' personen')+'</span><button type="button" class="border recipePortionMore" aria-label="Eén persoon meer" onclick="changeRecipePortions(this,1)" '+(count===99?'disabled':'')+'>+</button></div>':''
 const ingredients=(r.edited?r.ingredients:uniqueIngredients(r.ingredients)).map(String)
 const steps=(r.edited?r.steps:recipeSteps(r.steps)).map(x=>'<li>'+esc(String(x))+'</li>').join('')
 const info=[!base&&r.portions,r.time].filter(Boolean).join(' · ')
 const amounts=ingredients.map(line=>'<li data-ingredient="'+esc(line).replaceAll('"','&quot;')+'">'+esc(scaleRecipeIngredient(line,base,count))+'</li>').join('')
 return '<details class="cooking" data-base-portions="'+base+'" data-portions="'+count+'"><summary>Bekijk recept</summary>'+controls+(info?'<p>'+esc(info)+'</p>':'')+'<h3>Ingrediënten</h3><ul>'+amounts+'</ul><h3>Bereiding</h3><ol>'+steps+'</ol></details>'
}
function recipeFromPage(html){
 if(typeof html!=='string'||!html)return null
 const template=document.createElement('template')
 template.innerHTML=html
 const doc=template.content
 const structured=parseRecipeData([...doc.querySelectorAll('script[type="application/ld+json"]')].map(el=>el.textContent))
 const photo=structured?.photo||photoLink(doc.querySelector('meta[property="og:image:secure_url"],meta[property="og:image"]')?.content||doc.querySelector('img[src*="static.ah.nl/static/recepten/"]')?.getAttribute('src'))
 if(structured)return {...structured,photo}
 doc.querySelectorAll('script,style,svg,noscript').forEach(el=>el.remove())
 const text=el=>el.textContent.replace(/\s+/g,' ').trim()
 const headings=[...doc.querySelectorAll('h2,h3')]
 function listAfter(label){
  const h=headings.find(el=>text(el).toLowerCase()===label)
  if(!h)return []
  const list=[...doc.querySelectorAll('ol,ul')].find(el=>(h.compareDocumentPosition(el)&4)&&!headings.some(other=>(h.compareDocumentPosition(other)&4)&&(other.compareDocumentPosition(el)&4)))
  return list?[...list.children].filter(el=>el.tagName==='LI'):[]
 }
 const ingredients=listAfter('ingrediënten').map(el=>{
  const label=el.querySelector('[aria-label^="Selecteer "]')?.getAttribute('aria-label')
  if(label)return label.slice(10).trim()
  el.querySelectorAll('[aria-hidden="true"]').forEach(node=>{if(text(el).length>text(node).length)node.remove()})
  return text(el).replace(/^(.{3,})\s*\1$/,'$1')
 }).filter(Boolean)
 const steps=listAfter('aan de slag').map(el=>text(el.querySelector('p')||el).replace(/^\d+[.)]?\s*(?=[A-Z])/,'')).filter(Boolean)
 if(!ingredients.length||!steps.length)return null
 const body=text(doc)
 return {ingredients,steps,portions:body.match(/(?:Aantal personen:?\s*|basis van )(\d+)/i)?.[1]||'',time:body.match(/\d+\s*min\.?\s*bereiden/i)?.[0]||'',photo}
}
const recipeClipboard=new WeakMap()
function rememberRecipePaste(event,field){
 const clipboard=event.clipboardData
 if(!clipboard)return
 recipeClipboard.set(field,{text:clipboard.getData('text/plain'),html:clipboard.getData('text/html')})
}
function savePastedRecipe(field){
 const status=field.parentElement.querySelector('[role=status]')
 const text=field.value.trim()
 if(!text){status.textContent='Plak eerst de recepttekst.';field.focus();return}
 const copied=recipeClipboard.get(field)
 const html=copied?.text.replace(/\r\n/g,'\n').trim()===text?copied.html:''
 try{
  let recipe=recipeFromPage(html)
  if(!recipe){
   const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
   const part=(title,end)=>{
    const start=lines.findIndex(x=>title.test(x))
    if(start<0)return []
    const result=[]
    for(const line of lines.slice(start+1)){
     if(end.test(line))break
     if(!/^\d+[.)]?$|^Aantal personen/i.test(line))result.push(line)
    }
    return result
   }
   const ingredients=part(/^Ingrediënten(?:\s*[:(].*)?$/i,/^(Kies producten|Ontdek meer|Aan de slag|Bereiding|Dit heb je nodig)/i)
   const steps=part(/^(Aan de slag|Bereiding|Zo maak je het)\s*:?$/i,/^(Wat vond je|Voedingswaarden|Gerelateerde recepten|Ingrediënten|Lekker van Albert Heijn)/i)
   if(ingredients.length&&steps.length)recipe={ingredients:uniqueIngredients(ingredients),steps:recipeSteps(steps),portions:text.match(/Aantal personen:?\s*(\d+)/i)?.[1]||'',time:''}
  }
  if(!recipe){status.textContent='Gebruik de kopjes Ingrediënten en Aan de slag of Bereiding, elk op een eigen regel.';return}
  const entries=readBook(),entry=entries[Number(field.dataset.index)]
  if(!entry||!field.isConnected)return
  const {photo,...details}=recipe
  entry.details=details
  const pastedImage=photo||html.match(/https:\/\/static\.ah\.nl\/static\/recepten\/[\w.-]+/i)?.[0]
  const unavailable=field.closest('section')?.querySelector('.recipePhotoError:not([hidden])')
  if((!entry.photo||unavailable)&&pastedImage&&new URL(pastedImage).hostname==='static.ah.nl')entry.photo=pastedImage
  writeBook(entries)
  renderBook()
  notice('Recept opgeslagen')
 }catch{status.textContent='Het recept kon niet worden opgeslagen.'}
}
function recipeTools(entry,i){
 const details=importedRecipe(entry)
 const paste=!details&&ahURL(entry.url)?'<details class="pasteRecipe"><summary>Recept plakken</summary><p>Plak de ingrediënten en bereiding inclusief de kopjes en tik op Recept opslaan.</p><textarea aria-label="AH-pagina plakken" data-index="'+i+'" placeholder="Plak hier de receptpagina" onpaste="rememberRecipePaste(event,this)"></textarea><button type="button" class="primary" onclick="savePastedRecipe(this.previousElementSibling)">Recept opslaan</button><small role="status"></small></details>':''
 return details+'<div class="bookActions"><button class="border" onclick="editBookmark('+i+')">Wijzigen</button></div>'+paste
}
function plannedRecipeList(entries){
 const choices=plannedBookmarks(entries)
 if(!choices.length)return ''
 return '<div class="plannedRecipes"><h2>Uit je AH-weekmenu</h2>'+choices.map(({name,key,url})=>
  '<div><a target="_blank" rel="noopener noreferrer" href="'+esc(url).replaceAll('"','&quot;')+'">'+recipePicture({name,url})+'<span>'+esc(name)+' ↗</span></a><button type="button" class="border" data-meal="'+key+'" onclick="savePlannedRecipe(this.dataset.meal)">+ Bewaar in receptenboek</button></div>'
 ).join('')+'</div>'
}
function updateMealBookmark(){
 const entry=ahBookmark(food.value,recipeField.value)
 saveToBook.hidden=!entry
 if(!entry)return
 let saved=false
 try{saved=readBook().some(r=>recipeIdentity(r)===recipeIdentity(entry))}catch{}
 saveToBook.disabled=saved
 saveToBook.textContent=saved?'✓ In receptenboek':'+ Bewaar in receptenboek'
}
function saveMealBookmark(){
 const entry=ahBookmark(food.value,recipeField.value)
 if(!entry)return
 try{addAHBookmark(entry);updateMealBookmark();warning.textContent=''}
 catch{warning.textContent='Recept opslaan is niet gelukt.'}
}
function renderBook(){
 try{
  const entries=readBook()
  board.innerHTML=plannedRecipeList(entries)+'<h2 class="bookHeading">Receptenboek</h2>'+'<div class="recipeLayout"><div class="extraGrid cookGrid">'+(entries.map(({name,url},i)=>{
   const link=new URL(url)
   return '<section><a target="_blank" rel="noopener noreferrer" href="'+esc(link.href).replaceAll('"','&quot;')+'">'+recipePicture(entries[i])+'<strong>'+esc(name)+'</strong><span class="sourceLink">'+(ahURL(url)?'Bekijk op AH':'Bekijk op '+esc(link.hostname))+' ↗</span></a>'+recipeTools(entries[i],i)+'</section>'
  }).join('')||'<section><p>Bewaar hier links naar je favoriete recepten.</p><button class="border" onclick="editBookmark()">Eerste recept toevoegen</button></section>')+'</div></div>'
 }catch{board.textContent='Je recepten konden niet worden geladen.'}
}
let bookmarkIndex=-1
function editBookmark(i=-1){
 let entries
 try{entries=readBook()}catch{notice('Je recepten konden niet worden geladen.');return}
 bookmarkIndex=i
 bookmarkTitle.textContent=i<0?'Recept toevoegen':'Recept wijzigen'
 bookmarkName.value=entries[i]?.name||''
 bookmarkUrl.value=entries[i]?.url||''
 bookmarkPhoto.value=entries[i]?.photo||''
 const details=entries[i]?.details
 document.getElementById('bookmarkPortions').value=recipePortionCount(details?.portions)||''
 document.getElementById('bookmarkTime').value=details?.time||''
 document.getElementById('bookmarkIngredients').value=(details?.ingredients||[]).join('\n')
 document.getElementById('bookmarkSteps').value=(details?.steps||[]).join('\n')
 removeBookmark.hidden=i<0
 bookmarkError.textContent=''
 bookmarkDialog.showModal()
}
function saveBookmark(remove=false){
 const name=bookmarkName.value.trim(),url=validLink(bookmarkUrl.value.trim())
 const photo=photoLink(bookmarkPhoto.value.trim())
 if(!remove&&bookmarkPhoto.value.trim()&&!photo){bookmarkError.textContent='Gebruik een geldige https-link naar een foto.';return}
 const record=photo?{name,url,photo}:{name,url}
 if(!remove&&(!name||!url||new URL(url).username||new URL(url).password)){
  bookmarkError.textContent='Vul een naam en een geldige https://-link in.';return
 }
 try{
  const entries=readBook()
  if(!remove){
   const lines=id=>document.getElementById(id).value.split(/\r?\n/).map(line=>line.trim()).filter(Boolean)
   const ingredients=lines('bookmarkIngredients'),steps=lines('bookmarkSteps')
   const time=document.getElementById('bookmarkTime').value.trim()
   const portions=recipePortionCount(document.getElementById('bookmarkPortions').value)
   if(ingredients.length||steps.length){
    const previousPortions=entries[bookmarkIndex]?.details?.portions
    const basis=portions?String(portions):recipePortionCount(previousPortions)?'':previousPortions||''
    record.details={ingredients,steps,time,portions:basis,edited:true}
   }
  }
  if(remove){
   if(bookmarkIndex<0||!confirm('Dit recept verwijderen?'))return
   entries.splice(bookmarkIndex,1)
  }else if(entries.some((r,i)=>i!==bookmarkIndex&&recipeIdentity(r)===recipeIdentity({name,url}))){
   bookmarkError.textContent='Deze link is al opgeslagen.';return
  }else if(bookmarkIndex<0)entries.unshift(record)
  else entries[bookmarkIndex]=record
  writeBook(entries)
 }catch{bookmarkError.textContent='Opslaan is niet gelukt.';return}
 bookmarkDialog.close()
 renderBook()
}
