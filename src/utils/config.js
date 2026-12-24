import { computed, reactive, ref, watchEffect } from 'vue'

const meta = document.querySelector('meta[name="apiBase"]')?.content || location.origin
const origins = meta.split(',').map(value => value.trim()).filter(Boolean).map(value => new URL(value).origin)
export const sites = [...new Set(origins)].map((origin, index) => ({
  origin, index, config: reactive({}), state: ref('waiting'), paused: ref(false), busy: ref(false)
}))
export const primary = sites[0]
export const config = primary.config
export const adminURL = (site = primary) => site.origin + '/admin#/admin'
export const mapModes = [
  ['globe', '夜光', 'Night'],
  ['raster', '光栅', 'Raster'],
  ['liquid', '液体', 'Liquid'],
  ['atmosphere', '大气', 'Atmosphere'],
  ['flat', '2D', '2D']
]
export const allProbeKeys = ['ct', 'cu', 'cm', 'bd', 'node_1', 'node_2', 'node_3', 'node_4']
export const homeSectionKeys = [
  ['overview', '概览与地球', 'Overview & Globe'],
  ['toolbar', '地区与搜索栏', 'Region & Search'],
  ['servers', '节点列表', 'Server Cards']
]
export const overviewBlockKeys = [
  ['stats', '节点统计卡片', 'Status cards'],
  ['flows', '实时网速卡片', 'Live speed cards']
]
export const homeWidgetKeys = [
  ['overviewStats', '节点统计卡片', 'Status cards'],
  ['overviewFlows', '实时网速卡片', 'Live speed cards'],
  ['toolbar', '地区与搜索栏', 'Region & search'],
  ['cardMeta', '卡片付费/到期/IP 栈', 'Card price / expiry / IP'],
  ['cardTraffic', '卡片月流量进度条', 'Card monthly traffic bar'],
  ['cardProbes', '卡片延迟曲线', 'Card probe lines']
]
export const detailInfoKeys = [
  ['uptime', '运行时间', 'Uptime'],
  ['expire', '剩余时间', 'Remaining'],
  ['os', '操作系统/架构', 'OS / Arch'],
  ['kernel', '内核版本', 'Kernel'],
  ['cpu', 'CPU 信息', 'CPU info'],
  ['gpu', 'GPU 信息', 'GPU info'],
  ['memory_disk', '总磁盘/内存', 'Disk & RAM'],
  ['load', '负载均值', 'Load avg'],
  ['total_traffic', '总流量', 'Total traffic'],
  ['live_speed', '实时速度', 'Live speed'],
  ['monthly_traffic', '月流量', 'Monthly traffic'],
  ['traffic_limit', '月流量限制', 'Traffic limit'],
  ['boot_time', '启动时间', 'Boot time'],
  ['last_updated', '最后更新', 'Last report'],
  ['region_net', '地区与网络', 'Region & Net'],
  ['group_tags', '分组与标签', 'Group & Tags']
]
export const detailChartKeys = [
  ['cpu', 'CPU 使用率', 'CPU usage'],
  ['memory', '内存使用率', 'Memory usage'],
  ['network', '网络', 'Network'],
  ['load', '负载监控', 'Load monitor'],
  ['disk', '磁盘使用率', 'Disk usage'],
  ['disk_io', '磁盘 IO', 'Disk I/O'],
  ['gpu', 'GPU 使用率', 'GPU usage'],
  ['gpu_mem', 'GPU 显存', 'GPU memory'],
  ['gpu_clock', 'GPU 频率', 'GPU clock'],
  ['gpu_power', 'GPU 功耗', 'GPU power'],
  ['processes', '进程', 'Processes'],
  ['connections', '连接数', 'Connections'],
  ['ping', '延迟', 'Latency'],
  ['loss', '丢包率', 'Packet loss']
]
const defaultMap = keys => Object.fromEntries(keys.map(([key]) => [key, true]))
const keyList = keys => keys.map(([key]) => key)
function normalizeOrder(incoming, allowed) {
  if (!Array.isArray(incoming)) return [...allowed]
  const out = []
  for (const key of incoming) {
    if (allowed.includes(key) && !out.includes(key)) out.push(key)
  }
  for (const key of allowed) {
    if (!out.includes(key)) out.push(key)
  }
  return out
}
function createDefaults() {
  return {
    theme: '',
    title: '',
    favicon: '',
    layout: 'grid', map: 'globe', mapSide: 'right', accent: 'mint', opacity: 60,
    wallpaper: 'site', image: '', shade: 70, blur: 22,
    visibleProbes: [],
    probeOrder: [...allProbeKeys],
    homeOrder: keyList(homeSectionKeys),
    homeWidgetOrder: keyList(homeWidgetKeys),
    overviewOrder: keyList(overviewBlockKeys),
    serverOrder: [],
    detailInfoOrder: keyList(detailInfoKeys),
    detailChartOrder: keyList(detailChartKeys),
    expandedCharts: [],
    widgets: defaultMap(homeWidgetKeys),
    detailInfo: defaultMap(detailInfoKeys),
    detailCharts: defaultMap(detailChartKeys)
  }
}
const storageKey = 'orbit.appearance:' + primary.origin
export const preferences = reactive(createDefaults())
export const layoutEditing = ref(false)
export function orderedProbes() {
  return preferences.probeOrder.filter(isProbeVisible)
}
export function isProbeVisible(key) {
  return !preferences.visibleProbes.length || preferences.visibleProbes.includes(key)
}
export function toggleProbe(key) {
  const current = preferences.visibleProbes.length ? [...preferences.visibleProbes] : [...allProbeKeys]
  const index = current.indexOf(key)
  if (index >= 0) {
    if (current.length <= 1) return
    current.splice(index, 1)
  } else {
    current.push(key)
  }
  const ordered = preferences.probeOrder.filter(id => current.includes(id))
  preferences.visibleProbes = ordered.length === allProbeKeys.length ? [] : ordered
}
export function setAllProbes() {
  preferences.visibleProbes = []
}
export function toggleChartExpanded(key) {
  const idx = preferences.expandedCharts.indexOf(key)
  if (idx >= 0) preferences.expandedCharts.splice(idx, 1)
  else preferences.expandedCharts.push(key)
}
export function syncOverviewFromWidgetOrder() {
  const sIdx = preferences.homeWidgetOrder.indexOf('overviewStats')
  const fIdx = preferences.homeWidgetOrder.indexOf('overviewFlows')
  if (sIdx >= 0 && fIdx >= 0) {
    preferences.overviewOrder = sIdx < fIdx ? ['stats', 'flows'] : ['flows', 'stats']
  }
}
export function resetLayoutOrder() {
  preferences.homeOrder = keyList(homeSectionKeys)
  preferences.homeWidgetOrder = keyList(homeWidgetKeys)
  preferences.overviewOrder = keyList(overviewBlockKeys)
  preferences.serverOrder = []
  preferences.mapSide = 'right'
  preferences.probeOrder = [...allProbeKeys]
  preferences.detailInfoOrder = keyList(detailInfoKeys)
  preferences.detailChartOrder = keyList(detailChartKeys)
  preferences.expandedCharts = []
}
const language = ref('auto')
export const theme = computed({
  get: () => preferences.theme || config.preferred_theme || 'auto',
  set: value => {
    if (['auto', 'dark', 'light'].includes(value)) preferences.theme = value
  }
})
const systemDark = matchMedia('(prefers-color-scheme: dark)')
const dark = ref(systemDark.matches)
systemDark.addEventListener('change', e => dark.value = e.matches)
export const isDark = computed(() => theme.value === 'auto' ? dark.value : theme.value === 'dark')
export const chinese = computed(() => language.value === 'auto' ? navigator.language.startsWith('zh') : language.value === 'zh')
export const t = (zh, en) => chinese.value ? zh : en
function applyFlags(target, incoming) {
  if (!incoming || typeof incoming !== 'object') return
  for (const key of Object.keys(target)) {
    if (typeof incoming[key] === 'boolean') target[key] = incoming[key]
  }
}
function applyOptions(options, local = false) {
  if (!options) return
  if (['auto', 'dark', 'light'].includes(options.theme)) preferences.theme = options.theme
  if (typeof options.title === 'string') preferences.title = options.title.trim()
  if (typeof options.favicon === 'string') preferences.favicon = options.favicon.trim()
  if (['grid', 'list'].includes(options.layout)) preferences.layout = options.layout
  if (options.map === 'hidden' || mapModes.some(([id]) => id === options.map)) preferences.map = options.map
  if (['left', 'right'].includes(options.mapSide)) preferences.mapSide = options.mapSide
  if (['mint', 'sky', 'amber', 'rose'].includes(options.accent)) preferences.accent = options.accent
  if (options.opacity >= 30 && options.opacity <= 90) preferences.opacity = Number(options.opacity)
  if (Number.isFinite(options.shade)) preferences.shade = Math.min(90, Math.max(68, options.shade))
  if (Number.isFinite(options.blur) && options.blur >= 0 && options.blur <= 40) preferences.blur = options.blur
  if (['site','bing','custom'].includes(options.wallpaper) || (local && options.wallpaper === 'file')) {
    preferences.wallpaper = options.wallpaper
    preferences.image = typeof options.image === 'string' ? options.image : ''
  }
  applyFlags(preferences.widgets, options.widgets)
  applyFlags(preferences.detailInfo, options.detailInfo)
  applyFlags(preferences.detailCharts, options.detailCharts)
  preferences.probeOrder = normalizeOrder(options.probeOrder, allProbeKeys)
  preferences.homeOrder = normalizeOrder(options.homeOrder, keyList(homeSectionKeys))
  preferences.homeWidgetOrder = normalizeOrder(options.homeWidgetOrder, keyList(homeWidgetKeys))
  preferences.overviewOrder = normalizeOrder(options.overviewOrder, keyList(overviewBlockKeys))
  preferences.serverOrder = Array.isArray(options.serverOrder)
    ? [...new Set(options.serverOrder.filter(v => typeof v === 'string' && v))]
    : []
  preferences.detailInfoOrder = normalizeOrder(options.detailInfoOrder, keyList(detailInfoKeys))
  preferences.detailChartOrder = normalizeOrder(options.detailChartOrder, keyList(detailChartKeys))
  if (Array.isArray(options.expandedCharts)) {
    const validCharts = keyList(detailChartKeys)
    preferences.expandedCharts = [...new Set(options.expandedCharts.filter(k => validCharts.includes(k)))]
  }
  if (Array.isArray(options.visibleProbes)) {
    const valid = preferences.probeOrder.filter(id => options.visibleProbes.includes(id))
    preferences.visibleProbes = valid.length === allProbeKeys.length ? [] : valid
  }
}
function applySiteOptions() {
  const fresh = createDefaults()
  Object.assign(preferences, fresh)
  applyOptions(config.theme_options?.orbit || config.theme_options)
}
export function saveLocalAppearance(reset = false) {
  if (reset) {
    localStorage.removeItem(storageKey)
    applySiteOptions()
  } else {
    localStorage.setItem(storageKey, JSON.stringify({ ...preferences, theme: theme.value }))
  }
}
export function loadAppearance() {
  language.value = config.default_language || 'auto'
  applySiteOptions()
  try {
    applyOptions(JSON.parse(localStorage.getItem(storageKey)), true)
  } catch { /* Browser storage may be blocked or contain outdated data. */ }
}
const defaultFavicon = document.querySelector('link[rel="icon"]')?.getAttribute('href') || ''
function safeFaviconUrl(value) {
  const raw = String(value || '').trim()
  if (!raw) return defaultFavicon
  if (raw.startsWith('data:image/')) return raw
  try {
    const url = new URL(raw, location.origin)
    if (url.protocol === 'https:' || url.origin === location.origin) return url.href
  } catch { /* ignore invalid while typing */ }
  return defaultFavicon
}
watchEffect(() => {
  const root = document.documentElement
  root.lang = t('zh-CN', 'en')
  root.dataset.mode = isDark.value ? 'dark' : 'light'
  root.dataset.accent = preferences.accent
  root.style.setProperty('--opacity', preferences.opacity / 100)
  root.style.setProperty('--shade', preferences.shade / 100)
  root.style.setProperty('--blur', preferences.blur + 'px')
  const nextTitle = preferences.title || '\u200b'
  if (document.title !== nextTitle) document.title = nextTitle
  const icon = document.querySelector('link[rel="icon"]')
  if (icon) {
    const nextHref = safeFaviconUrl(preferences.favicon)
    if (nextHref && icon.getAttribute('href') !== nextHref) icon.setAttribute('href', nextHref)
  }
})
