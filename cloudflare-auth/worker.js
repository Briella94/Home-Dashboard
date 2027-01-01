const encoder = new TextEncoder()
const decoder = new TextDecoder()
const googleScope = 'https://www.googleapis.com/auth/calendar.events'
function googleScopes(options) {
  return [
    'openid', 'email',
    googleScope + (options.write === true ? '' : '.readonly'),
    ...(options.calendarList === true ? ['https://www.googleapis.com/auth/calendar.calendarlist.readonly'] : []),
    ...(options.categories === true ? ['https://www.googleapis.com/auth/calendar.calendars.readonly'] : []),
    ...(options.cloud === true ? ['https://www.googleapis.com/auth/drive.appdata'] : [])
  ].join(' ')
}
function googleReady(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && /^[A-Za-z0-9_-]{43}$/.test(env.SESSION_KEY || ''))
}
function microsoftReady(env) {
  return Boolean(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET && /^[A-Za-z0-9_-]{43}$/.test(env.SESSION_KEY || ''))
}

const oneDriveScopes = 'offline_access https://graph.microsoft.com/Files.ReadWrite.AppFolder'

function microsoftScopes(write) {
  return 'offline_access https://graph.microsoft.com/Calendars.' + (write === true ? 'ReadWrite' : 'Read')
}

function bytesToBase64url(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function base64urlToBytes(value) {
  const normalized = value.replaceAll('-', '+').replaceAll('_', '/')
  const binary = atob(normalized + '='.repeat((4 - normalized.length % 4) % 4))
  return Uint8Array.from(binary, char => char.charCodeAt(0))
}

async function sessionKey(env) {
  const raw = base64urlToBytes(env.SESSION_KEY || '')
  if (raw.byteLength !== 32) throw new Error('SESSION_KEY must contain 32 bytes')
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

async function seal(value, env) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await sessionKey(env),
    encoder.encode(JSON.stringify(value))
  )
  return bytesToBase64url(iv) + '.' + bytesToBase64url(new Uint8Array(encrypted))
}

async function open(value, env) {
  const [iv, encrypted, extra] = String(value || '').split('.')
  if (!iv || !encrypted || extra) throw new Error('Invalid encrypted value')
  const clear = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64urlToBytes(iv) },
    await sessionKey(env),
    base64urlToBytes(encrypted)
  )
  return JSON.parse(decoder.decode(clear))
}

function appURL(env) {
  const url = new URL(env.APP_URL || 'https://briella94.github.io/Home-Dashboard/')
  if (url.protocol !== 'https:') throw new Error('APP_URL must use HTTPS')
  return url
}

function allowedReturn(value, env) {
  const expected = appURL(env)
  const candidate = new URL(value || expected.href)
  if (candidate.origin !== expected.origin || candidate.pathname !== expected.pathname) {
    throw new Error('Return URL is not allowed')
  }
  candidate.hash = ''
  return candidate.href
}

function corsHeaders(request, env) {
  const origin = request.headers.get('Origin') || ''
  const expected = appURL(env).origin
  return origin === expected ? {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  } : { 'Vary': 'Origin' }
}

function json(request, env, value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders(request, env) }
  })
}

function validOrigin(request, env) {
  return request.headers.get('Origin') === appURL(env).origin
}

async function readJSON(request) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) throw new Error('JSON required')
  return request.json()
}

async function start(request, env) {
  if (!validOrigin(request, env)) return json(request, env, { error: 'origin' }, 403)
  const body = await readJSON(request)
  const provider = ['google', 'microsoft', 'onedrive'].includes(body.provider) ? body.provider : ''
  if (!provider) return json(request, env, { error: 'provider' }, 400)
  if (!(provider === 'google' ? googleReady(env) : microsoftReady(env))) return json(request, env, { error: 'not_configured' }, 503)
  const returnUrl = allowedReturn(body.returnUrl, env)
  const csrf = bytesToBase64url(crypto.getRandomValues(new Uint8Array(24)))
  const verifier = bytesToBase64url(crypto.getRandomValues(new Uint8Array(32)))
  const challenge = bytesToBase64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(verifier))))
  const scopes = provider === 'google' ? googleScopes(body) : provider === 'onedrive' ? oneDriveScopes : microsoftScopes(body.write)
  const state = await seal({ kind: 'state', csrf, verifier, scopes, returnUrl, provider, created: Date.now() }, env)
  const redirectUri = new URL('/auth/callback', request.url).href
  const google = provider === 'google'
  const url = new URL(google ? 'https://accounts.google.com/o/oauth2/v2/auth' : 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize')
  const params = {
    client_id: google ? env.GOOGLE_CLIENT_ID : env.MICROSOFT_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    response_mode: 'query',
    scope: scopes,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state
  }
  if (google) Object.assign(params, { access_type: 'offline', prompt: 'select_account consent' })
  else params.prompt = 'select_account'
  url.search = new URLSearchParams(params)
  return json(request, env, { url: url.href, csrf })
}

async function exchangeCode(request, env, code, {provider, verifier, scopes}) {
  const google = provider === 'google'
  const response = await fetch(google ? 'https://oauth2.googleapis.com/token' : 'https://login.microsoftonline.com/common/oauth2/v2.0/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      code_verifier: verifier,
      client_id: google ? env.GOOGLE_CLIENT_ID : env.MICROSOFT_CLIENT_ID,
      client_secret: google ? env.GOOGLE_CLIENT_SECRET : env.MICROSOFT_CLIENT_SECRET,
      redirect_uri: new URL('/auth/callback', request.url).href,
      grant_type: 'authorization_code',
      ...(google ? {} : { scope: scopes })
    })
  })
  const data = await response.json()
  if (!response.ok || !data.refresh_token) throw new Error('Provider did not return a refresh token')
  return data
}

async function callback(request, env) {
  let state
  try {
    const url = new URL(request.url)
    state = await open(url.searchParams.get('state'), env)
    if (state?.kind !== 'state' || !state.csrf || !state.verifier || !state?.returnUrl || !['google', 'microsoft', 'onedrive'].includes(state.provider) || Date.now() - state.created > 10 * 60 * 1000) throw new Error('Expired state')
    const code = url.searchParams.get('code')
    if (!code) throw new Error(url.searchParams.get('error') || 'No authorization code')
    const tokens = await exchangeCode(request, env, code, state)
    const session = await seal({
      kind: 'session',
      provider: state.provider,
      refreshToken: tokens.refresh_token,
      scope: tokens.scope || state.scopes,
      requestedScope: state.scopes,
      created: Date.now()
    }, env)
    const target = new URL(allowedReturn(state.returnUrl, env))
    target.hash = new URLSearchParams({ oauth_provider: state.provider, oauth_session: session, oauth_state: state.csrf })
    return new Response(null, { status: 302, headers: { Location: target.href, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
  } catch {
    const target = new URL(state?.kind === 'state' ? allowedReturn(state.returnUrl, env) : appURL(env).href)
    target.hash = new URLSearchParams({ oauth_error: 'authorization_failed', oauth_state: state?.csrf || '' })
    return new Response(null, { status: 302, headers: { Location: target.href, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
  }
}

async function refresh(request, env) {
  if (!validOrigin(request, env)) return json(request, env, { error: 'origin' }, 403)
  let stored
  try {
    const { session } = await readJSON(request)
    stored = await open(session, env)
    if (stored?.kind !== 'session' || !stored.refreshToken || !['google', 'microsoft', 'onedrive'].includes(stored.provider)) throw new Error('Invalid session')
  } catch {
    return json(request, env, { error: 'login' }, 401)
  }
  if (!(stored.provider === 'google' ? googleReady(env) : microsoftReady(env))) return json(request, env, { error: 'not_configured' }, 503)
  try {
    const google = stored.provider === 'google'
    const response = await fetch(google ? 'https://oauth2.googleapis.com/token' : 'https://login.microsoftonline.com/common/oauth2/v2.0/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: google ? env.GOOGLE_CLIENT_ID : env.MICROSOFT_CLIENT_ID,
        client_secret: google ? env.GOOGLE_CLIENT_SECRET : env.MICROSOFT_CLIENT_SECRET,
        refresh_token: stored.refreshToken,
        grant_type: 'refresh_token',
        ...(google ? {} : { scope: stored.requestedScope || (stored.provider === 'onedrive' ? oneDriveScopes : microsoftScopes(false)) })
      })
    })
    const data = await response.json()
    if (!response.ok || !data.access_token) {
      return data.error === 'invalid_grant'
        ? json(request, env, { error: 'login' }, 401)
        : json(request, env, { error: 'upstream' }, 503)
    }
    const rotated = data.refresh_token ? await seal({ ...stored, refreshToken: data.refresh_token, scope: data.scope || stored.scope }, env) : ''
    return json(request, env, {
      provider: stored.provider,
      access_token: data.access_token,
      expires_in: data.expires_in || 3600,
      scope: data.scope || stored.scope || '',
      session: rotated
    })
  } catch {
    return json(request, env, { error: 'upstream' }, 503)
  }
}

async function logout(request, env) {
  if (!validOrigin(request, env)) return json(request, env, { error: 'origin' }, 403)
  try {
    const { session } = await readJSON(request)
    const stored = await open(session, env)
    if (stored?.kind === 'session' && stored.refreshToken && stored.provider === 'google') {
      await fetch('https://oauth2.googleapis.com/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: stored.refreshToken })
      })
    }
  } catch {}
  return json(request, env, { ok: true })
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request, env) })
    const path = new URL(request.url).pathname
    try {
      if (request.method === 'GET' && path === '/health') return json(request, env, { ok: true, version: 2, googleReady: googleReady(env), microsoftReady: microsoftReady(env) })
      if (request.method === 'POST' && path === '/auth/cleaning') return await cleaningRequest(request, env)
      if (request.method === 'POST' && path === '/auth/start') return await start(request, env)
      if (request.method === 'GET' && path === '/auth/callback') return await callback(request, env)
      if (request.method === 'POST' && path === '/auth/token') return await refresh(request, env)
      if (request.method === 'POST' && path === '/auth/logout') return await logout(request, env)
      return json(request, env, { error: 'not_found' }, 404)
    } catch {
      return json(request, env, { error: 'request_failed' }, 400)
    }
  }
}

function cleaningDenied(reason) {
  console.warn('Cleaning access denied: ' + reason)
  return false
}

async function cleaningIdentity(accessToken, env) {
  if (!env.CLEANING_OWNER_EMAIL) return cleaningDenied('owner_not_configured')
  if (typeof accessToken !== 'string' || !accessToken || accessToken.length > 4096) return cleaningDenied('token_missing_or_invalid')
  const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: 'Bearer ' + accessToken }
  })
  if (!response.ok) return cleaningDenied('userinfo_http_' + response.status)
  const user = await response.json()
  if (user.email_verified !== true) return cleaningDenied('email_not_verified')
  if (typeof user.email !== 'string' || user.email.toLowerCase() !== env.CLEANING_OWNER_EMAIL.trim().toLowerCase()) return cleaningDenied('owner_mismatch')
  return true
}

async function cleaningSheetToken(env) {
  const account = JSON.parse(env.CLEANING_SERVICE_ACCOUNT)
  const endpoint = 'https://oauth2.googleapis.com/token'
  const now = Math.floor(Date.now() / 1000)
  const encode = value => bytesToBase64url(encoder.encode(JSON.stringify(value)))
  const unsigned = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({
    iss: account.client_email, aud: endpoint, scope: 'https://www.googleapis.com/auth/spreadsheets',
    iat: now, exp: now + 600
  })
  const pem = account.private_key.replace(/-----[^-]+-----|\s/g, '')
  const key = await crypto.subtle.importKey('pkcs8', base64urlToBytes(pem), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, encoder.encode(unsigned))
  const response = await fetch(endpoint, { method: 'POST', body: new URLSearchParams({
    grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
    assertion: unsigned + '.' + bytesToBase64url(new Uint8Array(signature))
  }) })
  const result = await response.json()
  if (!response.ok || !result.access_token) throw new Error('Sheets authentication failed')
  return result.access_token
}

function cleaningCompletion(row, serial) {
  const once = String(row[3] || '').trim().toLowerCase() === 'eenmalig'
  const completed = once && (row[16] === 'Gedaan' || (row[11] !== undefined && row[11] !== null && row[11] !== '' && row[11] !== 0))
  const history = !completed && row[11] !== serial ? [serial, row[11] ?? '', row[12] ?? ''] : null
  return { once, completed, history }
}
function cleaningTodaySerial(now = new Date()) {
  const today = new Intl.DateTimeFormat('sv-SE',{ timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit' }).format(now)
  return Date.parse(today+'T00:00:00Z') / 86400000 + 25569
}

async function cleaningRequest(request, env) {
  if (!validOrigin(request, env)) return json(request, env, { error: 'origin' }, 403)
  const body = await readJSON(request)
  const ready = env.CLEANING_ENABLED !== 'true' ? cleaningDenied('feature_disabled')
    : !/^[\w-]+$/.test(env.CLEANING_SHEET_ID || '') ? cleaningDenied('invalid_sheet_id')
    : !env.CLEANING_SERVICE_ACCOUNT ? cleaningDenied('service_account_missing')
    : await cleaningIdentity(body.token, env)
  if (!ready) {
    return json(request, env, { enabled: false })
  }
  if (body.action === 'status') return json(request, env, { enabled: true })
  const token = await cleaningSheetToken(env)
  const base = 'https://sheets.googleapis.com/v4/spreadsheets/' + env.CLEANING_SHEET_ID
  async function sheets(path, method = 'GET', data) {
    const response = await fetch(base + path, { method, headers: {
      Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'
    }, body: data ? JSON.stringify(data) : undefined })
    if (!response.ok) throw new Error('Sheets request failed')
    return response.json()
  }
  const valuePath = range => '/values/' + encodeURIComponent('Taken!' + range)
  const result = await sheets(valuePath('A3:T') + '?valueRenderOption=UNFORMATTED_VALUE')
  const [headers, ...rows] = result.values || []
  if (headers?.[0] !== 'Categorie' || headers[1] !== 'Taak' || headers[11] !== 'Laatst gedaan' ||
      headers[16] !== 'Status' || headers[18] !== 'Taak-ID' || headers[19] !== 'Gearchiveerd') {
    return json(request, env, { error: 'sheet_layout' }, 409)
  }
  if (body.action === 'list') return json(request, env, { enabled: true, tasks: rows.filter(row => row[1]).map(row => ({
    room: row[0], title: row[1], type: row[3], repeat: row[4], duration: row[6],
    lastDone: row[11], status: row[16], note: row[17], id: row[18], archived: row[19] === true
  })) })
  if (typeof body.id !== 'string' || !/^[\w-]{1,100}$/.test(body.id)) return json(request, env, { error: 'task_id' }, 400)
  const matches = rows.map((row, index) => row[18] === body.id ? index : -1).filter(index => index >= 0)
  if (matches.length > 1) return json(request, env, { error: 'duplicate_task' }, 409)
  const match = matches[0]
  if (body.action === 'add') {
    if (match !== undefined) return json(request, env, { ok: true })
    const title = typeof body.title === 'string' ? body.title.trim() : ''
    const room = typeof body.room === 'string' ? body.room.trim() : ''
    const repeat = body.repeat
    if (!title || !room || title.length > 160 || room.length > 80 ||
        !Number.isInteger(repeat) || repeat < 0 || repeat > 3650) return json(request, env, { error: 'task_fields' }, 400)
    const formula = ['=IF(OR(INDEX(E:E;ROW())="";INDEX(L:L;ROW())="");"";INDEX(L:L;ROW())+INDEX(E:E;ROW()))',
      '=IF(OR(INDEX(F:F;ROW())="";INDEX(L:L;ROW())="");"";INDEX(L:L;ROW())+INDEX(F:F;ROW()))',
      '=IF(INDEX(D:D;ROW())="Eenmalig";IF(INDEX(L:L;ROW())="";"Aan de beurt";"Gedaan");IF(INDEX(L:L;ROW())="";"Nog te bepalen";IF(TODAY()<INDEX(O:O;ROW());"Niet aan de beurt";IF(TODAY()<INDEX(P:P;ROW());"Aan de beurt";"Over tijd"))))']
    const cells = [room,title,'',repeat ? 'Periodiek' : 'Eenmalig',repeat || '',repeat ? repeat * 2 : '',
      '','','','','','','','','','','','',body.id,false].map(value => ({
      userEnteredValue: typeof value === 'boolean' ? { boolValue: value } : typeof value === 'number' ? { numberValue: value } : { stringValue: value }
    }))
    formula.forEach((value,index) => { cells[14+index] = { userEnteredValue: { formulaValue: value } } })
    for (const index of [11,12,13,14,15]) cells[index].userEnteredFormat = { numberFormat:{ type:'DATE',pattern:'dd-mm-yyyy' } }
    cells[19].dataValidation = { condition: { type: 'BOOLEAN' }, strict: true, showCustomUi: true }
    const meta = await sheets('?fields=sheets(properties(sheetId,title))')
    const tab = meta.sheets.find(sheet => sheet.properties.title === 'Taken')
    await sheets(':batchUpdate','POST',{ requests:[{ appendCells:{ sheetId: tab.properties.sheetId,
      rows:[{ values: cells }], fields:'userEnteredValue,userEnteredFormat,dataValidation' } }] })
  } else {
    if (match === undefined) return json(request, env, { error: 'task_missing' }, 404)
    const row = rows[match]
    const number = match + 4
    const current = await sheets(valuePath('S' + number) + '?valueRenderOption=UNFORMATTED_VALUE')
    if (current.values?.[0]?.[0] !== body.id) return json(request, env, { error: 'task_moved' }, 409)
    const today = cleaningTodaySerial()
    let serial = today
    if (body.action === 'doneOn') {
      const iso = body.date
      const ms = typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? Date.parse(iso+'T00:00:00Z') : NaN
      serial = ms / 86400000 + 25569
      const last = row[11] || 0
      if (!Number.isInteger(serial) || new Date(ms).toISOString().slice(0,10) !== iso ||
          serial < 1 || serial > today || !Number.isInteger(last) || serial < last)
        return json(request, env, { error: 'invalid_completion_date' }, 400)
    }
    const completion = cleaningCompletion(row, serial)
    if (body.action === 'archive' && typeof body.archived === 'boolean') {
      if (!body.archived && completion.completed) return json(request, env, { error: 'completed_once' }, 409)
      await sheets(valuePath('T' + number) + '?valueInputOption=RAW','PUT',{ values:[[body.archived]] })
    } else if (['done','doneOn'].includes(body.action) && (row[19] !== true || completion.completed)) {
      const data = []
      if (completion.history) data.push({ range:'Taken!L'+number+':N'+number, values:[completion.history] })
      if (completion.once && row[19] !== true) data.push({ range:'Taken!T'+number, values:[[true]] })
      if (data.length) await sheets('/values:batchUpdate','POST',{ valueInputOption:'RAW', data })
      return json(request, env, { ok:true, archived:completion.once })
    } else return json(request, env, { error: 'task_action' }, 400)
  }
  return json(request, env, { ok: true })
}
