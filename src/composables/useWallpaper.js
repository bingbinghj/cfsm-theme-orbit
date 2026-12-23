import { computed, ref, watch } from 'vue'
import { isDark, preferences, t } from '../utils/config'
import { pageActive } from './usePageActivity'

const bingCacheKey = 'orbit.bing.cache'

function bingDay(time) {
  const date = new Date(time + 8 * 3600000)
  return [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()].join('-')
}

function bingURL(day, variant = '4k') {
  return `https://raw.githubusercontent.com/bing-wallpapers/wallpaper-china/main/static/${day}-${variant}.jpg`
}

function customURL(value) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' || url.origin === location.origin) return url.href
  } catch { /* An incomplete address is normal while editing. */ }
  return ''
}

function readBingCache(day) {
  try {
    const cached = JSON.parse(sessionStorage.getItem(bingCacheKey) || 'null')
    if (cached?.day === day && typeof cached.url === 'string') return cached
  } catch { /* ignore */ }
  return null
}

function writeBingCache(day, url, cors, isToday) {
  try {
    sessionStorage.setItem(bingCacheKey, JSON.stringify({ day, url, cors, isToday }))
  } catch { /* ignore */ }
}

async function discoverLatestArchiveDay() {
  try {
    const res = await fetch('https://api.github.com/repos/bing-wallpapers/wallpaper-china/commits?per_page=1', {
      headers: { Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(4500)
    })
    if (!res.ok) return ''
    const list = await res.json()
    const msg = list?.[0]?.commit?.message || ''
    const match = /(\d{4})-0?(\d{1,2})-0?(\d{1,2})/.exec(msg)
    return match ? `${match[1]}-${Number(match[2])}-${Number(match[3])}` : ''
  } catch {
    return ''
  }
}

async function discoverCnBingUrl() {
  try {
    const res = await fetch('https://raw.githubusercontent.com/niumoo/bing-wallpaper/main/bing-wallpaper.md', {
      signal: AbortSignal.timeout(6000)
    })
    if (!res.ok) return ''
    const text = await res.text()
    const match = /\((https:\/\/cn\.bing\.com\/th\?[^)\s]+)\)/.exec(text)
    return match ? match[1] : ''
  } catch {
    return ''
  }
}

// Sample once per image. A few bright lights should not drive the whole exposure.
function wallpaperExposure(image) {
  const fallback = { dark: .75, light: 1 }
  try {
    const scale = Math.min(1, 64 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    const samples = []
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 128) continue
      samples.push((.2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2]) / 255)
    }
    if (!samples.length) return fallback
    samples.sort((a, b) => a - b)
    const median = samples[Math.floor(samples.length * .5)]
    const highlights = samples[Math.floor(samples.length * .9)]
    return {
      dark: Math.max(.64, Math.min(.94, .98 - .25 * median - .13 * highlights)),
      light: Math.max(.93, Math.min(1.06, 1.09 - .13 * median - .05 * highlights))
    }
  } catch {
    // A third-party host can allow display while restricting canvas reads.
    return fallback
  }
}

export function useWallpaper() {
  const siteHasImage = [getComputedStyle(document.body), getComputedStyle(document.body, '::after')]
    .some(style => style.backgroundImage.includes('url('))
  const wallpaperLayer = ref()
  const tone = ref(null)
  const exposure = computed(() => isDark.value ? tone.value?.dark : tone.value?.light)
  const error = ref('')
  const loading = ref(false)
  const processing = ref(false)
  const day = ref(bingDay(Date.now()))
  const retry = ref(0)
  const waitingForToday = ref(false)
  const file = computed(() => preferences.wallpaper === 'file')
  const hasWallpaper = computed(() => siteHasImage || Boolean(tone.value))
  const canSave = computed(() => {
    if (processing.value || loading.value || error.value) return false
    return preferences.wallpaper === 'site' || preferences.wallpaper === 'bing' || Boolean(preferences.image)
  })

  watch(hasWallpaper, active => {
    document.documentElement.toggleAttribute('data-wallpaper', active)
  }, { immediate: true })

  watch([pageActive, waitingForToday], ([visible, waiting], _, cleanup) => {
    if (!visible || !waiting) return
    const timer = setTimeout(() => { retry.value++ }, 30 * 60000)
    cleanup(() => clearTimeout(timer))
  })

  // The daily archive follows Beijing time. Resume after a hidden tab crosses midnight.
  watch([pageActive, () => preferences.wallpaper], ([visible, mode], _, cleanup) => {
    if (!visible || mode !== 'bing') return
    let timer
    function refresh() {
      const now = Date.now()
      day.value = bingDay(now)
      timer = setTimeout(refresh, 86400000 - (now + 8 * 3600000) % 86400000 + 1000)
    }
    refresh()
    cleanup(() => clearTimeout(timer))
  }, { immediate: true })

  watch([() => preferences.wallpaper, () => preferences.image, day, retry], ([mode, value, date], _, cleanup) => {
    error.value = ''
    waitingForToday.value = false
    loading.value = false
    if (mode === 'site') {
      wallpaperLayer.value?.replaceChildren()
      tone.value = null
      return
    }
    let source
    if (mode === 'bing') source = bingURL(date)
    if (mode === 'custom') source = customURL(value)
    if (mode === 'file' && value.startsWith('data:image/webp;base64,')) source = value
    if (!source) {
      if (mode === 'custom' && value) error.value = t('请输入 HTTPS 图片地址','Enter an HTTPS image URL')
      return
    }
    loading.value = true
    let pending
    let cancelled = false
    const cspBlocked = new Set()
    const onCspViolation = e => {
      if (!e.violatedDirective?.startsWith('img-src')) return
      try {
        cspBlocked.add(new URL(e.blockedURI).origin)
      } catch {
        if (e.blockedURI) cspBlocked.add(e.blockedURI)
      }
    }
    document.addEventListener('securitypolicyviolation', onCspViolation)

    async function tryImage(url, cors, timeoutMs) {
      pending = new Image()
      pending.alt = ''
      pending.className = 'wallpaper'
      pending.referrerPolicy = 'no-referrer'
      if (cors) pending.crossOrigin = 'anonymous'
      pending.src = url
      const timeout = setTimeout(() => pending?.removeAttribute('src'), timeoutMs)
      try {
        await pending.decode()
        if (cancelled) return null
        const img = pending
        pending = null
        return img
      } catch {
        return null
      } finally {
        clearTimeout(timeout)
      }
    }

    const timer = setTimeout(async () => {
      const candidates = []
      const seen = new Set()
      const pushCandidate = (url, cors, timeoutMs = 18000, isToday = true) => {
        const key = `${cors ? 1 : 0}:${url}`
        if (!url || seen.has(key)) return
        seen.add(key)
        candidates.push({ url, cors, timeoutMs, isToday })
      }

      if (mode === 'bing') {
        const cached = readBingCache(date)
        if (cached) pushCandidate(cached.url, cached.cors, 15000, cached.isToday)
        const yesterday = bingDay(Date.now() - 86400000)
        const twoDaysAgo = bingDay(Date.now() - 2 * 86400000)
        pushCandidate(bingURL(date, '4k'), true, 22000, true)
        pushCandidate(bingURL(yesterday, '4k'), true, 22000, false)
        pushCandidate(bingURL(yesterday, '4k'), false, 18000, false)
        pushCandidate(bingURL(twoDaysAgo, '4k'), true, 18000, false)
        pushCandidate(bingURL(yesterday, 'preview'), true, 12000, false)
      } else if (mode === 'custom') {
        const sameOrigin = new URL(source).origin === location.origin
        pushCandidate(source, !sameOrigin, 18000, true)
        if (!sameOrigin) pushCandidate(source, false, 18000, true)
      } else {
        pushCandidate(source, false, 15000, true)
      }

      const accept = (img, url, cors, isToday) => {
        tone.value = wallpaperExposure(img)
        wallpaperLayer.value?.replaceChildren(img)
        if (mode === 'bing') {
          writeBingCache(date, url, cors, isToday)
          waitingForToday.value = !isToday
        }
        loading.value = false
      }

      const runList = async list => {
        for (const item of list) {
          if (cancelled) return true
          if (mode === 'bing' && item.url === wallpaperLayer.value?.firstElementChild?.src) {
            waitingForToday.value = !item.isToday
            loading.value = false
            return true
          }
          const img = await tryImage(item.url, item.cors, item.timeoutMs)
          if (cancelled) return true
          if (img) {
            accept(img, item.url, item.cors, item.isToday)
            return true
          }
        }
        return false
      }

      if (await runList(candidates)) return

      // Dynamic discovery fallback for Bing (handles archive lag > 2 days or cn.bing.com direct CDN)
      if (mode === 'bing' && !cancelled) {
        const extra = []
        const latestDay = await discoverLatestArchiveDay()
        if (latestDay) {
          extra.push({ url: bingURL(latestDay, '4k'), cors: true, timeoutMs: 22000, isToday: latestDay === date })
          extra.push({ url: bingURL(latestDay, 'preview'), cors: false, timeoutMs: 12000, isToday: latestDay === date })
        }
        const cnUrl = await discoverCnBingUrl()
        if (cnUrl) {
          extra.push({ url: cnUrl, cors: false, timeoutMs: 18000, isToday: true })
        }
        if (extra.length && await runList(extra)) return
      }

      if (cancelled) return
      waitingForToday.value = mode === 'bing'
      loading.value = false
      if (cspBlocked.size) {
        const domains = [...cspBlocked].join(', ')
        error.value = t(
          `CSP 已拦截 ${domains}，请到后台「设置 → 外观 → CSP 静态域名」放行该域名，或改用本地图片。`,
          `Blocked by CSP (${domains}). Allow it in Admin → Appearance → CSP Static Domains, or use a local image.`
        )
      } else if (mode === 'bing') {
        error.value = t(
          'Bing 壁纸加载失败：请检查当前网络能否访问 raw.githubusercontent.com，或在后台「外观 → CSP 静态域名」添加 https://raw.githubusercontent.com,https://cn.bing.com（也可使用本地图片）。',
          'Bing wallpaper unavailable. Check network access to raw.githubusercontent.com or allow https://raw.githubusercontent.com,https://cn.bing.com in CSP Static Domains.'
        )
      } else {
        error.value = t(
          '图片加载失败，请检查网址是否可访问，或在后台「外观 → CSP 静态域名」放行图片域名。',
          'Image failed to load. Check the URL or allow its origin in CSP Static Domains.'
        )
      }
    }, mode === 'custom' ? 400 : 0)

    cleanup(() => {
      cancelled = true
      clearTimeout(timer)
      pending?.removeAttribute('src')
      document.removeEventListener('securitypolicyviolation', onCspViolation)
    })
  }, { immediate: true })

  function changeMode(mode) {
    preferences.image = ''
    preferences.wallpaper = mode
  }
  async function chooseFile(event) {
    const selected = event.target.files[0]
    event.target.value = ''
    if (!selected) return
    processing.value = true
    try {
      const bitmap = await createImageBitmap(selected)
      const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      if (!file.value) return
      preferences.image = canvas.toDataURL('image/webp', .84)
      error.value = ''
    } catch {
      if (file.value) error.value = t('无法读取图片，请重新选择。','Unable to read image. Choose another file.')
    } finally { processing.value = false }
  }
  return { wallpaperLayer, exposure, error, loading, processing, file, hasWallpaper, canSave, changeMode, chooseFile }
}
