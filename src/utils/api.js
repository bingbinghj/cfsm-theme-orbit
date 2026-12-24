import { request, jwt } from './http'
import { primary, preferences, config, theme } from './config'

export const ranges = [0.167, 0.5, 1, 6, 12, 24, 48, 96, 168]
export const getServers = site => request(site, '/api/servers')
export const getServer = (site, id) => request(site, '/api/server?id=' + encodeURIComponent(id))
export const getHistory = (site, id, hours) => {
  if (!ranges.includes(hours)) throw new Error('Invalid history range')
  return request(site, '/api/history/all?id=' + encodeURIComponent(id) + '&hours=' + hours)
}

export async function saveOptions() {
  const snapshot = { ...preferences, theme: theme.value }
  const theme_options = { ...config.theme_options, orbit: { ...config.theme_options?.orbit, ...snapshot } }
  const data = await request(primary, '/api/theme_options', { theme_options })
  config.theme_options = data.theme_options || theme_options
}

export function subscribe(site, ids, single, receive) {
  let socket, retryTimer, timeoutTimer, stableTimer
  let retries = 0
  let stopped = false
  const url = new URL('/api/ws', site.origin)
  if (url.origin !== location.origin && jwt()) url.searchParams.set('token', jwt())
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('subscribe', single ? ids[0] : 'all')
  function connect() {
    if (stopped || document.hidden || site.paused.value) return
    site.state.value = retries ? 'retry' : 'connecting'
    socket = new WebSocket(url)
    socket.onopen = () => {
      if (stopped) return
      if (!single) socket.send(JSON.stringify({ type: 'subscribe', scope: 'all', ids }))
      site.state.value = 'live'
      stableTimer = setTimeout(() => { retries = 0 }, 30000)
      const minutes = Number(site.config.frontend_ws_timeout_minutes)
      if (minutes > 0) {
        timeoutTimer = setTimeout(() => {
          site.paused.value = true
          site.state.value = 'paused'
          stop()
        }, minutes * 60000)
      }
    }
    socket.onmessage = event => {
      if (stopped) return
      const message = JSON.parse(event.data)
      if (message.type === 'batchUpdate') receive(message.updates || [])
      if (message.type === 'ping') socket.send(JSON.stringify({ type: 'pong', ts: message.ts }))
    }
    socket.onclose = () => {
      clearTimeout(stableTimer)
      clearTimeout(timeoutTimer)
      if (stopped) return
      if (retries >= 7) {
        site.state.value = 'failed'
        return
      }
      site.state.value = 'retry'
      retryTimer = setTimeout(connect, Math.min(30000, 1000 * 2 ** retries++))
    }
  }
  function stop() {
    stopped = true
    clearTimeout(stableTimer)
    clearTimeout(timeoutTimer)
    clearTimeout(retryTimer)
    socket?.close()
  }
  connect()
  return stop
}
