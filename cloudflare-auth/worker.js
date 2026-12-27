const encoder = new TextEncoder()
const decoder = new TextDecoder()
const googleScope = 'https://www.googleapis.com/auth/calendar.events'
function googleScopes(options) {
  return [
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
