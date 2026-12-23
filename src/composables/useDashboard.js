import { reactive, shallowRef, computed, onUnmounted } from 'vue'
import { sites } from '../utils/config'
import { getServers } from '../utils/api'
import { isOnline, merge } from '../utils/metrics'
import { useFeed } from './useFeed'

const counters = ['total', 'online', 'offline', 'globalSpeedIn', 'globalSpeedOut', 'globalNetRx', 'globalNetTx']
function traffic(server) {
  return {
    globalSpeedIn: server.online ? Number(server.net_in_speed) || 0 : 0,
    globalSpeedOut: server.online ? Number(server.net_out_speed) || 0 : 0,
    globalNetRx: Number(server.net_rx) || 0,
    globalNetTx: Number(server.net_tx) || 0
  }
}
function update(site, server, patch) {
  const before = traffic(server)
  if (patch) merge(server, patch)
  const online = isOnline(server)
  const stats = site.snapshot.stats
  if (server.online !== online) {
    stats.online += online ? 1 : -1
    stats.offline += online ? -1 : 1
    server.online = online
  }
  for (const [key, value] of Object.entries(traffic(server))) {
    stats[key] += value - before[key]
  }
}
export function updateCached(site, server) {
  const cached = site.snapshot?.byId.get(server.id)
  if (cached) update(site, cached, server)
}

function useSite(site) {
  const snapshot = shallowRef(site.snapshot)
  let expiry, disposed = false
  function scheduleExpiry() {
    clearTimeout(expiry)
    let next = Infinity
    for (const server of snapshot.value.servers) {
      if (!server.online) continue
      if (!isOnline(server)) update(site, server)
      else next = Math.min(next, Number(server.last_updated) + 300000)
    }
    if (Number.isFinite(next)) expiry = setTimeout(scheduleExpiry, Math.max(10, next - Date.now()))
  }
  onUnmounted(() => {
    disposed = true
    clearTimeout(expiry)
  })
  const feed = useFeed(site, {
    async load(refresh) {
      if (refresh || !site.list) {
        const pending = getServers(site).then(data => {
          const servers = data.servers.map(server => reactive({
            ...server, siteIndex: site.index, region: server.region?.toUpperCase(),
            online: isOnline(server), sys: data.sysConfig || {}
          }))
          const stats = reactive(Object.fromEntries(counters.map(key => [key, Number(data.stats?.[key]) || 0])))
          return { servers, stats, byId: new Map(servers.map(server => [server.id, server])) }
        })
        site.list = pending
        pending.catch(() => { if (site.list === pending) site.list = null })
      }
      const list = site.list
      const result = await list
      if (!disposed && list === site.list) {
        snapshot.value = site.snapshot = result
        scheduleExpiry()
      }
      return [...result.byId.keys()]
    },
    apply(batch) {
      const latest = new Map()
      for (const { id, patch } of batch) {
        if (!latest.has(id)) latest.set(id, {})
        merge(latest.get(id), patch)
      }
      for (const [id, patch] of latest) {
        const server = snapshot.value.byId.get(id)
        if (server) update(site, server, patch)
      }
      scheduleExpiry()
    }
  })
  return { ...feed, snapshot, site }
}

export function useDashboard() {
  const sources = sites.map(useSite)
  const servers = computed(() => sources.flatMap(source => source.snapshot.value?.servers || []))
  const stats = computed(() => Object.fromEntries(counters.map(key => [
    key, sources.reduce((sum, source) => sum + (source.snapshot.value?.stats[key] || 0), 0)
  ])))
  return { sources, servers, stats }
}
