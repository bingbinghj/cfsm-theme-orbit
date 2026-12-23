import { adminURL, primary, t } from './config'

export const jwt = () => localStorage.getItem('jwt_token')
const cacheKey = site => site === primary ? 'turnstile_verified' : 'turnstile_verified:' + site.origin
const challengeReloadKey = 'orbit.cf.challenge.reload'
let widgetScript
let queue = Promise.resolve()

function loadWidget() {
  if (window.turnstile) return Promise.resolve()
  if (!widgetScript) {
    widgetScript = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.onload = resolve
      script.onerror = () => {
        widgetScript = null
        reject(new Error(t('人机验证加载失败', 'Failed to load Turnstile')))
      }
      document.head.append(script)
    })
  }
  return widgetScript
}

async function challenge(site) {
  await loadWidget()
  const host = document.getElementById('challenge')
  host.hidden = false
  let id
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new Error(t('人机验证未通过', 'Verification failed')))
      id = window.turnstile.render(host, {
        sitekey: site.config.turnstile_site_key,
        callback: resolve, 'error-callback': fail, 'expired-callback': fail, 'timeout-callback': fail
      })
    })
  } finally {
    if (id != null) window.turnstile.remove(id)
    host.hidden = true
  }
}

function isCloudflareChallenge(response) {
  if (response.headers.get('cf-mitigated') === 'challenge') return true
  const type = response.headers.get('content-type') || ''
  return response.status === 403 && type.includes('text/html')
}

function tryChallengeReload(site) {
  if (site.origin !== location.origin) return false
  try {
    const last = Number(sessionStorage.getItem(challengeReloadKey) || 0)
    if (Date.now() - last < 15000) return false
    sessionStorage.setItem(challengeReloadKey, String(Date.now()))
    location.reload()
    return true
  } catch {
    return false
  }
}

async function send(site, path, headers, body) {
  const token = jwt()
  if (token) headers.Authorization = 'Bearer ' + token
  if (body) headers['Content-Type'] = 'application/json'
  const response = await fetch(site.origin + path, {
    headers,
    method: body ? 'POST' : 'GET',
    body: body && JSON.stringify(body),
    credentials: site.origin === location.origin ? 'same-origin' : 'omit',
    signal: AbortSignal.timeout(20000)
  })
  if (response.status === 401) {
    localStorage.removeItem('jwt_token')
    location.assign(adminURL(site))
  }
  if (isCloudflareChallenge(response)) {
    tryChallengeReload(site)
    throw Object.assign(new Error(t('触发 Cloudflare 安全质询，正在刷新验证…', 'Cloudflare security challenge detected, refreshing…')), { status: 403, challenge: true })
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    const reason = data?.error || data?.message || response.statusText || 'Invalid response'
    throw Object.assign(new Error(path + ' · ' + response.status + ' ' + reason), { status: response.status })
  }
  if (data.turnstile_verified) localStorage.setItem(cacheKey(site), data.turnstile_verified)
  return data
}

// The Worker issues a reusable proof only on the token exchange at /api/config.
function verify(site) {
  if (!site.verification) {
    const pending = queue.then(async () => {
      const token = await challenge(site)
      const data = await send(site, '/api/config', { 'X-Turnstile-Token': token })
      if (!data.turnstile_verified) throw new Error(t('未获得验证凭证', 'Missing verification proof'))
    })
    queue = pending.catch(() => {})
    site.verification = pending.finally(() => { site.verification = null })
  }
  return site.verification
}

export function configure(site) {
  site.ready ??= send(site, '/api/config', {}).then(data => {
    Object.assign(site.config, data)
    if (data.is_public !== true && !jwt()) {
      location.assign(adminURL(site))
      throw new Error(t('请先登录', 'Sign in required'))
    }
  })
  return site.ready
}

export async function request(site, path, body) {
  await configure(site)
  if (site.config.turnstile_enabled !== true) return send(site, path, {}, body)
  const key = cacheKey(site)
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!localStorage.getItem(key)) await verify(site)
    const proof = localStorage.getItem(key)
    try {
      return await send(site, path, { 'X-Turnstile-Verified': proof }, body)
    } catch (error) {
      if (error.status !== 403 || error.challenge) throw error
      if (localStorage.getItem(key) === proof) localStorage.removeItem(key)
      if (attempt) throw error
    }
  }
}
