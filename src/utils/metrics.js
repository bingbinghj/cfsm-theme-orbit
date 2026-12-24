import { t } from './config'

export const probes = ['ct', 'cu', 'cm', 'bd', 'node_1', 'node_2', 'node_3', 'node_4']
export function lineName(config, key) {
  if (key.startsWith('node_')) return config[key + '_name'] || 'Node ' + key.slice(-1)
  return config['custom_' + key + '_name'] || { ct: t('电信','CT'), cu: t('联通','CU'), cm: t('移动','CM'), bd: 'BGP' }[key]
}
export const sampled = value => value !== undefined && value !== false && value !== ''
export const numeric = value => sampled(value) && value !== null && Number.isFinite(Number(value))
export const ratio = (used, total) => numeric(used) && total > 0 ? 100 * used / total : undefined
export const percent = value => numeric(value) ? Number(value).toFixed(1) + '%' : '–'
export function probeValue(value, unit) {
  if (value === null) return t('超时', 'Timeout')
  return numeric(value) ? Number(Number(value).toFixed(2)) + unit : '–'
}
export function bytes(value, rate = false) {
  if (!numeric(value)) return '–'
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  let n = Number(value)
  let index = 0
  while (n >= 1024 && index < units.length - 1) {
    n /= 1024
    index++
  }
  return Number(n.toFixed(n >= 100 ? 1 : 2)) + ' ' + units[index] + (rate ? '/s' : '')
}
export const capacity = value => numeric(value) ? bytes(Number(value) * 1048576) : '–'
export function uptime(boot, last) {
  if (!Number(boot)) return '–'
  const seconds = Math.max(0, (Number(last || Date.now()) - Number(boot)) / 1000)
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor(seconds / 3600) % 24
  if (days) return days + t(' 天 ', 'd ') + hours + t(' 时', 'h')
  return hours + t(' 时 ', 'h ') + Math.floor(seconds / 60) % 60 + t(' 分', 'm')
}
export function parseLoad(value) {
  const parts = String(value ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number)
  return parts.length ? parts.map(v => Number.isFinite(v) ? v : null) : []
}
export function remainingInfo(expireDate) {
  const raw = String(expireDate ?? '').trim()
  if (!raw) return null
  const target = new Date(raw.includes('T') ? raw : raw + 'T23:59:59').getTime()
  if (!Number.isFinite(target)) return { text: raw, tone: 'normal' }
  const days = Math.ceil((target - Date.now()) / 86400000)
  if (days < 0) return { text: t(`已过期 ${Math.abs(days)} 天`, `Expired ${Math.abs(days)}d`) + ` (${raw})`, tone: 'bad' }
  if (days === 0) return { text: t('今日到期', 'Due today') + ` (${raw})`, tone: 'warn' }
  return {
    text: t(`剩余 ${days} 天`, `${days}d left`) + ` (${raw})`,
    tone: days <= 14 ? 'warn' : 'good'
  }
}
export function remainingTime(expireDate) {
  return remainingInfo(expireDate)?.text || ''
}
export function formatDateTime(value) {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? new Date(n).toLocaleString() : ''
}
export function monthlyUsedBytes(server) {
  const rx = Number(server.net_rx_monthly) || 0
  const tx = Number(server.net_tx_monthly) || 0
  return { ul: tx, dl: rx, max: Math.max(rx, tx) }[server.traffic_calc_type] ?? rx + tx
}
export function monthlyLimitBytes(server) {
  const raw = String(server.traffic_limit ?? '').trim()
  if (!raw || raw === '0') return 0
  const num = Number(raw)
  if (Number.isFinite(num) && num > 0) return num * 1073741824
  const match = /^([\d.]+)\s*(B|KB|MB|GB|TB|PB)$/i.exec(raw)
  if (!match) return 0
  const power = ['B','KB','MB','GB','TB','PB'].indexOf(match[2].toUpperCase())
  return Number(match[1]) * (1024 ** power)
}
export function trafficLimitInfo(server) {
  const used = monthlyUsedBytes(server)
  const limitBytes = monthlyLimitBytes(server)
  const raw = String(server.traffic_limit ?? '').trim()
  const reset = Number(server.reset_day)
  const resetNote = Number.isFinite(reset) && reset > 0 ? t(`每月 ${reset} 日重置`, `Resets day ${reset}`) : ''
  if (!raw || raw === '0') {
    return { text: bytes(used) + ' / ' + t('不限', 'Unlimited'), note: resetNote, percent: null }
  }
  const limitLabel = limitBytes ? bytes(limitBytes) : raw
  const pct = limitBytes ? Math.min(100, +(used / limitBytes * 100).toFixed(1)) : null
  return { text: bytes(used) + ' / ' + limitLabel, note: resetNote, percent: pct }
}
export function trafficLimitText(server) {
  const info = trafficLimitInfo(server)
  return info.note ? `${info.text} · ${info.note}` : info.text
}
export function gpuMetric(gpu, field) {
  if (!gpu) return null
  const value = Number.parseFloat(gpu[field])
  return Number.isFinite(value) ? value : null
}
const names = new Map()
const shortZhRegions = {
  HK: '香港', MO: '澳门', TW: '台湾', CN: '中国',
  AE: '阿联酋', BA: '波黑', CF: '中非', CD: '刚果(金)', CG: '刚果(布)',
  DO: '多米尼加', GQ: '赤道几内亚', MK: '北马其顿', PG: '巴新',
  TT: '特多', VC: '圣文森特', KN: '圣基茨', AG: '安提瓜', ST: '圣普',
  FM: '密克罗尼西亚', MH: '马绍尔', SB: '所罗门', PS: '巴勒斯坦', VA: '梵蒂冈',
  GB: '英国', US: '美国', KR: '韩国', KP: '朝鲜', JP: '日本', SG: '新加坡'
}
export function regionName(code) {
  if (!/^[a-z]{2}$/i.test(code)) return code || t('未知', 'Unknown')
  const upper = code.toUpperCase()
  const locale = t('zh-CN', 'en')
  if (locale === 'zh-CN' && shortZhRegions[upper]) return shortZhRegions[upper]
  if (!names.has(locale)) names.set(locale, new Intl.DisplayNames([locale], { type: 'region' }))
  const resolved = names.get(locale).of(upper) || upper
  if (locale === 'zh-CN') return resolved.replace(/^中国(.+?)(?:特别行政区|省)$/, '$1')
  return resolved
}
export function expireBadge(expireDate) {
  const raw = String(expireDate ?? '').trim()
  if (!raw) return null
  const dateOnly = raw.match(/^(\d{4}-\d{2}-\d{2})/)?.[1] || raw
  const target = new Date(raw.includes('T') ? raw : raw + 'T23:59:59').getTime()
  if (!Number.isFinite(target)) return { short: dateOnly, date: dateOnly, tooltip: t('到期时间：','Expires: ') + dateOnly, tone: 'normal' }
  const days = Math.ceil((target - Date.now()) / 86400000)
  const tooltip = t('到期时间：','Expires: ') + dateOnly
  if (days < 0) return { short: t('已过期','Expired'), date: dateOnly, tooltip: `${tooltip} (${t(`已过期 ${Math.abs(days)} 天`, `expired ${Math.abs(days)}d ago`)})`, tone: 'bad' }
  if (days === 0) return { short: t('今日到期','Due today'), date: dateOnly, tooltip, tone: 'warn' }
  return {
    short: t(`剩余 ${days} 天`, `${days}d left`),
    date: dateOnly,
    tooltip,
    tone: days <= 14 ? 'warn' : 'good'
  }
}
export function ipStackInfo(server) {
  const v4 = String(server.ip_v4 ?? '').trim() === '1'
  const v6 = String(server.ip_v6 ?? '').trim() === '1'
  if (v4 && v6) return { kind: 'dual', label: 'IPv4/6' }
  if (v4) return { kind: 'v4', label: 'IPv4' }
  if (v6) return { kind: 'v6', label: 'IPv6' }
  return null
}
export function serverTags(server) {
  return String(server.tags || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean)
}
export function trafficCalcLabel(server) {
  return {
    ul: t('仅上行', 'Upload only'),
    dl: t('仅下行', 'Download only'),
    max: t('单向最大', 'Max direction')
  }[server.traffic_calc_type] || t('双向计费', 'Bidirectional')
}
export function price(server) {
  const raw = String(server.price ?? '').trim()
  if (!raw) return ''
  const num = Number.parseFloat(raw.replace(/,/g, ''))
  if (raw === '-1' || raw === '0' || (Number.isFinite(num) && num <= 0)) return t('免费', 'Free')
  const display = Number.isFinite(num) ? (Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/0$/, '')) : raw
  const cycleKey = String(server.billing_cycle || '').trim().toLowerCase()
  const cycles = {
    month: t('月','mo'), mo: t('月','mo'), monthly: t('月','mo'), 月: t('月','mo'),
    quarter: t('季','qtr'), quarterly: t('季','qtr'), 季: t('季','qtr'), 季度: t('季','qtr'),
    half_year: t('半年','6mo'), halfyear: t('半年','6mo'), 半年: t('半年','6mo'),
    year: t('年','yr'), yearly: t('年','yr'), annual: t('年','yr'), 年: t('年','yr'),
    two_years: t('2年','2yr'), 两年: t('2年','2yr'),
    three_years: t('3年','3yr'), 三年: t('3年','3yr'),
    four_years: t('4年','4yr'), 四年: t('4年','4yr'),
    five_years: t('5年','5yr'), 五年: t('5年','5yr'),
    day: t('天','d')
  }
  const currency = server.currency === '￥' ? '¥' : (server.currency || '')
  const cycleText = cycleKey ? (cycles[cycleKey] || server.billing_cycle) : ''
  return currency + display + (cycleText ? '/' + cycleText : '')
}
export function monthly(server) {
  const rx = Number(server.net_rx_monthly) || 0
  const tx = Number(server.net_tx_monthly) || 0
  const limit = server.traffic_limit
  const used = { ul: tx, dl: rx, max: Math.max(rx,tx) }[server.traffic_calc_type] ?? rx + tx
  return bytes(used) + (limit && limit !== '0' ? ' / ' + (Number(limit) ? limit + ' GB' : limit) : '')
}
export function gpuList(value) {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value
    return Array.isArray(parsed) ? parsed.filter(gpu => gpu && gpu.id != null) : []
  } catch { return [] }
}

export const isOnline = server => Date.now() - Number(server.last_updated) < 300000
const fields = new Set([
  'cpu', 'load_avg', 'ram_used', 'ram_total', 'swap_used', 'swap_total', 'disk_used', 'disk_total',
  'disk_read_bps', 'disk_write_bps', 'disk_read_iops', 'disk_write_iops', 'disk_await_ms', 'disk_util',
  'net_in_speed', 'net_out_speed', 'net_rx', 'net_tx', 'net_rx_monthly', 'net_tx_monthly',
  'processes', 'tcp_conn', 'udp_conn', 'disk', 'gpu_info', 'boot_time', 'last_updated',
  'cpu_info', 'cpu_cores', 'os', 'arch', 'kernel_version', 'ip_v4', 'ip_v6',
  ...probes.flatMap(key => ['ping_' + key, 'loss_' + key])
])
export function samples(updates, accept) {
  for (const update of updates) {
    for (const sample of update.samples || []) {
      const data = sample.data || sample.payload || sample.metrics
      if (!data) continue
      const ts = Number(sample.ts || data.timestamp || update.reportTs) || Date.now()
      const patch = { timestamp: ts, last_updated: ts }
      for (const [key, value] of Object.entries(data)) {
        if (fields.has(key) && value !== undefined) patch[key] = value
      }
      accept(update.serverId, patch)
    }
  }
}
export function merge(current, patch) {
  if (Number(current.timestamp) > patch.timestamp) return
  if (patch.disk && current.disk) patch.disk = { ...current.disk, ...patch.disk }
  Object.assign(current, patch)
}
