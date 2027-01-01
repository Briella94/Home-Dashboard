let menuDay=0
const storageKey=n=>'thuis.menu.v1.'+key(n)
// Keep last Monday's week, this week and all future meals.
function currentMonday(){return -((base.getDay()+6)%7)}
function firstMealDay(){return currentMonday()-7}
function expiredMeal(k,threshold){
 return /^thuis\.menu\.v1\.\d{4}-\d\d-\d\d$/.test(k)&&k<threshold
}
function retainedData(data){
 const threshold=storageKey(firstMealDay())
 return Object.fromEntries(Object.entries(data).filter(([k])=>k!==addressKey&&!expiredMeal(k,threshold)))
}
function pruneMeals(){
 const threshold=storageKey(firstMealDay())
 try{
  for(let i=localStorage.length-1;i>=0;i--){
   const k=localStorage.key(i)
   if(expiredMeal(k,threshold))localStorage.removeItem(k)
  }
  const last=JSON.parse(localStorage.getItem(syncBase)||'null')
  if(last?.data&&Object.keys(last.data).some(k=>expiredMeal(k,threshold))){
   // Refetch the actual Drive copy so the next sync also removes old meals there.
   localStorage.setItem(syncBase,JSON.stringify({id:last.id,version:null,data:retainedData(last.data)}))
  }
 }catch{}
}
function readMeal(n){
 if(n<firstMealDay())return null
 try{const x=JSON.parse(localStorage.getItem(storageKey(n)));return typeof x?.name==='string'?x:null}catch{return null}
}
function validLink(value){
 try{const url=new URL(value);return url.protocol==='https:'?url.href:''}catch{return ''}
}
function editMeal(n){
 if(n<firstMealDay())return
 menuDay=n
 const x=readMeal(n)
 menuDate.textContent=fmt(n,{weekday:'long',day:'numeric',month:'long'})
 mealAction.textContent=x?'Gerecht wijzigen':'Voeg gerecht toe'
 food.value=x?.name||''
 recipeField.value=recipeDestination(x?.url,x?.name)
 warning.textContent=''
 clearMeal.hidden=!x
 updateMealBookmark()
 menuDialog.showModal()
}
function saveMeal(value){
 if(menuDay<firstMealDay())return
 try{
 if(value)localStorage.setItem(storageKey(menuDay),JSON.stringify(value))
 else localStorage.removeItem(storageKey(menuDay))
 }catch{warning.textContent='Opslaan lukt hier niet. Open het bestand in Chrome en sta lokale opslag toe.';return}
scheduleCloud(); menuDialog.close()
 redraw()
}
food.addEventListener('input',updateMealBookmark)
recipeField.addEventListener('input',updateMealBookmark)
menuForm.onsubmit=e=>{
 e.preventDefault()
 if(!food.value.trim()){warning.textContent='Vul een gerecht in.';return}
 const name=food.value.trim(),url=recipeField.value.trim()
 if(url&&!ahURL(url)){warning.textContent='Gebruik een https-link van ah.nl.';return}
 const old=readMeal(menuDay)
 const plannerId=shortRecipe(old?.url)||old?.plannerId
 saveMeal(url?{name,url,...(plannerId&&name===old.name&&directRecipe(url)?{plannerId}:{})}:{name})
}
const dish=uiIcon('soup')
function mealPlus(n){
 if(n<firstMealDay())return '<div></div>'
 return '<button class="mealPlus" aria-label="Voeg gerecht toe" title="Voeg gerecht toe" onclick="editMeal('+n+')">'+uiIcon('plus')+'</button>'
}
function ahURL(raw){
 const href=validLink(raw)
 if(!href)return ''
 const url=new URL(href)
 return ['ah.nl','www.ah.nl'].includes(url.hostname)&&!url.username&&!url.password&&!url.port?href:''
}
function shortRecipe(raw){
 const href=ahURL(raw)
 return href?new URL(href).pathname.match(/^\/r\/(\d+)\/?$/)?.[1]:''
}
function directRecipe(raw){
 const href=ahURL(raw)
 return href&&new URL(href).pathname.startsWith('/allerhande/recept/')?href:''
}
const ahListURL='https://www.ah.nl/sitemaps/entities/allerhande/recipes.xml'
const recipeCache='thuis.ah.index.v1'
const slugOf=name=>String(name||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
let recipeIndex,checkingRecipes=false
function linkIndex(paths){
 const map=new Map()
 for(const path of paths){
  const found=/^R-R\d+\/([a-z0-9-]+)$/.exec(path)
  if(!found)continue
  const slug=found[1]
  if(map.has(slug)&&map.get(slug)!==path)map.set(slug,null)
  else map.set(slug,path)
 }
 return map
}
function indexedRecipe(name){
 if(!recipeIndex){
  try{recipeIndex=linkIndex(JSON.parse(localStorage.getItem(recipeCache)||'[]'))}catch{recipeIndex=new Map()}
 }
 const path=recipeIndex.get(slugOf(name))
 return path?'https://www.ah.nl/allerhande/recept/'+path:''
}
function saveRecipeIndex(xml){
 const paths=[...xml.matchAll(/<loc>\s*https:\/\/www\.ah\.nl\/allerhande\/recept\/(R-R\d+\/[a-z0-9-]+)\/?\s*<\/loc>/gi)].map(m=>m[1])
 if(!paths.length)throw Error()
 recipeIndex=linkIndex(paths)
 try{localStorage.setItem(recipeCache,JSON.stringify(paths))}catch{}
 recipeStatus.textContent='Receptenlijst geladen. Alleen unieke namen worden gekoppeld.'
 if(ahDialog.open)previewAH()
 if(!busy())redraw()
}
async function loadRecipeIndex(file){
 if(checkingRecipes)return
 checkingRecipes=true
 try{
  if(file)saveRecipeIndex(await file.text())
  else{
   const res=await fetch(ahListURL,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)})
   if(!res.ok)throw Error()
   saveRecipeIndex(await res.text())
  }
 }catch{
  recipeStatus.textContent=file?'Geen receptlinks gevonden in dit bestand.':'De receptenlijst kon niet automatisch worden geladen. Je kunt een XML-bestand kiezen of een directe link bij het gerecht plakken.'
 }finally{checkingRecipes=false}
}
function recipeDestination(raw,name){
 const link=ahURL(raw),id=shortRecipe(link)
 if(!id)return link
 for(let i=0;i<localStorage.length;i++){
  const key=localStorage.key(i)
  if(!/^thuis\.menu\.v1\.\d{4}-\d\d-\d\d$/.test(key))continue
  try{
   const meal=JSON.parse(localStorage.getItem(key))
   if(meal?.plannerId===id&&directRecipe(meal.url))return directRecipe(meal.url)
  }catch{}
 }
 if(id==='15994448'&&name?.trim().toLowerCase()==='pasta pesto met tomatensalade')return 'https://www.ah.nl/allerhande/recept/R-R1194488/pasta-pesto-met-tomatensalade'
 return indexedRecipe(name)||link
}
function recipeLinks(raw,name){
 const link=recipeDestination(raw,name)
 return link?'<a class="recipe" href="'+esc(link).replaceAll('"','&quot;')+'" rel="noreferrer" aria-label="AH-recept openen">AH-recept ↗'+uiIcon('external-link','openRecipe')+'</a>':''
}
function meal(n,compact=false){
 const x=readMeal(n)
 if(!x)return compact?(n<currentMonday()?'<div></div>':mealPlus(n)):''
 const recipe=recipeLinks(x.url,x.name)
 return '<div class="meal">'+(compact?'':dish)+'<button type="button" class="editMeal" style="margin:0;flex:1;min-width:0" onclick="editMeal('+n+')"><strong style="font-size:'+(compact?14:16)+'px">'+esc(x.name)+'</strong></button>'+recipe+'</div>'
}
