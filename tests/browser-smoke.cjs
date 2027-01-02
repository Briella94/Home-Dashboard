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
    let data = await fs.readFile(file)
    // The smoke test uses a documentation-only IP; allow it in the fixture, never in the app.
    if (file === path.join(root, 'energy-meter.js')) data = Buffer.concat([data, Buffer.from("\nconst originalMeterAddressValidation=validEnergyMeterAddress;validEnergyMeterAddress=value=>value==='192.0.2.13'||originalMeterAddressValidation(value);\n")])
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' })
    res.end(data)
  } catch {
    res.writeHead(404); res.end()
  }
})
async function run() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = 'http://127.0.0.1:' + server.address().port
  const browser = await chromium.launch({ headless:true, executablePath:process.env.CHROMIUM_PATH||undefined, args:['--no-sandbox'] })
  try {
    for (const [label, viewport] of [['desktop', {width:1280,height:800}], ['mobile', {width:390,height:844}]]) {
      const context = await browser.newContext({ viewport, locale: 'nl-NL', timezoneId:'Europe/Amsterdam', isMobile:label==='mobile', hasTouch:label==='mobile' })
      await context.route('**/*', route => {
        const url=route.request().url()
        if(url.startsWith(origin+'/'))return route.continue()
        if(url.startsWith('https://api.open-meteo.com/v1/forecast?')){
          const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
          const days=Array.from({length:8},(_,i)=>new Date(Date.parse(today+'T00:00:00Z')+i*86400000).toISOString().slice(0,10))
          const hours=days.flatMap(day=>Array.from({length:24},(_,i)=>day+'T'+String(i).padStart(2,'0')+':00'))
          return route.fulfill({json:{current:{temperature_2m:5,weather_code:3,is_day:1},daily:{time:days,weather_code:days.map(()=>3),temperature_2m_min:days.map(()=>2),temperature_2m_max:days.map(()=>7),precipitation_probability_max:days.map(()=>5)},hourly:{time:hours,precipitation_probability:hours.map(()=>60),precipitation:hours.map(()=>0.5)}}})
        }
        return route.abort()
      })
      await context.addInitScript(() => {
        // Documentation-only address, served entirely by the intercepted meter fixture.
        const mockMeterIp='192.0.2.13'
        localStorage.setItem('dashboard.energy.p1.v1',mockMeterIp)
        const originalFetch=window.fetch.bind(window)
        window.energyFixtureCalls=0
        window.energyFixtureWatts=-500
        window.fetch=(input,init)=>{
          if(String(input)==='http://'+mockMeterIp+'/api/v1/data'){
            window.energyFixtureCalls++
            return Promise.resolve(new Response(JSON.stringify({active_power_w:window.energyFixtureWatts,total_power_import_t1_kwh:1234.125,total_power_import_t2_kwh:2345.25,total_power_export_t1_kwh:100,total_power_export_t2_kwh:200,total_power_import_kwh:3579.375,total_power_export_kwh:300,total_gas_m3:42.5}),{status:200,headers:{'Content-Type':'application/json'}}))
          }
          return originalFetch(input,init)
        }
        if(!localStorage.getItem('thuis.weather.v1'))localStorage.setItem('thuis.weather.v1',JSON.stringify({name:'Testplaats',lat:52,lon:5}))
        if(!localStorage.getItem('thuis.zone.v1'))localStorage.setItem('thuis.zone.v1',JSON.stringify({id:'Asia/Tokyo'}))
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
      const alignment = async selector => {
        const result = await page.evaluate(() => {
          const modal=document.querySelector('dialog[open]')
          const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'&&(!modal||modal.contains(el))
          const buttons=[...document.querySelectorAll('button')].filter(visible)
          const issues=[]
          for(const el of buttons){
            const style=getComputedStyle(el),b=el.getBoundingClientRect()
            const nav=el.matches('nav button:not(#connectAgain,#ahImport)')
            const action=el.matches('button:is(.primary,.add,.border),.taskSections button,.addressViews button,.addressLocationFilters button,.popupCloseBar button')
            if(!nav&&!action)continue
            if(action&&style.textAlign!=='center')continue // Explicit list-style controls.
            if(Math.abs(parseFloat(style.paddingLeft)-parseFloat(style.paddingRight))>1)issues.push((el.id||el.textContent)+' uneven padding')
            if(nav){
              const icon=el.querySelector('svg')
              if(icon){const r=icon.getBoundingClientRect();if(Math.abs((r.left+r.right-b.left-b.right)/2)>2)issues.push(el.id+' icon off center')}
              if(style.justifyContent!=='center'||style.alignItems!=='center')issues.push(el.id+' group off center')
            }
            if(action&&style.textAlign==='center'&&!el.querySelector('svg')){
              const range=document.createRange();range.selectNodeContents(el)
              const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0)
              if(rects.length){
                const l=Math.min(...rects.map(r=>r.left)),r=Math.max(...rects.map(r=>r.right))
                if(Math.abs((l+r-b.left-b.right)/2)>3)issues.push(el.textContent+' label off center')
              }
            }
          }
          return {count:buttons.length,issues}
        })
        console.log(label+' button audit '+selector+': '+result.count+' visible buttons')
        assert.deepEqual(result.issues,[],label+' '+selector+' button alignment')
      }
      const visible = async selector => {
        await page.locator(selector).waitFor({state:'visible', timeout:10000})
        await alignment(selector)
      }
      const tab = async (id, selector) => {
        await page.locator('#' + id).click()
        await visible(selector)
        console.log(label + ': ' + id + ' OK')
      }
      try {
        await page.goto(origin + '/index.html', {waitUntil:'load'})
        await visible('.todayHome')
        // The entire sidebar is centered, with restored gaps and unchanged button padding.
        const checkSidebar = async () => {
          const layout=await page.locator('nav').evaluate(nav=>{
            const style=getComputedStyle(nav),box=nav.getBoundingClientRect()
            const buttons=[...nav.querySelectorAll('button')].filter(el=>el.getClientRects().length).sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top)
            const rects=buttons.map(el=>el.getBoundingClientRect())
            const first=rects[0],last=rects.at(-1)
            const gap=parseFloat(style.rowGap)
            const padding=buttons.filter(el=>!el.matches('#connectAgain,#ahImport')).map(el=>getComputedStyle(el).paddingTop)
            return {direction:style.flexDirection,gap,center:Math.abs((first.top-box.top)-(box.bottom-last.bottom)),padding,
              consistent:rects.slice(1).every((r,i)=>Math.abs(r.top-rects[i].bottom-gap)<1)}
          })
          if(label==='desktop'){
            assert.equal(layout.direction,'column')
            assert.ok(Math.abs(layout.gap-14.4)<0.2)
            assert.ok(layout.center<2,'Sidebar group should be vertically centered')
            assert.ok(layout.consistent)
            assert.ok(layout.padding.every(p=>p==='5px'))
          }else{
            assert.equal(layout.direction,'row')
            assert.ok(Math.abs(layout.gap-5.908)<0.2)
          }
        }
        await checkSidebar()
        if(label==='desktop'){
          // When the sidebar cannot fit, safe centering must not hide the first button.
          const overflow=await page.locator('nav').evaluate(nav=>{
            nav.style.height='200px'
            const buttons=[...nav.querySelectorAll('button')].filter(el=>el.getClientRects().length).sort((a,b)=>a.getBoundingClientRect().top-b.getBoundingClientRect().top)
            const first=buttons[0],last=buttons.at(-1)
            const start=first.getBoundingClientRect().top>=nav.getBoundingClientRect().top
            nav.scrollTop=nav.scrollHeight
            const end=last.getBoundingClientRect().bottom<=nav.getBoundingClientRect().bottom+1
            nav.style.removeProperty('height');nav.scrollTop=0
            return {start,end}
          })
          assert.deepEqual(overflow,{start:true,end:true})
        }
        assert.equal(await page.locator('#emergencyButton').getAttribute('aria-label'),'I.g.v. nood')
        assert.equal(await page.locator('#emergencyButton').evaluate(el=>getComputedStyle(el).webkitTapHighlightColor),'rgba(0, 0, 0, 0)')

        assert.equal(await page.locator('#emergencyButton span').textContent(),'I.g.v. nood')
        assert.equal(await page.locator('#emergencyTitle').textContent(),'In geval van nood')
        await visible('#homeExport')
        assert.match(await page.locator('#homeExport').innerText(),/500 W teruglevering/)
        const beforeResume=await page.evaluate(()=>window.energyFixtureCalls)
        await page.evaluate(()=>{window.energyFixtureWatts=50;document.dispatchEvent(new Event('visibilitychange'))})
        await page.getByText('Teruglevering controleren…',{exact:true}).waitFor({state:'visible'})
        assert.ok(await page.evaluate(()=>window.energyFixtureCalls)>beforeResume)
        await visible('#homeAwayTime')
        assert.match(await page.locator('#homeAwayTime').innerText(),/^Tokyo · [0-9]{2}:[0-9]{2}$/)
        assert.equal(await page.locator('#homeAwayTime').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)<parseFloat(getComputedStyle(document.getElementById('homeTime')).fontSize)),true)
        assert.ok(await page.locator('#homeAwayTime').evaluate(el=>el.getBoundingClientRect().bottom<=document.getElementById('homeTime').getBoundingClientRect().top+1))
        assert.ok(await page.locator('#homeTime').evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector('.homeDate').getBoundingClientRect().top+1))
        await page.locator('.rainToggle').click()
        await visible('#hourlyRain')
        assert.equal(await page.locator('#hourlyRain .rainHour').count(),25)
        assert.match(await page.locator('.rainToggle').innerText(),/5%/)
        assert.match(await page.locator('#hourlyRain .rainHour').nth(1).innerText(),/60%/)
        const currentHour=await page.evaluate(()=>new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',hourCycle:'h23'}).format(new Date())+':00')
        assert.match(await page.locator('#hourlyRain .rainHour').nth(1).innerText(),new RegExp(currentHour))
        const header=page.locator('#hourlyRain .rainSticky')
        assert.match(await header.innerText(),/Komende 24 uur/)
        assert.equal(await header.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 255, 255)')
        assert.equal(await header.evaluate(el=>getComputedStyle(el).position),'sticky')
        await page.locator('#hourlyRain').evaluate(el=>{el.scrollTop=200})
        assert.ok(await header.evaluate(el=>Math.abs(el.getBoundingClientRect().top-el.closest('#hourlyRain').getBoundingClientRect().top)<16))
        await page.locator('.weekWeather summary').click()
        await visible('#weekWeatherDays')
        assert.equal(await page.locator('#hourlyRain').isVisible(),false)
        await page.locator('.weekWeather summary').click()
        assert.equal(await page.locator('#cleaningTab').isVisible(), true)
        await tab('agenda', '#board.timeline')
        const headerMetrics=()=>page.locator('#head').evaluate(el=>[getComputedStyle(el).paddingBlockStart,getComputedStyle(el).paddingBlockEnd,getComputedStyle(el.querySelector('h1')).fontSize])
        const sharedHeader=await headerMetrics()
        assert.equal(await page.locator('.mealPlus').count(),0)
        await page.getByRole('button', {name:'Week', exact:true}).click()
        await visible('#board.week')
        assert.ok(await page.locator('.mealPlus').count()>0)
        await page.getByRole('button', {name:'Dag', exact:true}).click()
        await visible('#board.timeline')
        await tab('kidsTab', '.childHeading')
        assert.deepEqual(await headerMetrics(),sharedHeader)
        await tab('recipesTab', '.bookHeading')
        assert.deepEqual(await headerMetrics(),sharedHeader)
        await page.getByRole('button', {name:'+ Recept', exact:true}).click()
        await visible('#bookmarkDialog[open]')
        await page.locator('#bookmarkName').fill('Testrecept')
        await page.locator('#bookmarkUrl').fill('https://example.test/recept')
        await page.locator('#bookmarkDialog button[type=submit], #bookmarkDialog button.primary').click()
        await page.getByText('Testrecept', {exact:true}).waitFor({state:'visible'})
        await tab('addressTab', '.addressDirectory')
        assert.deepEqual(await headerMetrics(),sharedHeader)
        assert.deepEqual(await page.locator('.addressViews button').allTextContents(),['Contacten','Locaties en openingstijden'])
        assert.ok(await page.locator('.addressViews').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
        await page.getByRole('button', {name:'+ Contact', exact:true}).click()
        await visible('#contactDialog[open]')
        assert.equal(await page.locator('#contactCompanyCategory').isVisible(),false)
        await page.locator('#contactFirstName').fill('Test')
        await page.locator('#contactLastName').fill('Contact')
        await page.locator('#contactDialog button.primary').click()
        await page.getByText('Test Contact', {exact:true}).waitFor({state:'visible'})
        await page.getByRole('button',{name:'Locaties en openingstijden',exact:true}).click()
        await page.getByRole('button',{name:'Alle',exact:true,pressed:true}).waitFor()
        assert.deepEqual(await page.locator('.addressLocationFilters button').allTextContents(),['Alle','Bedrijven','Winkels','Zorginstellingen','Restaurants','Overig'])
        assert.ok(await page.locator('.addressLocationFilters').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
        await page.getByRole('button',{name:'Bedrijven',exact:true}).click()
        await page.getByRole('button',{name:'+ Locatie',exact:true}).click()
        await visible('#contactDialog[open]')
        assert.equal(await page.locator('#contactCompanyCategory').inputValue(),'company')
        await page.locator('#contactCompany').fill('Testbedrijf')
        await page.locator('#contactFirstName').fill('Eerste')
        await page.locator('#contactPersonPhone').fill('0612345678')
        await page.locator('#contactPersonEmail').fill('eerste@example.test')
        await page.locator('#contactPhone').fill('0101234567')
        await page.locator('#contactEmail').fill('bedrijf@example.test')
        await page.locator('#contactAddress').fill('Teststraat 1\n1234 AB Teststad')
        await page.locator('#contactNotes').fill('Bel eerst indien mogelijk.')
        await page.locator('#contactEmergency').check()
        await page.locator('.locationBadgeChoices label').filter({hasText:'PostNL'}).click()
        await page.locator('.locationBadgeChoices label').filter({hasText:'DHL'}).click()
        await page.getByRole('button',{name:'＋ Contactpersoon toevoegen',exact:true}).click()
        await page.locator('.adultContactName').fill('Tweede')
        await page.locator('.adultContactPhone').fill('0622222222')
        await page.locator('.adultContactEmail').fill('tweede@example.test')
        for(const day of ['Ma','Di','Wo','Do','Vr','Za','Zo'])await page.locator('[data-opening-day='+day+']').fill('Hele dag')
        await page.locator('#contactDialog button.primary').click()
        await page.locator('#board').getByText('Testbedrijf',{exact:true}).waitFor({state:'visible'})
        await page.locator('#board').getByText('eerste@example.test',{exact:true}).waitFor({state:'visible'})
        await page.locator('#board').getByText('tweede@example.test',{exact:true}).waitFor({state:'visible'})
        assert.ok(await page.locator('.contactCard .contactDetailsFooter .locationServiceBadges').evaluate(el=>{
          const footer=el.parentElement,details=footer.parentElement
          return el.previousElementSibling.classList.contains('contactNotes')&&details.querySelector('a[href*="maps/search"]')&&el.querySelectorAll('.parcelBadge').length===2&&Math.abs(footer.getBoundingClientRect().bottom-details.getBoundingClientRect().bottom)<1
        }))
        await checkSidebar()
        await (label==='mobile'?page.locator('#emergencyButton').tap():page.locator('#emergencyButton').click())
        await visible('#emergencyDialog[open]')
        assert.equal(await page.locator('#emergencyList .openingStatus').textContent(),'Open')
        assert.equal(await page.locator('#emergencyList .emergencyPhone').innerText(),'0101234567')
        assert.equal(await page.locator('#emergencyList .emergencyActions a[href^="mailto:"]').count(),0)
        assert.equal(await page.locator('#emergencyList .emergencyPhone svg').count(),0)
        assert.equal(await page.locator('#emergencyList .emergencyHoursHeading .openingStatus').textContent(),'Open')
        assert.ok(await page.locator('#emergencyList .emergencyHoursHeading').evaluate(el=>{
          const badge=el.querySelector('.openingStatus'),heading=el.querySelector('h3'),b=badge.getBoundingClientRect(),h=heading.getBoundingClientRect()
          return el.firstElementChild===badge&&(b.right<=h.left+1||b.bottom<=h.top+1)
        }))
        assert.equal(await page.locator('#emergencyList .contactDetails .locationServiceBadges .parcelBadge').count(),2)
        assert.ok(await page.locator('#emergencyList .emergencyActions a').evaluateAll(links=>links.every(link=>{
          const svg=link.querySelector('svg'),bounds=svg?.getBoundingClientRect(),box=link.getBoundingClientRect(),label=link.querySelector('span').getBoundingClientRect()
          return bounds?.width>=16&&bounds.height>=16&&getComputedStyle(svg).stroke!=='none'&&Math.abs((bounds.left-box.left)-(box.right-label.right))<2
        })))

        assert.ok(await page.locator('#emergencyList .emergencyContact').evaluate(card=>{
          const details=card.querySelector('.contactDetails').getBoundingClientRect(),last=card.querySelector('.openingHoursGrid dd:last-child').getBoundingClientRect(),box=card.getBoundingClientRect()
          return Math.abs((details.left-box.left)-(box.right-last.right))<2
        }))

        assert.equal(await page.locator('#emergencyList .emergencyNotes').innerText(),'Bel eerst indien mogelijk.')
        assert.ok(await page.locator('#emergencyList .emergencyName h2').evaluate(el=>{
          const saved=el.textContent
          el.textContent='Een bijzonder lange bedrijfsnaam die over meerdere regels loopt'
          const wrapped=el.getBoundingClientRect().height>parseFloat(getComputedStyle(el).lineHeight)*1.5&&el.scrollWidth<=el.clientWidth+1
          el.textContent=saved
          return wrapped
        }))

        assert.ok(await page.locator('#emergencyList .emergencyContact').evaluate(card=>{
          const name=card.querySelector('.emergencyName').getBoundingClientRect(),phone=card.querySelector('.emergencyPhone').getBoundingClientRect(),notes=card.querySelector('.emergencyNotes').getBoundingClientRect()
          const hours=card.querySelector('.openingHours').getBoundingClientRect()
          return name.right<=phone.left+1&&Math.abs(name.top-phone.top)<2&&notes.top>=phone.bottom-1&&Math.abs(notes.right-phone.right)<1&&hours.top>=notes.bottom-1&&card.scrollWidth<=card.clientWidth+1
        }))

        assert.match(await page.locator('#emergencyList .contactDetails').innerText(),/Teststraat 1\n1234 AB Teststad/)
        assert.ok(await page.locator('#emergencyList .companyPerson').count()===2)
        // Fill the popup with extra cards and check the sticky close button at the top and bottom.
        await page.locator('#emergencyList').evaluate(el=>{for(let i=0;i<8;i++)el.append(el.firstElementChild.cloneNode(true))})
        const visibleClose=()=>page.locator('#emergencyDialog .popupCloseBar button').evaluate(el=>{
          const b=el.getBoundingClientRect(),d=el.closest('dialog').getBoundingClientRect()
          return b.top>=d.top&&b.bottom<=d.bottom+1&&b.top>=0&&b.bottom<=innerHeight+1
        })
        await page.locator('#emergencyDialog').evaluate(el=>el.scrollTop=0)
        assert.ok(await visibleClose())
        await page.locator('#emergencyDialog').evaluate(el=>el.scrollTop=el.scrollHeight)
        assert.ok(await visibleClose())
        await (label==='mobile'?page.touchscreen.tap(1,1):page.mouse.click(1,1))
        await page.locator('#emergencyDialog').waitFor({state:'hidden'})
        await (label==='mobile'?page.locator('#emergencyButton').tap():page.locator('#emergencyButton').click())
        await page.locator('#emergencyDialog .popupCloseBar button').click()
        await page.locator('#emergencyDialog').waitFor({state:'hidden'})
        await page.getByRole('button',{name:'+ Locatie',exact:true}).click()
        await visible('#contactDialog[open]')
        await page.locator('#contactCompany').click()
        assert.equal(await page.locator('#contactDialog').isVisible(),true)
        await (label==='mobile'?page.touchscreen.tap(1,1):page.mouse.click(1,1))
        await page.locator('#contactDialog').waitFor({state:'hidden'})

        // Reclassify an existing company without changing its contact people or emergency flag.
        await page.getByRole('button',{name:'Wijzig Testbedrijf',exact:true}).click()
        await visible('#contactDialog[open]')
        await page.locator('#contactCompanyCategory').selectOption('care')
        await page.locator('#contactDialog button.primary').click()
        await page.getByRole('button',{name:'Zorginstellingen',exact:true,pressed:true}).waitFor()
        await page.locator('#board').getByText('Testbedrijf',{exact:true}).waitFor({state:'visible'})
        assert.equal(await page.locator('#board').getByText('eerste@example.test',{exact:true}).count(),1)
        assert.equal(await page.locator('#board .contactCard .emergencyBadge').count(),1)
        await page.getByRole('button',{name:'Bedrijven',exact:true}).click()
        await page.getByText('Voeg je eerste bedrijf toe.',{exact:true}).waitFor()
        await page.getByRole('button',{name:'Winkels',exact:true}).click()
        await page.getByRole('button',{name:'+ Locatie',exact:true}).click()
        await visible('#contactDialog[open]')
        assert.equal(await page.locator('#contactCompanyCategory').inputValue(),'shop')
        await page.locator('#contactCompany').fill('Testwinkel')
        await page.locator('#contactDialog button.primary').click()
        await page.getByText('Testwinkel',{exact:true}).waitFor({state:'visible'})
        assert.equal(await page.locator('#board').getByText('Testbedrijf',{exact:true}).count(),0)
        await page.reload({waitUntil:'load'})
        await page.getByRole('button',{name:'Winkels',exact:true,pressed:true}).waitFor()
        await page.getByText('Testwinkel',{exact:true}).waitFor({state:'visible'})
        await page.getByRole('button',{name:'Alle',exact:true}).click()
        await page.locator('#board').getByText('Testbedrijf',{exact:true}).waitFor({state:'visible'})
        await page.locator('#board').getByText('Testwinkel',{exact:true}).waitFor({state:'visible'})
        assert.equal(await page.locator('#board').getByText('Test Contact',{exact:true}).count(),0)


        // Restaurants use the same location editor and preserve their category across reloads.
        await page.getByRole('button',{name:'Restaurants',exact:true}).click()
        await page.getByText('Voeg je eerste restaurant toe.',{exact:true}).waitFor()
        await page.getByRole('button',{name:'+ Locatie',exact:true}).click()
        await visible('#contactDialog[open]')
        assert.equal(await page.locator('#contactCompanyCategory').inputValue(),'restaurant')
        await page.locator('#contactCompany').fill('Testrestaurant')
        await page.locator('[data-opening-day=Za]').fill('17:00 - 23:00')
        await page.locator('#contactDialog button.primary').click()
        await page.locator('#board').getByText('Testrestaurant',{exact:true}).waitFor({state:'visible'})
        assert.equal(await page.locator('#board').getByText('Testwinkel',{exact:true}).count(),0)
        await page.reload({waitUntil:'load'})
        await page.getByRole('button',{name:'Restaurants',exact:true,pressed:true}).waitFor()
        await page.locator('#board').getByText('Testrestaurant',{exact:true}).waitFor({state:'visible'})
        await page.getByRole('button',{name:'Alle',exact:true}).click()
        await page.locator('#board').getByText('Testrestaurant',{exact:true}).waitFor({state:'visible'})
        await page.locator('#board').getByText('Testwinkel',{exact:true}).waitFor({state:'visible'})

        // Legacy locations keep their saved type, but no longer show an editable type or badge.
        await page.evaluate(async()=>{
          await writeAddressBook([...await readAddressBook(),
            {location:true,locationName:'Testlocatie A',locationType:'Oude soort',address:'Teststraat 2',parcelServices:['PostNL'],notes:'Testnotitie A',openingHours:'Ma-vr 09:00 - 17:00'},
            {location:true,locationName:'Testlocatie B',locationType:'Andere oude soort',address:'Teststraat 3',notes:'Testnotitie B'}])
        })
        await page.getByRole('button',{name:'Overig',exact:true}).click()
        await page.getByText('Testlocatie A',{exact:true}).waitFor({state:'visible'})
        assert.equal(await page.locator('.addressBookLocations .locationBadge').count(),0)
        assert.equal(await page.getByText('Oude soort',{exact:true}).count(),0)
        assert.equal(await page.locator('.addressBookLocations .addressGroupCards').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),label==='desktop'?2:1)
        assert.ok(await page.locator('.addressBookLocations .addressGroupCards').evaluate(grid=>{
          const cards=[...grid.querySelectorAll('.contactCard')]
          const starts=cards.map(card=>card.querySelector('.contactDetails > p').getBoundingClientRect().top-card.getBoundingClientRect().top)
          return cards.length===2&&!!cards[0].querySelector('.openingHours')&&!cards[1].querySelector('.openingHours')&&Math.abs(starts[0]-starts[1])<1
        }),'Address starts should match with and without opening hours')
        assert.ok(await page.locator('.addressBookLocations .addressGroupCards').evaluate(grid=>{
          const [a,b]=grid.querySelectorAll('.contactCard')
          const footer=a.querySelector('.contactDetailsFooter'),notes=footer.querySelector('.contactNotes'),badges=footer.querySelector('.locationServiceBadges')
          const bFooter=b.querySelector('.contactDetailsFooter')
          return notes.getBoundingClientRect().bottom<=badges.getBoundingClientRect().top&&
            Math.abs(footer.getBoundingClientRect().bottom-a.querySelector('.contactDetails').getBoundingClientRect().bottom)<1&&
            !!bFooter.querySelector('.contactNotes')&&!bFooter.querySelector('.locationServiceBadges')
        }),'Notes and parcel service badges should be anchored under the address')
        await page.getByRole('button',{name:'Wijzig Testlocatie A',exact:true}).click()
        await visible('#contactDialog[open]')
        assert.equal(await page.locator('#contactLocationType').count(),0)
        await page.locator('#contactNotes').fill('Gewijzigde notitie')
        await page.locator('#contactDialog button.primary').click()
        await page.getByText('Gewijzigde notitie',{exact:true}).waitFor({state:'visible'})
        assert.equal(await page.evaluate(async()=>(await readAddressBook()).find(c=>c.locationName==='Testlocatie A').locationType),'Oude soort')
        await page.getByRole('button',{name:'+ Locatie',exact:true}).click()
        await visible('#contactDialog[open]')
        assert.equal(await page.locator('#contactType').inputValue(),'location')
        await page.locator('#contactLocationName').fill('Testlocatie C')
        await page.locator('#contactDialog button.primary').click()
        await page.getByText('Testlocatie C',{exact:true}).waitFor({state:'visible'})
        await page.getByRole('button',{name:'Alle',exact:true}).click()
        await page.locator('#board').getByText('Testlocatie C',{exact:true}).waitFor({state:'visible'})
        await page.locator('#board').getByText('Testbedrijf',{exact:true}).waitFor({state:'visible'})
        await page.locator('#board').getByText('Testwinkel',{exact:true}).waitFor({state:'visible'})

        await tab('energyTab', '.energyPage')
        await page.locator('.energyLive summary').click()
        await visible('#energyRegisterReadings dl')
        const registers=page.locator('#energyRegisterReadings')
        assert.deepEqual(await registers.locator('dt').allTextContents(),['Afname T1','Afname T2','Teruglevering T1','Teruglevering T2','Totale afname','Totale teruglevering','Gas'])
        assert.equal(await registers.locator('dd').count(),7)
        assert.match(await registers.locator('dd').last().textContent(),/42,5 m³/)
        assert.ok(await registers.evaluate(el=>{
          const terms=[...el.querySelectorAll('dt')],values=[...el.querySelectorAll('dd')]
          return terms.every((term,i)=>{const a=term.getBoundingClientRect(),b=values[i].getBoundingClientRect();return Math.abs(a.top-b.top)<1&&(i===0||a.top>terms[i-1].getBoundingClientRect().top)})
        }))
        await page.locator('.energyLive summary').click()
        assert.deepEqual(await headerMetrics(),sharedHeader)
        await visible('#energyMeasuredCosts')
        await visible('#energyMonthCosts')
        await visible('.energyMonthHistory li:last-child')
        assert.equal(await page.locator('.energyMonthHistory li').count(),3)
        assert.ok(await page.locator('.energyTop .energyMeterCard').evaluateAll(cards=>cards.every(card=>parseFloat(getComputedStyle(card).minHeight)===0)))
        assert.ok(await page.locator('.energyTop').evaluate(grid=>{
          const cards=[...grid.children],rects=cards.map(card=>card.getBoundingClientRect())
          grid.style.alignItems='start'
          const natural=cards.map(card=>card.getBoundingClientRect().height)
          grid.style.removeProperty('align-items')
          return rects.every(rect=>{
            const sameRow=rects.map((r,i)=>Math.abs(r.top-rect.top)<1?natural[i]:0)
            return Math.abs(rect.height-Math.max(...sameRow))<1
          })
        }))
        await page.locator('#head').getByRole('button',{name:'Tarieven instellen',exact:true}).click()
        await visible('#energyCalculator')
        assert.deepEqual(await page.locator('.settingsHeader').evaluate(el=>[getComputedStyle(el).paddingBlockStart,getComputedStyle(el).paddingBlockEnd,getComputedStyle(el.querySelector('h1')).fontSize]),sharedHeader)
        const tariffs=page.locator('#energyCalculator')
        await tariffs.locator('[name=tariffFrom]').fill('2027-01-01')
        await tariffs.locator('[name=normal1Total]').fill('0,20')
        await tariffs.locator('[name=offPeak1Total]').fill('0,18')
        await tariffs.locator('[name=gas1Total]').fill('1,00')
        await tariffs.getByRole('button',{name:'Tarieven opslaan'}).click()
        await page.getByText('Tarieven opgeslagen vanaf 01-01-2027.',{exact:true}).waitFor()
        await tariffs.locator('[name=tariffFrom]').fill('2027-02-01')
        assert.equal(await tariffs.locator('[name=normal1Total]').inputValue(),'0,20')
        await tariffs.locator('[name=normal1Total]').fill('0,30')
        await tariffs.getByRole('button',{name:'Tarieven opslaan'}).click()
        await page.getByText('Tarieven opgeslagen vanaf 01-02-2027.',{exact:true}).waitFor()
        await tariffs.locator('[name=tariffHistory]').selectOption('2027-01-01')
        assert.equal(await tariffs.locator('[name=normal1Total]').inputValue(),'0,20')
        await tariffs.locator('[name=tariffHistory]').selectOption('2027-02-01')
        assert.equal(await tariffs.locator('[name=normal1Total]').inputValue(),'0,30')
        assert.equal(await tariffs.locator('[name=gas1Total]').inputValue(),'1,00')
        await tab('energyTab', '.energyPage')
        await page.reload({waitUntil:'load'})
        await visible('.energyPage')
        await tab('cleaningTab', '.generalTasks')
        assert.deepEqual(await headerMetrics(),sharedHeader)
        assert.equal(await page.getByRole('button',{name:'Schoonmaak',exact:true}).count(),0)
        await page.locator('.taskAdd input[name=title]').fill('Algemene testtaak')
        await page.locator('.taskAdd button').click()
        await page.getByRole('checkbox',{name:'Vink af: Algemene testtaak'}).click()
        await page.getByRole('checkbox',{name:'Heropen Algemene testtaak'}).waitFor()
        await page.reload({waitUntil:'load'})
        await visible('.generalTasks')
        await page.getByRole('checkbox',{name:'Heropen Algemene testtaak'}).waitFor()
        await tab('settingsTab', '#namesDialog')
        await visible('#namesForm')
        await page.locator('#tabSettings summary').click()
        await page.locator('[data-tab-toggle=tasks]').uncheck()
        assert.equal(await page.locator('#cleaningTab').isVisible(),false)
        await page.locator('[data-tab-toggle=tasks]').check()
        assert.equal(await page.locator('#cleaningTab').isVisible(),true)
        await tab('overview', '.todayHome')
        // Simulate server-authorized cleaning access without using real credentials.
        await page.evaluate(async () => {
          setCleaningVisibility(true)
          const serial=Date.parse(cleaningToday()+'T00:00:00Z')/86400000+25569
          const tasks=[
            {id:'sample',title:'Testtaak',room:'Keuken',type:'Periodiek',status:'Aan de beurt',lastDone:serial-7,archived:false},
            {id:'once',title:'Eenmalige taak',room:'Hal',type:'Eenmalig',status:'Aan de beurt',archived:false},
            {id:'old',title:'Eerder afgerond',room:'Hal',type:'Eenmalig',status:'Gedaan',lastDone:serial-8,archived:false},
            {id:'other',title:'Nog te doen',room:'Woonkamer',type:'Periodiek',status:'Over tijd',archived:false}
          ]
          window.cleaningTestCalls=[]
          cleaningRequest = async (action,values={}) => {
            window.cleaningTestCalls.push(action)
            if(action==='list')return {enabled:true,tasks:structuredClone(tasks)}
            const task=tasks.find(task=>task.id===values.id)
            if(action==='done'){
              task.lastDone=serial
              task.status=task.type==='Eenmalig'?'Gedaan':'Niet aan de beurt'
            }else if(action==='archive')task.archived=values.archived
            return {ok:true} // exercise compatibility with the deployed Worker
          }
        })
        await tab('cleaningTab', '.generalTasks')
        await page.getByRole('button',{name:'Schoonmaak',exact:true}).click()
        await visible('.cleaningView')
        await page.getByText('Testtaak', {exact:true}).waitFor({state:'visible'})
        assert.equal(await page.getByText('Eerder afgerond',{exact:true}).count(),0)
        await page.getByRole('button',{name:'Eenmalige taak afvinken'}).click()
        await page.getByText('Eenmalige taak',{exact:true}).waitFor({state:'detached'})
        assert.deepEqual(await page.evaluate(()=>window.cleaningTestCalls.slice(-3)),['done','archive','list'])
        await page.getByRole('button',{name:'Testtaak afvinken'}).click()
        await page.getByRole('heading',{name:'Vandaag uitgevoerd',exact:true}).waitFor()
        const completed=page.locator('.cleaningView li').filter({hasText:'Testtaak'})
        assert.match(await completed.innerText(),/Laatst afgerond: \d\d-\d\d-\d{4}/)
        assert.equal(await completed.locator('.cleaningDone').isDisabled(),true)
        assert.equal(await page.locator('[data-tasks] h2').last().textContent(),'Vandaag uitgevoerd')
        await page.getByRole('button',{name:'Per kamer',exact:true}).click()
        assert.equal(await page.locator('[data-tasks] h2').last().textContent(),'Vandaag uitgevoerd')
        assert.equal(await page.getByRole('button',{name:'Archief',exact:true}).count(),0)
        assert.equal(await page.getByText('Eerder afgerond',{exact:true}).count(),0)
        assert.equal(await page.getByText('Eenmalige taak',{exact:true}).count(),0)
        // Check the task layout itself fits within its container on both viewports.
        assert.equal(await page.locator('.cleaningView').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true)
        await page.evaluate(() => clearCleaningAccess())
        assert.equal(await page.locator('#cleaningTab').isVisible(),true)
        await visible('.generalTasks')
        assert.equal(await page.getByRole('button',{name:'Schoonmaak',exact:true}).count(),0)
        await tab('overview', '.todayHome')
        await page.reload({waitUntil:'load'})
        await visible('.todayHome')
        await tab('recipesTab', '.bookHeading')
        await page.getByText('Testrecept', {exact:true}).waitFor({state:'visible'})
        await tab('addressTab', '.addressDirectory')
        await page.getByRole('button',{name:'Contacten',exact:true}).click()
        await page.getByText('Test Contact', {exact:true}).waitFor({state:'visible'})
        await page.getByRole('button',{name:'Locaties en openingstijden',exact:true}).click()
        await page.getByRole('button',{name:'Zorginstellingen',exact:true}).click()
        await page.locator('#board').getByText('eerste@example.test',{exact:true}).waitFor({state:'visible'})
        await page.locator('#board').getByText('tweede@example.test',{exact:true}).waitFor({state:'visible'})
        assert.deepEqual(errors, [], label + ' JavaScript errors')
        console.log(label + ': all tab and persistence checks passed')
      } finally {
        await context.close()
      }
    }
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 }).finally(() => server.close())
