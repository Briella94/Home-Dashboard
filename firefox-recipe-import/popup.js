// Firefox copies this function into the current tab on an explicit button press.
function readAllerhandeRecipe() {
  const url = new URL(location.href)
  if (url.protocol !== 'https:' || !['ah.nl', 'www.ah.nl'].includes(url.hostname) ||
      !/^\/allerhande\/recept\/R-R\d+(?:\/|$)/i.test(url.pathname)) {
    return { error: 'Open eerst een Allerhande-recept op ah.nl in Firefox.' }
  }
  if (/access blocked|access denied|toegang geweigerd/i.test(document.title)) {
    return { error: 'Open eerst de gewone receptpagina. AH toont nu een blokkadepagina.' }
  }

  function findRecipe(data) {
    if (Array.isArray(data)) {
      for (const item of data) {
        const recipe = findRecipe(item)
        if (recipe) return recipe
      }
      return null
    }
    if (!data || typeof data !== 'object') return null
    if ([data['@type']].flat().includes('Recipe')) return data
    return findRecipe(data['@graph']) || findRecipe(data.mainEntity)
  }
  function extractLines(value) {
    if (Array.isArray(value)) return value.flatMap(extractLines)
    if (typeof value === 'string') return value.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
    if (value && typeof value === 'object') return extractLines(value.itemListElement || value.text)
    return []
  }
  function visibleSection(lines, startHeading, endHeading) {
    const start = lines.findIndex(line => startHeading.test(line))
    if (start === -1) return []
    const end = lines.findIndex((line, i) => i > start && endHeading.test(line))
    return lines.slice(start + 1, end === -1 ? lines.length : end)
      .filter(line => !/^\d+[.)]?$|^Aantal personen/i.test(line))
  }

  let recipe
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { recipe = findRecipe(JSON.parse(script.textContent)) } catch {}
    if (recipe) break
  }
  let ingredients = extractLines(recipe?.recipeIngredient)
  let steps = extractLines(recipe?.recipeInstructions)
  if (!ingredients.length || !steps.length) {
    const lines = extractLines(document.querySelector('main')?.innerText)
    ingredients = ingredients.length ? ingredients : visibleSection(lines,
      /^Ingrediënten(?:\s*[:(].*)?$/i, /^(Kies producten|Ontdek meer|Aan de slag|Bereiding|Dit heb je nodig)/i)
    steps = steps.length ? steps : visibleSection(lines,
      /^(Aan de slag|Bereiding)\s*:?$/i, /^(Wat vond je|Voedingswaarden|Gerelateerde recepten|Ingrediënten)/i)
  }
  const name = [recipe?.name, document.querySelector('main h1')?.textContent]
    .find(value => typeof value === 'string' && value.trim())?.trim()
  if (!name || !ingredients.length || !steps.length) {
    return { error: 'Ik kon de titel, ingrediënten en bereiding niet vinden. Wacht tot het recept is geladen en probeer opnieuw.' }
  }

  const image = [recipe?.image].flat()[0]
  const photo = (typeof image === 'string' ? image : image?.url || image?.contentUrl)
    || document.querySelector('meta[property="og:image"]')?.content || ''
  url.search = ''
  url.hash = ''
  return {
    name,
    url: url.href,
    photo,
    details: {
      ingredients,
      steps,
      portions: String([recipe?.recipeYield].flat()[0] || ''),
      time: String(recipe?.totalTime || recipe?.cookTime || recipe?.prepTime || '')
        .replace(/^PT/, '').replace('H', ' uur ').replace('M', ' min').trim()
    }
  }
}

const button = document.getElementById('save')
const status = document.getElementById('status')
button.addEventListener('click', async () => {
  button.disabled = true
  status.textContent = 'Recept lezen…'
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
    if (tab?.id == null || !/^https:\/\/(?:www\.)?ah\.nl\/allerhande\/recept\//i.test(tab.url || '')) {
      throw Error('Open eerst een Allerhande-recept op ah.nl in Firefox.')
    }
    const [injection] = await browser.scripting.executeScript({
      target: { tabId: tab.id },
      func: readAllerhandeRecipe
    })
    const recipe = injection?.result
    if (!recipe || recipe.error) throw Error(recipe?.error || 'Het recept kon niet worden gelezen.')
    const target = new URL('https://briella94.github.io/Home-Dashboard/')
    target.hash = new URLSearchParams({ allerhande: JSON.stringify(recipe) })
    if (target.hash.length > 48000) throw Error('Dit recept is te lang om in één keer over te nemen.')
    await browser.tabs.create({ url: target.href })
    status.textContent = 'Bevestig het opslaan in het receptenboek.'
  } catch (error) {
    status.textContent = error.message || 'Het recept kon niet worden overgenomen.'
  } finally {
    button.disabled = false
  }
})
