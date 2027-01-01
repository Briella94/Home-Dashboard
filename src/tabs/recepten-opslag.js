const bookKey='thuis.recipes.v1'
function readBook(){
 const entries=JSON.parse(localStorage.getItem(bookKey)||'[]')
 if(!Array.isArray(entries)||!entries.every(r=>typeof r?.name==='string'&&typeof r.url==='string'&&validLink(r.url)))throw Error()
 return entries
}
function writeBook(entries){
 localStorage.setItem(bookKey,JSON.stringify(entries))
 scheduleCloud()
}
