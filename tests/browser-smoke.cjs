// Real browser smoke test. All requests outside localhost are blocked.
const assert = require('node:assert/strict')
const http = require('node:http')
const fs = require('node:fs/promises')
const path = require('node:path')
const { chromium } = require('playwright')
const root = path.resolve(__dirname, '..')
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' }
const server = http.createServer(async (req, res) => {
  try {
    const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname))
    if (!file.startsWith(root + path.sep)) throw Error('Invalid path')
    const data = await fs.readFile(file)
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404); res.end()
  }
})
async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + server.address().port
  const browser = await chromium.launch({ headless: true })
  try {
    for (const [label, viewport] of [['desktop', {width:1280,height:800}], ['mobile', {width:390,height:844}]]) {
      const context = await browser.newContext({ viewport, locale: 'nl-NL', timezoneId:'Europe/Amsterdam', isMobile:label==='mobile', hasTouch:label==='mobile' })
      await context.route('**/*', route => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort())
      await context.addInitScript(() => {
        if (!localStorage.getItem('thuis.columns.v2')) {
          localStorage.setItem('thuis.columns.v2', JSON.stringify({
            names:['Mama','Papa','Kind'],childProfiles:[false,false,true],childOptions:true
          }))
        }
      })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', err => errors.push(err.message))
      page.on('dialog', dialog => dialog.dismiss())
      const visible = async selector => page.locator(selector).waitFor({state:'visible', timeout:10000})
      const tab = async (id, selector) => {
        await page.locator('#' + id).click()
        await visible(selector)
        console.log(label + ': ' + id + ' OK')
      }
      try {
        await page.goto(origin + '/index.html', {waitUntil:'load'})
        await visible('.todayHome')
        assert.equal(await page.locator('#cleaningTab').isVisible(), false)
        await tab('agenda', '#board.timeline')
        await page.getByRole('button', {name:'Week', exact:true}).click()
        await visible('#board.week')
        await page.getByRole('button', {name:'Dag', exact:true}).click()
        await visible('#board.timeline')
        await tab('kidsTab', '.childHeading')
        await tab('recipesTab', '.bookHeading')
        await page.getByRole('button', {name:'+ Recept', exact:true}).click()
        await visible('#bookmarkDialog[open]')
        await page.locator('#bookmarkName').fill('Testrecept')
        await page.locator('#bookmarkUrl').fill('https://example.test/recept')
        await page.locator('#bookmarkDialog button[type=submit], #bookmarkDialog button.primary').click()
        await page.getByText('Testrecept', {exact:true}).waitFor({state:'visible'})
        await tab('addressTab', '.addressDirectory')
        await page.getByRole('button', {name:'+ Contact', exact:true}).click()
        await visible('#contactDialog[open]')
        await page.locator('#contactFirstName').fill('Test')
        await page.locator('#contactLastName').fill('Contact')
        await page.locator('#contactDialog button.primary').click()
        await page.getByText('Test Contact', {exact:true}).waitFor({state:'visible'})
        await tab('energyTab', '.energyPage')
        await tab('settingsTab', '#namesDialog')
        await visible('#namesForm')
        await tab('overview', '.todayHome')
        // Simulate the existing per-account Drive preference without using real credentials.
        await page.evaluate(async () => {
          await syncCleaningPreference({name:'Google Drive',active:()=>true,find:async()=>({id:'fixture'}),read:async()=>({schoonmaakTonen:true})})
          cleaningRequest = async () => ({enabled:true,tasks:[{id:'sample',title:'Testtaak',room:'Keuken',status:'Aan de beurt',archived:false}]})
        })
        await tab('cleaningTab', '.cleaningView')
        await page.getByText('Testtaak', {exact:true}).waitFor({state:'visible'})
        await page.evaluate(() => clearCleaningAccess())
        assert.equal(await page.locator('#cleaningTab').isVisible(),false)
        await tab('overview', '.todayHome')
        await page.reload({waitUntil:'load'})
        await visible('.todayHome')
        await tab('recipesTab', '.bookHeading')
        await page.getByText('Testrecept', {exact:true}).waitFor({state:'visible'})
        await tab('addressTab', '.addressDirectory')
        await page.getByText('Test Contact', {exact:true}).waitFor({state:'visible'})
        assert.deepEqual(errors, [], label + ' JavaScript errors')
        console.log(label + ': all tab and persistence checks passed')
      } finally {
        await context.close()
      }
    }
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => server.close())
