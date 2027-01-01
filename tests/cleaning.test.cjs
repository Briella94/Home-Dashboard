const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { test } = require('node:test')
const vm = require('node:vm')
const root = join(__dirname, '..')
const front = readFileSync(join(root, 'schoonmaak.js'), 'utf8')
const worker = readFileSync(join(root, 'cloudflare-auth/worker.js'), 'utf8')
const iso = '2027-01-01'
const serial = Date.parse(iso+'T00:00:00Z') / 86400000 + 25569
const frontend = vm.createContext({})
vm.runInContext(front, frontend)
const evaluate = (code, vars={}) => vm.runInContext(code, Object.assign(frontend, vars))
const normal = value => JSON.parse(JSON.stringify(value))

test('date labels support numeric Sheets values and Dutch dates', () => {
  assert.equal(evaluate('cleaningDateLabel(value)',{value:serial}), '01-01-2027')
  assert.equal(evaluate('cleaningDateLabel(value)',{value:'1/1/2027'}),'01-01-2027')
  assert.equal(evaluate('cleaningDateLabel(value)',{value:''}),'Nog niet uitgevoerd')
  assert.equal(evaluate('cleaningDate(value)',{value:'31-02-2027'}),'')
})
test('completed one-time tasks are archived; completed recurring tasks are at the bottom in both views', () => {
  const tasks=[
    {title:'Vandaag',room:'A',type:'Periodiek',lastDone:serial,status:'Niet aan de beurt',archived:false},
    {title:'Oud eenmalig',room:'B',type:'Eenmalig',lastDone:serial-5,status:'Gedaan',archived:false},
    {title:'Nog doen',room:'Z',type:'Eenmalig',status:'Aan de beurt',archived:false},
    {title:'Vandaag op aanvraag',room:'A',type:'Op aanvraag',lastDone:serial,status:'Op aanvraag',archived:false},
    {title:'Vorige week',room:'B',type:'Periodiek',lastDone:serial-7,status:'Over tijd',archived:false},
  ]
  for(const view of ['priority','room']){
    const groups = normal(evaluate('Array.from(cleaningGroups(tasks,view,false,day),([label,rows])=>[label,rows.map(r=>r.title)])',{tasks,view,day:iso}))
    assert.equal(groups.at(-1)[0],'Vandaag uitgevoerd')
    assert.deepEqual(groups.at(-1)[1],['Vandaag','Vandaag op aanvraag'])
    assert.ok(groups.slice(0,-1).flatMap(x=>x[1]).includes('Vorige week'))
    const archives = normal(evaluate('Array.from(cleaningGroups(tasks,view,true,day).values()).flat().map(x=>x.title)'))
    assert.deepEqual(archives,['Oud eenmalig'])
  }
})
function backend(row, body) {
 const writes=[]
 const headers=Array(20).fill('')
 for(const [index,label] of [[0,'Categorie'],[1,'Taak'],[11,'Laatst gedaan'],[16,'Status'],[18,'Taak-ID'],[19,'Gearchiveerd']])headers[index]=label
 class FixedDate extends Date { constructor(...args){ super(...(args.length?args:['2026-12-31T23:30:00Z'])) } }
 const context=vm.createContext({
  Date:FixedDate, validOrigin:()=>true,readJSON:async()=>body,json:(r,e,data,status=200)=>({data,status}),
  cleaningDenied:()=>false,cleaningIdentity:async()=>true,cleaningSheetToken:async()=> 'mock',
  fetch:async(url,options)=>{
   if(options.method==='GET'){
    const values=url.includes('S4')?[[row[18]]]:[headers,row]
    return {ok:true,json:async()=>({values})}
   }
   writes.push({url,method:options.method,body:JSON.parse(options.body)})
   return {ok:true,json:async()=>({})}
  },
  env:{CLEANING_ENABLED:'true',CLEANING_SHEET_ID:'sheet-test',CLEANING_SERVICE_ACCOUNT:'mock'}
 })
 vm.runInContext(worker.slice(worker.indexOf('function cleaningCompletion(')),context)
 return {writes,request:vm.runInContext('cleaningRequest({},env)',context),context}
}
function task(type, last='', previous='', status='Aan de beurt', archived=false){
 const row=Array(20).fill('')
 Object.assign(row,{0:'Keuken',1:'Taak',3:type,11:last,12:previous,16:status,18:'id',19:archived})
 return row
}
test('new one-time completion writes Amsterdam date and archive in one batch',async()=>{
 const {writes,request}=backend(task('Eenmalig'),{action:'done',id:'id'})
 assert.deepEqual(normal(await request),{data:{ok:true,archived:true},status:200})
 assert.equal(writes.length,1)
 assert.match(writes[0].url,/values:batchUpdate$/)
 assert.deepEqual(writes[0].body.data,[{range:'Taken!L4:N4',values:[[serial,'','']]},{range:'Taken!T4',values:[[true]]}])
})
test('recurring completion updates history and never archives, retry is idempotent',async()=>{
 const run=backend(task('Periodiek',serial-7,serial-14),{action:'done',id:'id'})
 await run.request
 assert.deepEqual(run.writes[0].body.data,[{range:'Taken!L4:N4',values:[[serial,serial-7,serial-14]]}])
 const retry=backend(task('Periodiek',serial,serial-7),{action:'done',id:'id'})
 await retry.request
 assert.equal(retry.writes.length,0)
})
test('historical one-time completion keeps its original date and archive cannot be reversed accidentally',async()=>{
 const previous=backend(task('Eenmalig',serial-10,'','Gedaan'),{action:'done',id:'id'})
 await previous.request
 assert.deepEqual(previous.writes[0].body.data,[{range:'Taken!T4',values:[[true]]}])
 const restore=backend(task('Eenmalig',serial-10,'','Gedaan',true),{action:'archive',id:'id',archived:false})
 assert.equal((await restore.request).status,409)
 assert.equal(restore.writes.length,0)
})
test('dated completion validates the range and preserves history',async()=>{
 const run=date=>backend(task('Periodiek',serial-7,serial-14),{action:'doneOn',id:'id',date})
 const ok=run('2026-12-31')
 assert.equal((await ok.request).status,200)
 assert.deepEqual(ok.writes[0].body.data[0].values,[[serial-1,serial-7,serial-14]])
 for(const date of ['2026-12-24','2027-01-02','2026-02-30','',undefined,'2026-12-25']){
  const result=run(date)
  assert.equal((await result.request).status,date==='2026-12-25'?200:400)
  assert.equal(result.writes.length,0)
 }
})
