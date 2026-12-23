import { computed, ref, watch } from 'vue'
import { isDark, preferences, t } from '../utils/config'
import { pageActive } from './usePageActivity'

function bingDay(time) {
  const date = new Date(time + 8 * 3600000)
  return [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()].join('-')
}

function bingURL(day) {
  return 'https://raw.githubusercontent.com/bing-wallpapers/wallpaper-china/main/static/' + day + '-4k.jpg'
}

function customURL(value) {
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' || url.origin === location.origin) return url.href
  } catch { /* An incomplete address is normal while editing. */ }
  return ''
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
    const timer = setTimeout(async () => {
      const sources = [{ url: source, cors: mode === 'bing' || mode === 'custom' }]
      if (mode === 'bing') sources.push({ url: bingURL(bingDay(Date.now() - 86400000)), cors: true })
      if (mode === 'custom' && new URL(source).origin !== location.origin) sources.push({ url: source, cors: false })
      for (const { url, cors } of sources) {
        if (cancelled) return
        if (mode === 'bing' && url === wallpaperLayer.value.firstElementChild?.src) {
          waitingForToday.value = url !== source
          loading.value = false
          return
        }
        pending = new Image()
        pending.alt = ''
        pending.className = 'wallpaper'
        pending.referrerPolicy = 'no-referrer'
        if (cors) pending.crossOrigin = 'anonymous'
        pending.src = url
        const timeout = setTimeout(() => pending.removeAttribute('src'), 15000)
        try {
          await pending.decode()
          if (cancelled) return
          tone.value = wallpaperExposure(pending)
          wallpaperLayer.value.replaceChildren(pending)
          pending = null
          waitingForToday.value = mode === 'bing' && url !== source
          loading.value = false
          return
        } catch { /* Try the next compatible source. */ }
        finally { clearTimeout(timeout) }
      }
      if (cancelled) return
      waitingForToday.value = mode === 'bing'
      loading.value = false
      error.value = t('图片加载失败，请检查地址或后台 CSP 静态域名。','Check the image URL or the site’s allowed static domains.')
    }, mode === 'custom' ? 400 : 0)
    cleanup(() => {
      cancelled = true
      clearTimeout(timer)
      pending?.removeAttribute('src')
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
