<script setup>
import { computed, toRef } from 'vue'
import { ArrowUp, ArrowDown, Clock3 } from 'lucide-vue-next'
import { sites, isDark, orderedProbes, preferences, t } from '../utils/config'
import { percent, ratio, bytes, capacity, uptime, lineName, probes, sampled, probeValue, monthly, price } from '../utils/metrics'
import Spark from './Spark.vue'
import Identity from './Identity.vue'

const props = defineProps({ server: Object })
const s = toRef(props, 'server')
const stats = computed(() => {
  const server = props.server
  const load = String(server.load_avg ?? '').trim().split(/[\s,]+/).filter(Boolean)
  const loadInfo = load.length === 3 ? t('平均负载（1、5、15 分钟）', 'Load (1, 5, 15 min)') + ' ' + load.join(' · ') : ''
  const cpuNote = load.length ? t('1 分钟负载 ', '1 min load ') + load[0] : server.arch || server.cpu_info
  return [
    ['CPU', server.cpu, [server.cpu_info, loadInfo].filter(Boolean).join('\n'), cpuNote],
    [t('内存','RAM'), ratio(server.ram_used, server.ram_total), capacity(server.ram_used) + ' / ' + capacity(server.ram_total)],
    [t('磁盘','Disk'), ratio(server.disk_used, server.disk_total), capacity(server.disk_used) + ' / ' + capacity(server.disk_total)]
  ]
})
const lines = computed(() => {
  const server = props.server
  if (!preferences.widgets.cardProbes || server.sys.show_three_net_details !== true) return []
  const colors = isDark.value
    ? ['#4be8c0','#79b8ff','#ffbf78','#cc9eff','#ff869b','#7de0ea','#b5d979','#c9bcff']
    : ['#008672','#196eca','#b96500','#8348c8','#c63656','#097d8a','#558a24','#5f4ec0']
  return orderedProbes().map(key => {
    const i = probes.indexOf(key)
    const pingSeries = (server.ping || []).map(point => point?.[key])
    const lossSeries = (server.loss || []).map(point => point?.[key])
    const latestPing = sampled(server['ping_' + key]) ? server['ping_' + key] : pingSeries.at(-1)
    const latestLoss = sampled(server['loss_' + key]) ? server['loss_' + key] : lossSeries.at(-1)
    const hasHistory = pingSeries.some(sampled) || lossSeries.some(sampled)
    if (!hasHistory && !sampled(latestPing) && !sampled(latestLoss)) return null
    const values = pingSeries.some(sampled) ? pingSeries : lossSeries.some(sampled) ? lossSeries : [latestPing ?? latestLoss]
    const label = lineName(sites[server.siteIndex].config, key)
    return { key, label, color: colors[Math.max(0, i) % colors.length], values, ping: latestPing, loss: latestLoss }
  }).filter(Boolean)
})
const extras = computed(() => {
  const server = props.server
  return [
    server.sys.show_tf && server.traffic_limit && monthly(server),
    server.sys.show_price && price(server),
    server.sys.show_expire && server.expire_date
  ].filter(Boolean)
})
</script>
<template>
  <article class="server glass" :class="{ offline: !s.online }">
    <RouterLink class="server-body" :to="{ name: 'server', params: { id: s.id }, query: s.siteIndex ? { site: s.siteIndex } : {} }">
      <Identity :server="s" />
      <div class="resources">
        <div v-for="([label, value, info, note], index) in stats" :key="index" :title="info">
          <div class="row">{{ label }} <b>{{ percent(value) }}</b></div>
          <div class="track"><span :class="{ hot: value >= 85, warm: value >= 70 && value < 85 }" :style="{ width: Math.min(100, Math.max(0,value || 0)) + '%' }" /></div>
          <small>{{ note || info }}</small>
        </div>
      </div>
      <div class="rates">
        <span :title="t('实时上行','Live uplink')"><ArrowUp />{{ s.online ? bytes(s.net_out_speed, true) : '–' }}</span>
        <span :title="t('实时下行','Live downlink')"><ArrowDown />{{ s.online ? bytes(s.net_in_speed, true) : '–' }}</span>
        <span :title="t('运行时间','Uptime')"><Clock3 />{{ uptime(s.boot_time, s.last_updated) }}</span>
      </div>
      <div class="lines" :class="{ multi: lines.length > 4 }" v-if="lines.length">
        <div v-for="line in lines" :key="line.key" :title="line.label + ' · ' + probeValue(line.ping, ' ms') + ' / ' + probeValue(line.loss,'%')">
          <Spark v-if="line.values.length > 1" :points="line.values" :color="line.color"/>
          <small>{{ line.label }}</small>
          <b v-if="sampled(line.ping)">{{ probeValue(line.ping, ' ms') }}</b>
          <b v-else-if="sampled(line.loss)">{{ probeValue(line.loss, '%') }}</b>
        </div>
      </div>
      <small class="extras" v-if="extras.length">{{ extras.join(' · ') }}</small>
    </RouterLink>
  </article>
</template>
