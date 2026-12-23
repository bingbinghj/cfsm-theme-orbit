<script setup>
import { computed, toRef } from 'vue'
import {
  ArrowUp, ArrowDown, Clock3, Wallet, CalendarClock, Network,
  GripVertical, ChevronUp, ChevronDown
} from 'lucide-vue-next'
import { sites, isDark, orderedProbes, preferences, t } from '../utils/config'
import {
  percent, ratio, bytes, capacity, uptime, lineName, probes, sampled,
  probeValue, price, expireBadge, ipStackInfo, serverTags,
  trafficLimitInfo, trafficCalcLabel, numeric
} from '../utils/metrics'
import Spark from './Spark.vue'
import Identity from './Identity.vue'

const props = defineProps({ server: Object, editable: Boolean })
const emit = defineEmits(['move-up', 'move-down'])
const s = toRef(props, 'server')

const stats = computed(() => {
  const server = props.server
  const load = String(server.load_avg ?? '').trim().split(/[\s,]+/).filter(Boolean)
  const loadInfo = load.length === 3 ? t('平均负载（1、5、15 分钟）', 'Load (1, 5, 15 min)') + ' ' + load.join(' · ') : ''
  const cpuNote = load.length ? t('1 分钟负载 ', '1 min load ') + load[0] : server.arch || server.cpu_info
  const swapHint = numeric(server.swap_total) && Number(server.swap_total) > 0
    ? `\nSwap ${capacity(server.swap_used)} / ${capacity(server.swap_total)}` : ''
  return [
    ['CPU', server.cpu, [server.cpu_info, loadInfo].filter(Boolean).join('\n'), cpuNote],
    [t('内存','RAM'), ratio(server.ram_used, server.ram_total), capacity(server.ram_used) + ' / ' + capacity(server.ram_total) + swapHint, capacity(server.ram_used) + ' / ' + capacity(server.ram_total)],
    [t('磁盘','Disk'), ratio(server.disk_used, server.disk_total), capacity(server.disk_used) + ' / ' + capacity(server.disk_total)]
  ]
})

const priceText = computed(() => props.server.sys.show_price !== false ? price(props.server) : '')
const expire = computed(() => props.server.sys.show_expire !== false ? expireBadge(props.server.expire_date) : null)
const ipStack = computed(() => ipStackInfo(props.server))
const tags = computed(() => serverTags(props.server))
const hasMeta = computed(() => preferences.widgets.cardMeta && (priceText.value || expire.value || ipStack.value || tags.value.length))

const monthlyTraffic = computed(() => {
  const server = props.server
  if (!preferences.widgets.cardTraffic || server.sys.show_tf === false) return null
  const hasMonthly = numeric(server.net_rx_monthly) || numeric(server.net_tx_monthly)
  const hasLimit = Boolean(String(server.traffic_limit ?? '').trim() && String(server.traffic_limit).trim() !== '0')
  if (!hasMonthly && !hasLimit) return null
  const info = trafficLimitInfo(server)
  return {
    ...info,
    unlimited: !hasLimit,
    rx: bytes(server.net_rx_monthly || 0),
    tx: bytes(server.net_tx_monthly || 0),
    tooltip: [info.text, trafficCalcLabel(server), info.note].filter(Boolean).join(' · ')
  }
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
</script>
<template>
  <article class="server glass" :class="{ offline: !s.online, editing: editable }">
    <div v-if="editable" class="server-edit-bar">
      <span class="inline"><GripVertical class="mini-grip" /><small>{{ t('拖动排序','Drag to sort') }}</small></span>
      <div class="inline">
        <button type="button" :title="t('前移','Move earlier')" @click.stop="emit('move-up')"><ChevronUp /></button>
        <button type="button" :title="t('后移','Move later')" @click.stop="emit('move-down')"><ChevronDown /></button>
      </div>
    </div>
    <RouterLink class="server-body" :class="{ 'no-click': editable }"
      :to="{ name: 'server', params: { id: s.id }, query: s.siteIndex ? { site: s.siteIndex } : {} }"
      @click="editable && $event.preventDefault()">
      <Identity :server="s" />

      <div v-if="hasMeta" class="card-meta">
        <div class="meta-left">
          <span v-if="priceText" class="meta-pill meta-price" :title="t('付费价值','Price')">
            <Wallet />{{ priceText }}
          </span>
          <span v-if="expire" class="meta-pill meta-expire" :class="'tone-' + expire.tone"
            :title="expire.tooltip" :data-tip="expire.tooltip">
            <CalendarClock />{{ expire.short }}
            <span class="tip-bubble" role="tooltip">{{ expire.tooltip }}</span>
          </span>
        </div>
        <div class="meta-right">
          <span v-if="ipStack" class="meta-pill meta-ip" :class="'ip-' + ipStack.kind" :title="ipStack.label">
            <Network />{{ ipStack.label }}
          </span>
          <span v-for="(tag, idx) in tags" :key="tag" class="meta-pill meta-tag" :class="'tag-c' + (idx % 4)">
            {{ tag }}
          </span>
        </div>
      </div>

      <div class="resources">
        <div v-for="([label, value, info, note], index) in stats" :key="index" :title="info">
          <div class="row">{{ label }} <b>{{ percent(value) }}</b></div>
          <div class="track"><span :class="{ hot: value >= 85, warm: value >= 70 && value < 85 }" :style="{ width: Math.min(100, Math.max(0,value || 0)) + '%' }" /></div>
          <small>{{ note || info }}</small>
        </div>
      </div>

      <div v-if="monthlyTraffic" class="card-traffic" :title="monthlyTraffic.tooltip">
        <div class="row traffic-head">
          <span class="traffic-label">{{ t('月流量','Monthly') }}</span>
          <span class="traffic-io">
            <small class="io-down">↓ {{ monthlyTraffic.rx }}</small>
            <small class="io-up">↑ {{ monthlyTraffic.tx }}</small>
          </span>
          <b class="traffic-pct" :class="{ hot: monthlyTraffic.percent >= 85, warm: monthlyTraffic.percent >= 70 && monthlyTraffic.percent < 85 }">
            {{ monthlyTraffic.unlimited ? '∞' : monthlyTraffic.percent + '%' }}
          </b>
        </div>
        <div class="track traffic-track">
          <span v-if="monthlyTraffic.unlimited" class="unlimited-bar" />
          <span v-else :class="{ hot: monthlyTraffic.percent >= 85, warm: monthlyTraffic.percent >= 70 && monthlyTraffic.percent < 85 }"
            :style="{ width: monthlyTraffic.percent + '%' }" />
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
    </RouterLink>
  </article>
</template>
