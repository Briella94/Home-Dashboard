const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { test } = require('node:test')
const vm = require('node:vm')

const root = join(__dirname, '..')
const html = readFileSync(join(root, 'index.html'), 'utf8')
function functions(start, end) {
  const from = html.indexOf(start)
  const to = html.indexOf(end, from)
  assert.ok(from >= 0 && to > from, start)
  return html.slice(from, to)
}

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
    fullBackupRequest: async () => { events.push('download'); return backup },
    validFullBackup: () => true, driveOn: true, clearTimeout() {}, cloudTimer: 0,
    applyFullBackup: async snapshot => { events.push(snapshot.name); if (snapshot === backup) throw Error() },
    fullBackupDialog: { close: () => events.push('closed') }, alert() {}, location: { reload() {} }
  })
  vm.runInContext(functions('async function restoreFullBackup(', 'async function recoverAddressBook('), context)
  await vm.runInContext("restoreFullBackup('test','gisteren')", context)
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
  assert.doesNotMatch(html, /accounts\.google\.com\/gsi\/client|apps\.googleusercontent\.com/)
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
