const encoder = new TextEncoder()
const decoder = new TextDecoder()
const googleScopes = [
  'https://www.googleapis.com/auth/calendar.events.readonly',
  'https://www.googleapis.com/auth/calendar.calendars.readonly',
  'https://www.googleapis.com/auth/drive.appdata'
]
const microsoftScopes = ['offline_access', 'https://graph.microsoft.com/Calendars.Read']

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
  const provider = body.provider === 'microsoft' ? 'microsoft' : body.provider === 'google' ? 'google' : ''
  if (!provider) return json(request, env, { error: 'provider' }, 400)
  const returnUrl = allowedReturn(body.returnUrl, env)
  const csrf = bytesToBase64url(crypto.getRandomValues(new Uint8Array(24)))
  const state = await seal({ csrf, returnUrl, provider, created: Date.now() }, env)
  const redirectUri = new URL('/auth/callback', request.url).href
  const google = provider === 'google'
  const url = new URL(google ? 'https://accounts.google.com/o/oauth2/v2/auth' : 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize')
  const params = {
    client_id: google ? env.GOOGLE_CLIENT_ID : env.MICROSOFT_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    response_mode: 'query',
    scope: (google ? googleScopes : microsoftScopes).join(' '),
    state
  }
  if (google) Object.assign(params, { access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' })
  else params.prompt = 'select_account'
  url.search = new URLSearchParams(params)
  return json(request, env, { url: url.href, csrf })
}

async function exchangeCode(request, env, code, provider) {
  const google = provider === 'google'
  const response = await fetch(google ? 'https://oauth2.googleapis.com/token' : 'https://login.microsoftonline.com/common/oauth2/v2.0/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: google ? env.GOOGLE_CLIENT_ID : env.MICROSOFT_CLIENT_ID,
      client_secret: google ? env.GOOGLE_CLIENT_SECRET : env.MICROSOFT_CLIENT_SECRET,
      redirect_uri: new URL('/auth/callback', request.url).href,
      grant_type: 'authorization_code',
      ...(google ? {} : { scope: microsoftScopes.join(' ') })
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
    if (!state?.csrf || !state?.returnUrl || !['google', 'microsoft'].includes(state.provider) || Date.now() - state.created > 10 * 60 * 1000) throw new Error('Expired state')
    const code = url.searchParams.get('code')
    if (!code) throw new Error(url.searchParams.get('error') || 'No authorization code')
    const tokens = await exchangeCode(request, env, code, state.provider)
    const session = await seal({
      provider: state.provider,
      refreshToken: tokens.refresh_token,
      scope: tokens.scope || (state.provider === 'google' ? googleScopes : microsoftScopes).join(' '),
      created: Date.now()
    }, env)
    const target = new URL(allowedReturn(state.returnUrl, env))
    target.hash = new URLSearchParams({ oauth_provider: state.provider, oauth_session: session, oauth_state: state.csrf })
    return Response.redirect(target.href, 302)
  } catch {
    const target = new URL(state?.returnUrl || appURL(env).href)
    target.hash = new URLSearchParams({ oauth_error: 'authorization_failed' })
    return Response.redirect(target.href, 302)
  }
}

async function refresh(request, env) {
  if (!validOrigin(request, env)) return json(request, env, { error: 'origin' }, 403)
  try {
    const { session } = await readJSON(request)
    const stored = await open(session, env)
    if (!stored?.refreshToken || !['google', 'microsoft'].includes(stored.provider)) throw new Error('No refresh token')
    const google = stored.provider === 'google'
    const response = await fetch(google ? 'https://oauth2.googleapis.com/token' : 'https://login.microsoftonline.com/common/oauth2/v2.0/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: google ? env.GOOGLE_CLIENT_ID : env.MICROSOFT_CLIENT_ID,
        client_secret: google ? env.GOOGLE_CLIENT_SECRET : env.MICROSOFT_CLIENT_SECRET,
        refresh_token: stored.refreshToken,
        grant_type: 'refresh_token',
        ...(google ? {} : { scope: microsoftScopes.join(' ') })
      })
    })
    const data = await response.json()
    if (!response.ok || !data.access_token) return json(request, env, { error: 'login' }, 401)
    const rotated = data.refresh_token ? await seal({ ...stored, refreshToken: data.refresh_token, scope: data.scope || stored.scope }, env) : ''
    return json(request, env, {
      provider: stored.provider,
      access_token: data.access_token,
      expires_in: data.expires_in || 3600,
      scope: data.scope || stored.scope || '',
      session: rotated
    })
  } catch {
    return json(request, env, { error: 'login' }, 401)
  }
}

async function logout(request, env) {
  if (!validOrigin(request, env)) return json(request, env, { error: 'origin' }, 403)
  try {
    const { session } = await readJSON(request)
    const stored = await open(session, env)
    if (stored?.refreshToken && stored.provider === 'google') {
      await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(stored.refreshToken), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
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
      if (request.method === 'GET' && path === '/health') return json(request, env, { ok: true })
      if (request.method === 'POST' && path === '/auth/start') return start(request, env)
      if (request.method === 'GET' && path === '/auth/callback') return callback(request, env)
      if (request.method === 'POST' && path === '/auth/token') return refresh(request, env)
      if (request.method === 'POST' && path === '/auth/logout') return logout(request, env)
      return json(request, env, { error: 'not_found' }, 404)
    } catch {
      return json(request, env, { error: 'request_failed' }, 400)
    }
  }
}
