const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { test } = require('node:test')
const vm = require('node:vm')
const { execFileSync } = require('node:child_process')

const root = join(__dirname, '..')
const html = readFileSync(join(root, 'index.html'), 'utf8')
const dashboardCode = readFileSync(join(root, 'dashboard-app.js'), 'utf8')
function functions(start, end) {
  const from = dashboardCode.indexOf(start)
  const to = dashboardCode.indexOf(end, from)
  assert.ok(from >= 0 && to > from, start)
  return dashboardCode.slice(from, to)
}

test('index loads a current, syntactically valid generated dashboard script', () => {
  assert.match(html, /<script id="thuisCode" src="\.\/dashboard-app\.js(?:\?[^"]*)?"><\/script>/)
  execFileSync(process.execPath, [join(root, 'scripts', 'build-dashboard.cjs'), '--check'], { cwd: root })
  assert.doesNotThrow(() => new vm.Script(dashboardCode))
})

test('appointment form sends dates and generated tags to Google', async () => {
  const submit = {}
  let request
  const form = {
    elements: { title: { value: 'Ophaaldag' }, day: { value: '2026-12-27' },
      startTime: { value: '' }, endTime: { value: '' }, allDay: { checked: true },
      provider: { value: 'google' } },
    querySelector: () => submit
  }
  const context = vm.createContext({
    form, Date, AbortSignal, crypto, config: { write: true, calendar: '' },
    canWriteAgenda: true, token: 'test-token', until: Infinity, multiCalendarMode: () => false,
    agendaEventDescription: () => '#afval', eventDraft: null, eventSaving: false, newEventStatus: {},
    newEventDialog: { close() {} }, notice() {}, pending: '', requestNo: 0, syncCalendar() {},
    fetch: async (url, options) => { request = { url, body: JSON.parse(options.body) }; return { ok: true } }
  })
  vm.runInContext(functions('function googleEventTimes(', "newEventDialog.addEventListener('cancel'"), context)
  await vm.runInContext('createGoogleEvent({preventDefault(){},currentTarget:form})', context)
  assert.match(request.url, /calendars\/primary\/events$/)
  assert.deepEqual(request.body.start, { date: '2026-12-27' })
  assert.deepEqual(request.body.end, { date: '2026-12-28' })
  assert.equal(request.body.description, '#afval')
  assert.equal(submit.disabled, false)
})

test('converting a location prefills the company name and preserves a custom name', () => {
  const context = vm.createContext({
    contactDialog: { dataset: { contactType: 'location' } }, contactType: { value: 'company' },
    contactCompany: { value: '' }, contactLocationName: { value: ' Pakketpunt Noord ' }, toggleFamilyFields() {}
  })
  vm.runInContext(functions('function changeContactType(', 'function toggleFamilyFields('), context)
  vm.runInContext('changeContactType()', context)
  assert.equal(context.contactCompany.value, 'Pakketpunt Noord')
  context.contactCompany.value = 'Mijn bedrijf'
  vm.runInContext('changeContactType()', context)
  assert.equal(context.contactCompany.value, 'Mijn bedrijf')
})

test('restore makes a safety copy first and rolls back if applying the backup fails', async () => {
  const events = []
  const current = { name: 'current' }, backup = { name: 'backup' }
  const context = vm.createContext({
    confirm: () => true, fullBackupDialogStatus: {}, fullBackupSnapshot: async () => current,
    uploadFullBackup: async snapshot => { assert.equal(snapshot, current); events.push('safety copy') },
    activeCloudStorage: async () => ({name:'OneDrive',read:async () => { events.push('download'); return backup }}),
    cloudRunning:false,addressSyncRunning:false,restoringBackup:false,
    validFullBackup: () => true, driveOn: true, clearTimeout() {}, cloudTimer: 0,
    applyFullBackup: async snapshot => { events.push(snapshot.name); if (snapshot === backup) throw Error() },
    fullBackupDialog: { close: () => events.push('closed') }, alert() {}, location: { reload() {} }
  })
  vm.runInContext(functions('async function restoreFullBackup(', 'async function recoverAddressBook('), context)
  await vm.runInContext("restoreFullBackup('test','gisteren','OneDrive')", context)
  assert.deepEqual(events, ['safety copy', 'download', 'backup', 'current'])
})

test('Google connection starts through the Worker with optional write access', async () => {
  const calls = []
  const context = vm.createContext({
    URL, outlookConnection: null, dirty: () => false, connectBtn: {},
    calendarField: { value: '' }, useLabels: { checked: false }, useDrive: { checked: true },
    useAgendaWrite: { checked: true }, googleStatus() {},
    sessionStorage: { setItem: (key, value) => calls.push(['state', JSON.parse(value)]) },
    location: { assign: url => calls.push(['redirect', url]) }
  })
  vm.runInContext(readFileSync(join(root, 'google-auth.js'), 'utf8'), context)
  vm.runInContext(`persistentGoogleRequest=async (action,body)=>{
    calls.push([action,body]);return {url:'https://accounts.google.com/test',csrf:'state'}
  }`, Object.assign(context, { calls }))
  await vm.runInContext('connectPersistentGoogle()', context)
  assert.equal(calls[0][0], 'start')
  assert.equal(calls[0][1].provider, 'google')
  assert.equal(calls[0][1].write, true)
  assert.equal(calls[0][1].calendarList, true)
  assert.equal(calls[0][1].id, undefined)
  assert.equal(calls[1][1].csrf, 'state')
  assert.deepEqual(calls[2], ['redirect', 'https://accounts.google.com/test'])
  assert.doesNotMatch(html + dashboardCode, /accounts\.google\.com\/gsi\/client|apps\.googleusercontent\.com/)
})

test('setup skips existing users and routes both providers to the right settings', () => {
  const calls = []
  const context = vm.createContext({
    URL, location: { href: 'https://app.example/' }, config: null, outlookConnection: null, busy: () => false,
    namesKey: 'names', addressKey: 'contacts', bookKey: 'recipes',
    localStorage: { getItem: () => null, setItem: () => calls.push('remember setup') },
    firstSetupDialog: { open: false, showModal() { this.open = true; calls.push('welcome') }, close() { this.open = false } },
    updateAgendaLayout: options => { calls.push(options.mode); return true },
    openGoogleConnectionSettings: () => calls.push('Google'), editNames: () => calls.push('settings'),
    outlookPanel: {}, outlookConnect: { focus: () => calls.push('Outlook') }
  })
  vm.runInContext(readFileSync(join(root, 'first-setup.js'), 'utf8'), context)
  vm.runInContext("maybeOfferFirstSetup({extraTab:'address'})", context)
  assert.deepEqual(calls, [])
  vm.runInContext('maybeOfferFirstSetup(null)', context)
  assert.deepEqual(calls.splice(0), ['welcome'])
  vm.runInContext("continueFirstSetup({preventDefault(){},currentTarget:{elements:{provider:{value:'google'},layout:{value:'calendars'}}}})", context)
  assert.deepEqual(calls.splice(0), ['calendars', 'remember setup', 'Google'])
  vm.runInContext("continueFirstSetup({preventDefault(){},currentTarget:{elements:{provider:{value:'outlook'}}}})", context)
  assert.deepEqual(calls.splice(0), ['remember setup', 'settings', 'Outlook'])
  assert.equal(context.outlookPanel.open, true)
})

test('OneDrive keeps app files in its app folder and omits the OAuth token from file downloads', async () => {
  const calls = []
  const identity = { session: 'session', token: 'test-token' }
  const context = vm.createContext({
    URL, AbortSignal, outlookConnection: {}, localStorage: { getItem: () => identity.session },
    fetch: async (target, options) => {
      const url = new URL(target)
      calls.push({ url, options })
      let data
      if (url.pathname.endsWith('/special/approot')) data = { id: 'root' }
      else if (url.hostname === 'example.test') data = { names: ['Sam'] }
      else if (url.pathname.endsWith('/items/file')) data = { parentReference: { id: 'root' }, '@microsoft.graph.downloadUrl': 'https://example.test/download' }
      else data = { id: 'file', eTag: 'v1' }
      return { ok: true, json: async () => data }
    },
    identity
  })
  vm.runInContext(readFileSync(join(root, 'onedrive-storage.js'), 'utf8'), context)
  const store = vm.runInContext('oneDriveFiles(identity)', context)
  const meta = await store.find('settings.json')
  assert.equal(meta.version, 'v1')
  assert.deepEqual(await store.read(meta.id), { names: ['Sam'] })
  await store.write('settings.json', { names: ['Sam'] }, meta)
  assert.equal(calls.find(x => x.url.hostname === 'example.test').options.headers, undefined)
  assert.equal(calls.at(-1).options.headers['If-Match'], 'v1')
  assert.match(calls[1].url.pathname, /items\/root:\/settings.json$/)
})

test('Worker requests app-folder permission separately from Outlook calendars', async () => {
  const code = readFileSync(join(root, 'cloudflare-auth/worker.js'), 'utf8')
  const {default: worker} = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))
  const env = {
    APP_URL: 'https://app.example/', SESSION_KEY: Buffer.alloc(32, 9).toString('base64url'),
    MICROSOFT_CLIENT_ID: 'fixture-client', MICROSOFT_CLIENT_SECRET: 'fixture-secret'
  }
  for(const [provider,scope] of [['onedrive','Files.ReadWrite.AppFolder'],['microsoft','Calendars.Read']]){
    const response = await worker.fetch(new Request('https://worker.example/auth/start', {
      method: 'POST', headers: { Origin:'https://app.example', 'Content-Type':'application/json' },
      body: JSON.stringify({provider})
    }), env)
    assert.equal(response.status, 200)
    const redirect = new URL((await response.json()).url)
    assert.equal(redirect.searchParams.get('scope'), 'offline_access https://graph.microsoft.com/' + scope)
  }
})

test('storage follows the linked calendar while manual backups work with automatic sync off', async () => {
  const values = new Map()
  const context = vm.createContext({
    config: {}, outlookConnection: null, driveOn: true, token: 'google', until: Infinity,
    localStorage: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) },
    oneDriveToken: async () => ({ token: 'microsoft' }),
    oneDriveFiles: () => ({ name: 'OneDrive', active: () => true }),
    googleDriveFiles: () => ({ name: 'Google Drive', active: () => true })
  })
  vm.runInContext(
    functions('function automaticCloudSyncKey(', 'function prepareStorageOptions(') +
    functions('async function activeCloudStorage(', 'const backupStorageKey='),
    context
  )
  assert.equal((await vm.runInContext('activeCloudStorage()', context)).name, 'Google Drive')
  values.set('dashboard.autosync.google', 'off')
  assert.equal(await vm.runInContext('activeCloudStorage(true)', context), null)
  assert.equal((await vm.runInContext('activeCloudStorage()', context)).name, 'Google Drive')
  context.outlookConnection = {}
  context.config = null
  assert.equal((await vm.runInContext('activeCloudStorage(true)', context)).name, 'OneDrive')
  values.set('dashboard.autosync.onedrive', 'off')
  assert.equal(await vm.runInContext('activeCloudStorage(true)', context), null)
  assert.equal((await vm.runInContext('activeCloudStorage()', context)).name, 'OneDrive')
})



test('rolling rain forecast begins with the Amsterdam current hour and crosses midnight', () => {
  const context=vm.createContext({Date,Intl})
  vm.runInContext(functions('function hourlyRainRows(', 'function renderWeekWeather('),context)
  const days=['2027-01-02','2027-01-03','2027-01-04']
  const time=days.flatMap(day=>Array.from({length:24},(_,i)=>day+'T'+String(i).padStart(2,'0')+':00'))
  const hourly={time,precipitation_probability:time.map((_,i)=>i),precipitation:time.map((_,i)=>i/10)}
  const rows=context.hourlyRainRows(hourly,new Date('2027-01-02T22:42:00Z'))
  assert.equal(rows.length,24)
  assert.equal(rows[0].date,'2027-01-02')
  assert.equal(rows[0].hour,'23:00')
  assert.equal(rows[0].chance,24)
  assert.equal(rows[0].amount,2.4)
  assert.equal(rows[1].date,'2027-01-03')
  assert.equal(rows[1].hour,'00:00')
  assert.equal(rows.at(-1).hour,'22:00')
  assert.equal(rows.at(-1).chance,47)
  assert.match(context.renderHourlyRain(rows),/Komende 24 uur/)
  assert.match(context.renderHourlyRain(rows),/Morgen/)
  const midnight=context.hourlyRainRows(hourly,new Date('2027-01-02T23:10:00Z'))
  assert.equal(midnight[0].date,'2027-01-03')
  assert.equal(midnight[0].hour,'00:00')
  assert.equal(midnight.length,24)
})


test('home alternate clock follows the selected zone and is empty when switched off', () => {
  const context=vm.createContext({Date,Intl})
  vm.runInContext(functions('function zoneCity(', 'function zoneOptions('),context)
  vm.runInContext(functions('function homeZoneTime(', 'function updateToday('),context)
  const instant=new Date('2027-01-02T22:42:00Z')
  assert.equal(context.homeZoneTime(instant,'Asia/Tokyo'),'Tokyo · 07:42')
  assert.equal(context.homeZoneTime(instant,'America/New_York'),'New York · 17:42')
  assert.equal(context.homeZoneTime(instant,''),'')
})


test('feed-in badge shows on the first strong reading and tolerates temporary dips', () => {
  const reading={textContent:''},badge={hidden:true,querySelector:()=>reading}
  const context=vm.createContext({document:{getElementById:()=>badge},energyReadingFormat:new Intl.NumberFormat('nl-NL')})
  const code=readFileSync(join(root,'energy-meter.js'),'utf8').split('function energyMeterAddress(')[0]
  vm.runInContext(code,context)
  const update=(watts,t,ip='192.0.2.13')=>context.updateDashboardExport(ip,watts===null?null:{at:t,watts},t)
  update(-500,0)
  assert.equal(badge.hidden,false)
  assert.equal(reading.textContent,'500 W teruglevering')
  update(-210,10000)
  assert.equal(badge.hidden,false)
  assert.equal(reading.textContent,'210 W teruglevering')
  update(15,20000)
  assert.equal(badge.hidden,false)
  assert.equal(reading.textContent,'Teruglevering controleren…')
  update(-400,30000)
  assert.equal(reading.textContent,'400 W teruglevering')
  update(10,40000)
  update(15,60000)
  assert.equal(badge.hidden,false)
  update(10,70000)
  assert.equal(badge.hidden,true)
  update(-600,71000)
  update(null,81000)
  assert.equal(badge.hidden,false)
  assert.equal(reading.textContent,'Teruglevering controleren…')
  update(null,101000)
  assert.equal(badge.hidden,true)
  update(-350,102000)
  update(0,103000,'192.0.2.14')
  assert.equal(badge.hidden,true)
  update(-350,104000)
  update(null,105000,'')
  assert.equal(badge.hidden,true)
})

test('dashboard checks the configured energy meter immediately when resuming', () => {
  let calls=0
  const context=vm.createContext({document:{hidden:false},isHome:true,token:'',checkDay(){},renderWeather(){},refreshEnergyCard(){calls++},refreshCleaningAccess(){},syncCloud(){},syncAddressBook(){},resumeSync(){},checkUpdate(){}})
  vm.runInContext(functions('function resumeDashboard()', 'tick();setInterval('),context)
  context.resumeDashboard()
  assert.equal(calls,1)
  context.document.hidden=true
  context.resumeDashboard()
  assert.equal(calls,1)
})


function tariffTestContext(){
  const source=readFileSync(join(root,'energy-calculator.js'),'utf8')
  const meter=readFileSync(join(root,'energy-meter.js'),'utf8')
  const localStorage={getItem:key=>key==='dashboard.energy.calculator.v1'?JSON.stringify({normal1Total:'0,2'}):null}
  const context=vm.createContext({Date,Intl,localStorage,energyDay:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'})})
  vm.runInContext(meter.slice(meter.indexOf('function energyDifference('),meter.indexOf('async function showAndStoreEnergy(')),context)
  vm.runInContext(source.slice(0,source.indexOf('function loadTariffForm(')),context)
  return context
}
test('dated tariffs inherit unchanged values, retain existing settings and apply a later tax change', () => {
  const c=tariffTestContext()
  assert.equal(c.energyTariffHistory().baseline.normal1Total,'0,2')
  const migrated=c.tariffHistoryWithDate(c.energyTariffHistory(),'2027-01-01',{normal1Total:'0,2'})
  assert.equal(migrated.periods[0].from,'2027-01-01')
  assert.equal(Object.keys(migrated.periods[0].values).length,0)
  const baseline={normal1Total:'0,25',normal1Supply:'0,15',normal1Tax:'0,10',offPeak1Total:'0,23',gas1Total:'1'}
  let history={baseline,periods:[]}
  history=c.tariffHistoryWithDate(history,'2027-02-01',{...baseline,normal1Tax:'0,12'})
  assert.equal(c.tariffsAt(history,'2027-01-31').normal1Tax,'0,10')
  assert.equal(c.tariffsAt(history,'2027-02-01').normal1Tax,'0,12')
  assert.equal(c.tariffsAt(history,'2027-03-01').gas1Total,'1')
  assert.equal(Object.keys(history.periods[0].values).join(','),'normal1Tax')
  assert.ok(Math.abs(c.energyRate(c.tariffsAt(history,'2027-02-01'),'normal1').total-0.27)<1e-10)
  history=c.tariffHistoryWithDate(history,'2027-01-15',{...baseline,gas1Total:'1,10'})
  assert.equal(c.tariffsAt(history,'2027-02-01').gas1Total,'1,10')
  assert.equal(c.tariffsAt(history,'2027-01-14').gas1Total,'1')
  assert.throws(()=>c.tariffHistoryWithDate(history,'2027-02-30',baseline),/geldige ingangsdatum/)
})
test('costs split at Dutch midnight using exact readings or a marked interpolation', () => {
  const c=tariffTestContext()
  assert.equal(c.tariffMidnight('2027-01-02'),Date.parse('2027-01-01T23:00:00Z'))
  assert.equal(c.tariffMidnight('2027-07-02'),Date.parse('2027-07-01T22:00:00Z'))
  const history={baseline:{normal1Total:'0,2',offPeak1Total:'0,2',gas1Total:'1',electricFixed:'1'},periods:[{from:'2027-01-02',values:{normal1Total:'0,4',electricFixed:'2'}}]}
  const sample=(at,kwh)=>({at:Date.parse(at),counters:{total_power_import_t1_kwh:0,total_power_import_t2_kwh:kwh,total_power_export_kwh:0,total_gas_m3:0}})
  const first=sample('2027-01-01T22:00:00Z',0),last=sample('2027-01-02T00:00:00Z',20)
  const estimate=c.calculateDatedEnergy(history,[first,last])
  assert.equal(estimate.estimatedBoundary,true)
  assert.equal(estimate.periodCount,2)
  assert.ok(Math.abs(estimate.electricity-6)<1e-10)
  assert.ok(Math.abs(estimate.fixed-0.125)<1e-10)
  const actual=c.calculateDatedEnergy(history,[first,sample('2027-01-01T23:00:00Z',4),last])
  assert.equal(actual.estimatedBoundary,false)
  assert.ok(Math.abs(actual.electricity-7.2)<1e-10)
})

test('energy calendar ranges are Amsterdam day and month, plus three previous calendar months',()=>{
 const c=tariffTestContext()
 const now=Date.parse('2027-01-02T10:00:00Z')
 const ranges=c.energyCalendarRanges(now)
 assert.equal(ranges.today.from,Date.parse('2027-01-01T23:00:00Z'))
 assert.equal(ranges.month.from,Date.parse('2026-12-31T23:00:00Z'))
 assert.equal(ranges.today.to,now)
 assert.deepEqual(Array.from(ranges.previous,r=>new Date(r.from).toISOString()),['2026-11-30T23:00:00.000Z','2026-10-31T23:00:00.000Z','2026-09-30T22:00:00.000Z'])
 const spring=c.energyCalendarRanges(Date.parse('2027-03-29T04:00:00Z'))
 assert.equal(spring.today.from,Date.parse('2027-03-28T22:00:00Z'))
})
test('energy ranges use midnight interpolation, never invent missing historical readings',()=>{
 const c=tariffTestContext()
 const h={baseline:{normal1Total:'0,2',offPeak1Total:'0,2',gas1Total:'1'},periods:[]}
 const sample=(at,kwh)=>({at:Date.parse(at),counters:{total_power_import_t1_kwh:0,total_power_import_t2_kwh:kwh,total_power_export_kwh:0,total_gas_m3:0}})
 const now=Date.parse('2027-01-02T02:00:00Z')
 const ranges=c.energyCalendarRanges(now)
 const samples=[sample('2027-01-01T22:00:00Z',0),sample('2027-01-02T00:00:00Z',20),sample('2027-01-02T02:00:00Z',30)]
 const today=c.energyRangeCosts(h,samples,ranges.today)
 assert.equal(today.estimatedBoundary,true)
 assert.equal(today.partial,false)
 assert.ok(Math.abs(today.total-4)<1e-10)
 const month=c.energyRangeCosts(h,samples,ranges.month)
 assert.equal(month.partial,true)
 assert.ok(Math.abs(month.total-6)<1e-10)
 assert.throws(()=>c.energyRangeCosts(h,samples,ranges.previous[0]),/Geen metingen/)
 const missing=c.energyRangeCosts(h,samples.slice(1),ranges.today)
 assert.equal(missing.partial,true)
 assert.equal(missing.estimatedBoundary,false)
 assert.ok(Math.abs(missing.total-2)<1e-10)
})

test('normal and off-peak consumption use their own P1 registers and rates',()=>{
 const c=tariffTestContext()
 const sample=(at,t1,t2)=>({at:Date.parse(at),counters:{total_power_import_t1_kwh:t1,total_power_import_t2_kwh:t2,total_power_export_kwh:0,total_gas_m3:0}})
 const first=sample('2027-01-01T22:00:00Z',100,200),last=sample('2027-01-02T00:00:00Z',103,207)
 const values={normal1Total:'0,30',offPeak1Total:'0,10',gas1Total:'1'}
 const cost=c.calculateMeasuredEnergy(values,first,last,false)
 assert.ok(Math.abs(cost.electricity-(7*0.30+3*0.10))<1e-10)
 const now=last.at,range=c.energyCalendarRanges(now).today
 const costs=c.energyRangeCosts({baseline:values,periods:[]},[first,last],range)
 assert.equal(costs.estimatedBoundary,true)
 const markup=c.energyCostPeriodMarkup({baseline:values,periods:[]},[first,last],range,true,now)
 assert.match(markup,/energyHeadline/)
 assert.doesNotMatch(markup,/Verbruik bij|[0-9]{2}:[0-9]{2}|Onvolledige meetperiode/)
 const incomplete=c.energyCostPeriodMarkup({baseline:values,periods:[]},[first,last],c.energyCalendarRanges(now).month,true,now)
 assert.match(incomplete,/Onvolledige meetperiode/)
})

test('emergency opening badge follows Dutch opening hours, split shifts and overnight periods',()=>{
 const context=vm.createContext({Date,Intl})
 vm.runInContext(functions('const openingDays=', 'function openingStatusHTML('),context)
 const schedule='Ma-Vr 09.00–12.00, 13:00-17:00\nZa gesloten\nZo 22:00-02:00'
 assert.equal(context.openingStatusFor(schedule,new Date('2027-01-04T08:30:00Z')),'open')
 assert.equal(context.openingStatusFor(schedule,new Date('2027-01-04T11:30:00Z')),'closed')
 assert.equal(context.openingStatusFor(schedule,new Date('2027-01-04T16:00:00Z')),'closed')
 assert.equal(context.openingStatusFor(schedule,new Date('2027-01-04T00:30:00Z')),'open')
 assert.equal(context.openingStatusFor(schedule,new Date('2027-01-02T10:00:00Z')),'closed')
 assert.equal(context.openingStatusFor('Ma op afspraak',new Date('2027-01-04T10:00:00Z')),null)
 assert.equal(context.openingStatusFor('Ma 09:00-17:00',new Date('2027-01-02T10:00:00Z')),null)
 assert.equal(context.openingStatusFor('Ma 24/7',new Date('2027-01-04T10:00:00Z')),'open')
 assert.equal(context.openingStatusFor('Ma Hele dag',new Date('2027-01-03T23:00:00Z')),'open')
 assert.equal(context.openingStatusFor('Ma Hele dag',new Date('2027-01-04T22:59:59Z')),'open')
 assert.equal(context.openingStatusFor('Ma Hele dag\nDi gesloten',new Date('2027-01-04T23:00:00Z')),'closed')
 assert.equal(context.openingStatusFor('Ma 09:00-17:00',new Date('2027-07-05T07:30:00Z')),'open')
})
test('company contact people preserve their own phone and email independently of company details',()=>{
 const context=vm.createContext({Intl})
 vm.runInContext(functions('const addressKey=', 'const contactCollator='),context)
 const original={company:'Testbedrijf',phone:'0101234567',email:'bedrijf@example.test',firstName:'Eerste',personPhone:'0612345678',personEmail:'eerste@example.test',adults:[{name:'Tweede',birthday:'',phone:'0622222222',email:'tweede@example.test'}]}
 const record=context.normalizeContact(original)
 assert.equal(record.phone,original.phone)
 assert.equal(record.personPhone,original.personPhone)
 assert.equal(record.personEmail,original.personEmail)
 assert.equal(record.adults[0].phone,'0622222222')
 assert.equal(record.adults[0].email,'tweede@example.test')
 assert.equal(context.validContacts([record]),true)
 assert.equal(context.validContacts([{...record,adults:[{...record.adults[0],phone:'x'.repeat(41)}]}]),false)
 assert.equal(context.normalizeContact({company:'Oud bedrijf',adults:['Naam']}).adults[0].email,'')
})

test('legacy organizations default to Bedrijf and categories preserve the company record',()=>{
 const context=vm.createContext({Intl})
 vm.runInContext(functions('const addressKey=', 'const contactCollator='),context)
 const legacy={company:'Oude winkel',emergency:true,openingHours:'Ma Hele dag',parcelServices:['PostNL']}
 const record=context.normalizeContact(legacy)
 assert.equal(record.companyCategory,'company')
 const view=contact=>{context.record=contact;return vm.runInContext('contactViewOf(record)',context)}
 assert.equal(view(record),'companies')
 for(const [category,tab] of [['shop','shops'],['care','care'],['restaurant','restaurants'],['company','companies']]){
  const edited=context.normalizeContact({...record,companyCategory:category})
  assert.equal(edited.companyCategory,category)
  assert.equal(view(edited),tab)
  assert.equal(edited.emergency,true)
  assert.equal(edited.openingHours,legacy.openingHours)
  assert.equal(edited.parcelServices[0],'PostNL')
  assert.equal(context.validContacts([edited]),true)
 }
 assert.equal(view(context.normalizeContact({location:true,locationName:'Pakketpunt'})),'locations')
 assert.equal(view(context.normalizeContact({firstName:'Test'})),'contacts')
 assert.equal(context.normalizeContact({...legacy,companyCategory:'invalid'}).companyCategory,'company')
})

test('address sync compares content rather than metadata and retains real conflicts',async()=>{
 const nodeCrypto=require('node:crypto').webcrypto
 async function scenario({local,remote,base,version='2',legacy=false,busy=false}){
  let rows=local,cloud=remote,cloudVersion=version
  const actions=[],values=new Map([['thuis.addressbook.v1','local-original']])
  const localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}
  const storage={
   name:'Google Drive',active:()=>true,
   find:async()=>({id:'address-file',version:cloudVersion}),
   read:async()=>({format:'home-dashboard-addressbook',version:1,updatedAt:'2027-01-02T00:00:00Z',contacts:cloud}),
   write:async(name,data)=>{actions.push('upload');cloud=data.contacts;cloudVersion=String(Number(cloudVersion)+1);return {id:'address-file',version:cloudVersion}}
  }
  const context=vm.createContext({
   crypto:nodeCrypto,TextEncoder,btoa,Intl,Date,localStorage,base,
   addressSyncStateKey:'address-state',addressSyncBackupKey:'address-backup',
   automaticCloudSyncEnabled:()=>true,driveOn:true,oneDriveSession:()=>null,restoringBackup:false,oneDriveSyncPaused:false,
   activeCloudStorage:async()=>storage,readAddressBook:async()=>rows,
   storedAddressBook:()=>({v:2}),writeAddressBook:async records=>{actions.push('download');rows=records;values.set('thuis.addressbook.v1','local-changed')},
   dashboard:{hidden:true},document:{hidden:false},busy:()=>busy,notice(){},cloudMessage:t=>actions.push('message:'+t),
   confirm:t=>{actions.push('conflict');return false},
   clearTimeout(){},setTimeout(){return 1}
  })
  vm.runInContext(functions('const addressKey=','async function addressKeyFromPin('),context)
  vm.runInContext(functions('const addressSyncFile=','async function syncCloud('),context)
  if(base){
   const hash=await vm.runInContext(legacy
    ?'addressContactsHash(normalizedAddressContacts(base).map(c=>{const x={...c};delete x.companyCategory;return x}))'
    :'addressContactsHash(normalizedAddressContacts(base))',context)
   values.set('address-state',JSON.stringify({id:'address-file',version:'1',hash,...(legacy?{}:{hashSchema:2})}))
  }
  await vm.runInContext('syncAddressBook()',context)
  return {actions,cloud:()=>cloud,rows:()=>rows,state:()=>JSON.parse(values.get('address-state')||'null'),
   async edit(localRows){rows=localRows;values.set('thuis.addressbook.v1','local-edit-'+Math.random());cloudVersion=String(Number(cloudVersion)+1);await vm.runInContext('syncAddressBook()',context)}}
 }
 const before=[{company:'Testbedrijf',address:'Oud adres'}]
 const edited=[{...before[0],address:'Nieuw adres'}]
 const other=[{...before[0],phone:'0612345678'}]
 let s=await scenario({local:edited,remote:before,base:before})
 assert.deepEqual(s.actions,['upload'])
 assert.equal(s.cloud()[0].address,'Nieuw adres')
 await s.edit([{...edited[0],notes:'Tweede wijziging'}])
 assert.deepEqual(s.actions,['upload','upload'])
 assert.equal(s.cloud()[0].notes,'Tweede wijziging')
 assert.equal(s.state().hashSchema,2)
 // Pre-category sync hash is equivalent only for default Bedrijf.
 s=await scenario({local:edited,remote:before,base:before,legacy:true})
 assert.deepEqual(s.actions,['upload'])
 s=await scenario({local:edited,remote:[{...before[0],companyCategory:'care'}],base:before,legacy:true})
 assert.equal(s.actions.filter(a=>a==='conflict').length,2)
 assert.equal(s.actions.includes('upload'),false)
 s=await scenario({local:before,remote:other,base:before})
 assert.deepEqual(s.actions,['download'])
 assert.equal(s.rows()[0].phone,'0612345678')
 s=await scenario({local:before,remote:other,base:before,busy:true})
 assert.equal(s.actions.some(a=>a.startsWith('message:')),true)
 assert.equal(s.actions.includes('download'),false)
 s=await scenario({local:edited,remote:other,base:before})
 assert.equal(s.actions.filter(a=>a==='conflict').length,2)
 assert.equal(s.actions.includes('upload')||s.actions.includes('download'),false)
 s=await scenario({local:before,remote:before,base:null})
 assert.deepEqual(s.actions,[])
 assert.equal(s.state().hashSchema,2)
 s=await scenario({local:edited,remote:other,base:null})
 assert.equal(s.actions.filter(a=>a==='conflict').length,2)
 s=await scenario({local:before,remote:[],base:before})
 assert.equal(s.actions.filter(a=>a==='conflict').length,2)
})
