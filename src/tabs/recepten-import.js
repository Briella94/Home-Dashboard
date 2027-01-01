const months='januari februari maart april mei juni juli augustus september oktober november december'.split(' ')
const weekdays='zondag maandag dinsdag woensdag donderdag vrijdag zaterdag'.split(' ')
function parseAH(raw){
 let n=null,rows=[],errors=[]
 for(let line of raw.split(/\r?\n/)){
  line=line.replace(/\*/g,'').trim()
  if(!line||/^m(ijn maaltijdplanner|aaltijdplanning die ik met jou wil delen)$/i.test(line))continue
  let m=line.toLowerCase().match(/^(?:(maandag|dinsdag|woensdag|donderdag|vrijdag|zaterdag|zondag)\s+)?(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?:?$/)
  if(m){
   const month=months.indexOf(m[3]),day=Number(m[2]),year=base.getFullYear()
   const candidate=(m[4]?[Number(m[4])]:[year-1,year,year+1]).map(y=>new Date(y,month,day,12)).filter(d=>d.getMonth()===month&&d.getDate()===day).sort((a,b)=>Math.abs(a-base)-Math.abs(b-base))[0]
   n=null
   if(!candidate||(m[1]&&weekdays[candidate.getDay()]!==m[1]))errors.push('Controleer datum en weekdag: '+line)
   else n=Math.round((candidate-base)/86400000)
   continue
  }
  if(n===null||!/^[·•–-]/.test(line)){errors.push('Niet herkend: '+line);continue}
  const link=line.match(/\((https?:\/\/[^\s)]+)\)\s*$/i)
  const name=line.slice(1,link?link.index:undefined).trim()
  const url=link?validLink(link[1]):''
  if(!name||/https?:\/\//i.test(name)||(link&&(!url||!['ah.nl','www.ah.nl'].includes(new URL(url).hostname)))){errors.push('Controleer gerecht en AH-link: '+line);continue}
  rows.push({n,name,url})
 }
 return {rows,errors}
}
function previewAH(){
 const {rows,errors}=parseAH(pasteAH.value)
 const seen=new Set()
 resultAH.innerHTML=rows.map(({n,name,url},i)=>{
  const old=readMeal(n),checked=!old&&!seen.has(n)
  seen.add(n)
  return '<label class="choice"><input type="checkbox" value="'+i+'" '+(checked?'checked':'')+'><span><small>'+fmt(n,{weekday:'long',day:'numeric',month:'long',year:'numeric'})+'</small><br><b>'+esc(name)+'</b>'+(directRecipe(recipeDestination(url,name))?'<br><small>Directe receptlink</small>':'')+(old?'<br>Vervangt bij aanvinken: '+esc(old.name):'')+'</span></label>'
 }).join('')
 problemAH.textContent=errors.join('\n')||(!rows.length&&pasteAH.value?'Geen gerechten gevonden.':'')
 submitAH.disabled=!rows.length
}
function importAH(){
 pasteAH.value='';previewAH();ahDialog.showModal()
 indexedRecipe('');if(!recipeIndex.size)loadRecipeIndex()
}
function applyAH(){
 const {rows}=parseAH(pasteAH.value)
 const chosen=Array.from(resultAH.querySelectorAll('input:checked'),el=>rows[Number(el.value)])
 if(chosen.some(x=>x.n<firstMealDay())){problemAH.textContent='Vink gerechten van vóór vorige week uit.';return}
 if(!chosen.length){problemAH.textContent='Vink eerst een gerecht aan.';return}
 if(new Set(chosen.map(x=>x.n)).size!==chosen.length){problemAH.textContent='Kies één avondmaaltijd per dag.';return}
 try{
  for(const {n,name,url} of chosen){
   const dest=recipeDestination(url,name)
   localStorage.setItem(storageKey(n),JSON.stringify(dest&&dest!==url?{name,url:dest,plannerId:shortRecipe(url)}:{name,url}))
  }
 }catch{previewAH();problemAH.textContent='Opslaan is niet volledig gelukt. Controleer de lokale opslag in je browser.';return}
scheduleCloud(); ahDialog.close();showDay(chosen[0].n,chosen.length>1)
}
