import { isProbeVisible, orderedProbes, preferences, sites, t } from './config'
import { lineName, numeric, probeValue, sampled } from './metrics'

export const carriers = ['ct', 'cu', 'cm']
export const extraProbes = ['bd', 'node_1', 'node_2', 'node_3', 'node_4']
export const defaultProbeTargets = [
  ['ct', 'gd-ct-dualstack.ip.zstaticcdn.com'],
  ['cu', 'gd-cu-dualstack.ip.zstaticcdn.com'],
  ['cm', 'gd-cm-dualstack.ip.zstaticcdn.com'],
  ['bd', 'ip.zstaticcdn.com']
]

const carrierPatterns = {
  ct: /\b(CN2\s*GIA|CN2\s*GT|CN2|CTGNet|CTG|163|AS4809|AS4134)\b/i,
  cu: /\b(AS9929|9929|CUII|AS4837|4837|AS10099|10099|CU\s*VIP)\b/i,
  cm: /\b(CMIN2|CMI|AS58807|AS58453|AS9808)\b/i
}

export function routeTag(server, carrier) {
  const sources = [server.tags, server.note].filter(Boolean).join(' ')
  if (!sources) return ''
  const explicit = new RegExp(`(?:\\[|\\b)${carrier}\\s*[:=]\\s*([^\\],;|/]+)`, 'i').exec(sources)
  if (explicit) return explicit[1].trim()
  const match = carrierPatterns[carrier]?.exec(sources)
  return match ? match[1].replace(/\s+/g, ' ').toUpperCase() : ''
}

function windowSeries(list, key) {
  if (!Array.isArray(list) || !list.length) return []
  return list.map(point => point?.[key])
}

export function probeReading(server, key) {
  const pingField = 'ping_' + key
  const lossField = 'loss_' + key
  const pingHistory = windowSeries(server.ping, key)
  const lossHistory = windowSeries(server.loss, key)
  const hasPing = sampled(server[pingField]) || pingHistory.some(sampled)
  const hasLoss = sampled(server[lossField]) || lossHistory.some(sampled)
  if (!hasPing && !hasLoss) return null

  const latestPing = sampled(server[pingField]) ? server[pingField] : pingHistory.at(-1)
  const latestLoss = sampled(server[lossField]) ? server[lossField] : lossHistory.at(-1)
  const series = pingHistory.some(sampled) ? pingHistory : lossHistory
  const validPings = [...pingHistory, latestPing].filter(numeric).map(Number)
  const jitter = validPings.length >= 2 ? Math.max(...validPings) - Math.min(...validPings) : 0

  return {
    key,
    label: lineName(sites[server.siteIndex].config, key),
    ping: latestPing,
    loss: latestLoss,
    series,
    jitter,
    tag: carriers.includes(key) ? routeTag(server, key) : ''
  }
}

export function latencyTone(ping, loss) {
  if (ping === null) return 'bad'
  const lossNum = numeric(loss) ? Number(loss) : 0
  if (lossNum >= 5) return 'bad'
  if (!numeric(ping)) return 'muted'
  const value = Number(ping)
  if (value < 60 && lossNum < 1) return 'great'
  if (value < 150 && lossNum < 2) return 'good'
  if (value < 250) return 'warn'
  return 'bad'
}

export function backhaulRating(server, readings) {
  if (!server.online) return { id: 'offline', label: t('离线', 'Offline'), tone: 'bad' }
  const active = readings.filter(Boolean)
  if (!active.length) return { id: 'none', label: '—', tone: 'muted' }
  const available = active.filter(item => numeric(item.ping)).map(item => Number(item.ping))
  const losses = active.filter(item => numeric(item.loss)).map(item => Number(item.loss))
  const maxLoss = losses.length ? Math.max(...losses) : 0
  const maxJitter = Math.max(0, ...active.map(item => item.jitter || 0))
  if (!available.length || maxLoss >= 5 || maxJitter >= 40) {
    return { id: 'volatile', label: t('波动', 'Volatile'), tone: 'bad' }
  }
  const avg = available.reduce((sum, value) => sum + value, 0) / available.length
  if (avg < 60 && maxLoss === 0) return { id: 'excellent', label: t('极佳', 'Excellent'), tone: 'great' }
  if (avg < 170 && maxLoss < 2) return { id: 'good', label: t('优良', 'Good'), tone: 'good' }
  return { id: 'fair', label: t('一般', 'Fair'), tone: 'warn' }
}

export function backhaulRow(server) {
  const ordered = orderedProbes()
  const visibleCarriers = ordered.filter(key => carriers.includes(key))
  const visibleExtras = ordered.filter(key => extraProbes.includes(key))
  const domestic = visibleCarriers.map(key => probeReading(server, key))
  const extras = visibleExtras.map(key => probeReading(server, key)).filter(Boolean)
  const all = ordered.map(key => probeReading(server, key)).filter(Boolean)
  const primary = domestic.some(Boolean) ? domestic : extras
  return {
    server,
    visibleCarriers,
    domestic,
    extras,
    all,
    hasData: all.length > 0,
    rating: backhaulRating(server, primary)
  }
}

export function formatPing(value) {
  return probeValue(value, ' ms')
}

export function formatLoss(value) {
  return probeValue(value, '%')
}
