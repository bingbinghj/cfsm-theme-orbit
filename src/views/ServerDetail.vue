<script setup>
import { computed, inject, ref, shallowRef, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import {
  ArrowLeft, Route, SlidersVertical, GripVertical, ArrowUpDown,
  Clock3, CalendarClock, Monitor, Terminal, Cpu, HardDrive, Activity,
  Globe, Zap, BarChart3, Database, Power, History, MapPin, Tag, Layers,
  ChevronUp, ChevronDown, EyeOff
} from 'lucide-vue-next'
import {
  layoutEditing, orderedProbes, preferences, sites, t, toggleChartExpanded
} from '../utils/config'
import { getHistory, getServer, ranges } from '../utils/api'
import {
  bytes, capacity, formatDateTime, gpuList, gpuMetric, isOnline, lineName,
  merge, numeric, parseLoad, percent, ratio, regionName, remainingInfo,
  sampled, samples, trafficLimitInfo, uptime
} from '../utils/metrics'
import { backhaulRow, formatLoss, formatPing, latencyTone } from '../utils/backhaul'
import { useFeed } from '../composables/useFeed'
import { updateCached } from '../composables/useDashboard'
import { useDragOrder } from '../composables/useDragOrder'
import Identity from '../components/Identity.vue'
import HistoryPlot from '../components/HistoryPlot.vue'

const route = useRoute()
const openAppearance = inject('openAppearance', null)
const id = route.params.id
const site = sites[Number(route.query.site)] || sites[0]
const server = ref()
const rows = shallowRef([])
const hours = ref(0.167)
const historyError = ref('')
const fetching = ref(false)
let historyKey = 0, loadKey = 0, expiry
let live = []

const infoDrag = useDragOrder(() => preferences.detailInfoOrder)
const chartDrag = useDragOrder(() => preferences.detailChartOrder)

function rangeName(h) {
  if (h < 1) return Math.round(h * 60) + t(' 分钟',' min')
  if (h >= 24) return h / 24 + t(' 天',' d')
  return h + t(' 小时',' h')
}
function normalize(point) {
  const row = { ...point }
  for (const resource of ['ram','swap','disk']) {
    const total = resource + '_total'
    row[resource + '_percent'] = ratio(point[resource + '_used'], point[total] ?? server.value?.[total])
  }
  row.read = point.disk?.read_bps ?? point.disk_read_bps
  row.write = point.disk?.write_bps ?? point.disk_write_bps
  row.read_iops = point.disk?.read_iops ?? point.disk_read_iops
  row.write_iops = point.disk?.write_iops ?? point.disk_write_iops
  row.await_ms = point.disk?.await_ms ?? point.disk_await_ms
  row.disk_util = point.disk?.util ?? point.disk_util
  const loads = parseLoad(point.load_avg)
  if (loads.length) {
    row.load_1 = loads[0]
    row.load_5 = loads[1]
    row.load_15 = loads[2]
  }
  for (const item of gpuList(point.gpu_info)) {
    row['gpu_' + item.id] = item.info
    const mem = gpuMetric(item, 'mem_used')
    if (mem !== null) row['gpu_mem_' + item.id] = mem
    const clk = gpuMetric(item, 'sm_clock')
    if (clk !== null) row['gpu_clk_' + item.id] = clk
    const pwr = gpuMetric(item, 'power')
    if (pwr !== null) row['gpu_pwr_' + item.id] = pwr
  }
  return row
}
function append(history, updates) {
  const all = new Map(history.map(row => [Number(row.timestamp), row]))
  for (const patch of updates) {
    const ts = Number(patch.timestamp)
    all.set(ts, normalize({ ...all.get(ts), ...patch }))
  }
  const sorted = [...all.values()].sort((a,b) => a.timestamp - b.timestamp)
  const start = (sorted.at(-1)?.timestamp || 0) - hours.value * 3600000
  return sorted.filter(row => row.timestamp >= start).slice(-2000)
}
async function history(range) {
  const key = ++historyKey
  hours.value = range
  historyError.value = ''
  fetching.value = true
  try {
    const points = await getHistory(site, id, range)
    if (key === historyKey) rows.value = append(points.map(normalize), live)
  } catch (e) {
    if (key === historyKey) historyError.value = e.message
  } finally {
    if (key === historyKey) fetching.value = false
  }
}
function sync() {
  clearTimeout(expiry)
  const s = server.value
  s.online = isOnline(s)
  if (s.online) expiry = setTimeout(sync, Math.max(10, Number(s.last_updated) + 300000 - Date.now()))
  updateCached(site, s)
}
const { error, loading, resume } = useFeed(site, {
  single: true,
  async load(refresh, manual) {
    const key = ++loadKey
    const data = await getServer(site, id)
    if (key !== loadKey) return []
    server.value = { ...data, siteIndex: site.index }
    sync()
    live = []
    samples(data.latestReportUpdates || [], (_, patch) => live.push(patch))
    if (manual) await history(hours.value)
    else if (!historyKey) history(hours.value)
    else rows.value = append(rows.value, [...live, data])
    return [id]
  },
  apply(batch) {
    const incoming = []
    for (const update of batch) {
      if (update.id !== id) continue
      merge(server.value, update.patch)
      incoming.push(update.patch)
    }
    sync()
    live = live.concat(incoming).slice(-2000)
    rows.value = append(rows.value, incoming)
  }
})
onUnmounted(() => {
  clearTimeout(expiry)
  loadKey++
  historyKey++
})

const facts = computed(() => {
  const s = server.value
  if (!s) return []
  const show = preferences.detailInfo
  const gpus = gpuList(s.gpu_info)
  const remain = remainingInfo(s.expire_date)
  const limitInfo = trafficLimitInfo(s)
  const loads = parseLoad(s.load_avg)
  const diskRam = [
    numeric(s.disk_total) && Number(s.disk_total) > 0 && (t('磁盘 ','Disk ') + capacity(s.disk_total)),
    numeric(s.ram_total) && Number(s.ram_total) > 0 && (t('内存 ','RAM ') + capacity(s.ram_total))
  ].filter(Boolean).join(' / ')
  const diskRamSub = [
    numeric(s.disk_used) && numeric(s.disk_total) && Number(s.disk_total) > 0 && (t('已用磁盘 ','Disk ') + capacity(s.disk_used)),
    numeric(s.ram_used) && numeric(s.ram_total) && Number(s.ram_total) > 0 && (t('已用内存 ','RAM ') + capacity(s.ram_used)),
    numeric(s.swap_total) && Number(s.swap_total) > 0 && ('Swap ' + capacity(s.swap_used) + '/' + capacity(s.swap_total))
  ].filter(Boolean).join(' · ')
  const netStack = [s.ip_v4 === '1' && 'IPv4', s.ip_v6 === '1' && 'IPv6'].filter(Boolean).join(' · ')

  const map = {
    uptime: s.boot_time ? { key: 'uptime', label: t('运行时间','Uptime'), icon: Clock3, value: uptime(s.boot_time, s.last_updated) } : null,
    expire: remain ? { key: 'expire', label: t('剩余时间','Remaining'), icon: CalendarClock, value: remain.text, tone: remain.tone } : null,
    os: (s.os || s.arch) ? { key: 'os', label: t('操作系统/架构','OS / Arch'), icon: Monitor, value: [s.os, s.arch].filter(Boolean).join(' / ') } : null,
    kernel: s.kernel_version ? { key: 'kernel', label: t('内核版本','Kernel'), icon: Terminal, value: s.kernel_version } : null,
    cpu: (s.cpu_info || s.cpu_cores) ? { key: 'cpu', label: t('CPU 信息','CPU Info'), icon: Cpu, value: [s.cpu_info, s.cpu_cores ? `× ${s.cpu_cores}` + t(' 核',' Cores') : ''].filter(Boolean).join(' ') } : null,
    gpu: gpus.length ? { key: 'gpu', label: t('GPU 信息','GPU Info'), icon: Layers, value: gpus.map(g => g.name || 'GPU ' + g.id).join(' / ') } : null,
    memory_disk: diskRam ? { key: 'memory_disk', label: t('总磁盘/内存','Total Disk / RAM'), icon: HardDrive, value: diskRam, sub: diskRamSub } : null,
    load: loads.length ? { key: 'load', label: t('负载均值','Load Avg'), icon: Activity, value: loads.map(v => v.toFixed(2)).join('  '), tone: 'accent' } : null,
    total_traffic: (numeric(s.net_tx) || numeric(s.net_rx)) ? { key: 'total_traffic', label: t('总流量','Total Traffic'), icon: Globe, down: bytes(s.net_rx), up: bytes(s.net_tx) } : null,
    live_speed: (numeric(s.net_out_speed) || numeric(s.net_in_speed)) ? { key: 'live_speed', label: t('实时速度','Live Speed'), icon: Zap, down: s.online ? bytes(s.net_in_speed, true) : '–', up: s.online ? bytes(s.net_out_speed, true) : '–' } : null,
    monthly_traffic: (numeric(s.net_tx_monthly) || numeric(s.net_rx_monthly)) ? { key: 'monthly_traffic', label: t('月流量','Monthly Traffic'), icon: BarChart3, down: bytes(s.net_rx_monthly), up: bytes(s.net_tx_monthly) } : null,
    traffic_limit: (s.traffic_limit || numeric(s.net_rx_monthly) || numeric(s.net_tx_monthly)) ? { key: 'traffic_limit', label: t('月流量限制','Traffic Limit'), icon: Database, value: limitInfo.text, sub: limitInfo.note, progress: limitInfo.percent } : null,
    boot_time: formatDateTime(s.boot_time) ? { key: 'boot_time', label: t('启动时间','Boot Time'), icon: Power, value: formatDateTime(s.boot_time) } : null,
    last_updated: formatDateTime(s.last_updated) ? { key: 'last_updated', label: t('最后更新','Last Update'), icon: History, value: formatDateTime(s.last_updated) } : null,
    region_net: (s.region || netStack) ? { key: 'region_net', label: t('地区与网络','Region & Net'), icon: MapPin, value: [s.region && regionName(s.region), netStack].filter(Boolean).join(' · ') } : null,
    group_tags: (s.server_group || s.tags) ? { key: 'group_tags', label: t('分组与标签','Group & Tags'), icon: Tag, value: [s.server_group, s.tags].filter(Boolean).join(' · ') } : null
  }
  return preferences.detailInfoOrder.filter(key => show[key] && map[key]).map(key => map[key])
})

const backhaul = computed(() => server.value ? backhaulRow(server.value) : null)

const detailBlocks = computed(() => {
  const s = server.value
  if (!s) return []
  const show = preferences.detailCharts
  const current = normalize(s)
  const has = field => sampled(current[field]) || rows.value.some(row => sampled(row[field]))
  const activeProbes = orderedProbes()

  const gpuMap = new Map()
  const gpuMemMap = new Map()
  const gpuClkMap = new Map()
  const gpuPwrMap = new Map()
  for (const point of [...rows.value, s]) {
    for (const gpu of gpuList(point.gpu_info)) {
      const label = gpu.name || 'GPU ' + gpu.id
      gpuMap.set(gpu.id, [label, 'gpu_' + gpu.id])
      if (gpuMetric(gpu, 'mem_used') !== null) gpuMemMap.set(gpu.id, [label, 'gpu_mem_' + gpu.id])
      if (gpuMetric(gpu, 'sm_clock') !== null) gpuClkMap.set(gpu.id, [label, 'gpu_clk_' + gpu.id])
      if (gpuMetric(gpu, 'power') !== null) gpuPwrMap.set(gpu.id, [label, 'gpu_pwr_' + gpu.id])
    }
  }
  const curGpus = gpuList(s.gpu_info)
  const loads = parseLoad(s.load_avg)
  const fmtNum = v => Number.isFinite(Number(v)) ? Number(Number(v).toFixed(1)) : '0'

  const diskIoBadges = []
  if (sampled(current.read) || sampled(current.write)) {
    diskIoBadges.push({ label: 'R', value: bytes(current.read || 0, true), tone: 'good' })
    diskIoBadges.push({ label: 'W', value: bytes(current.write || 0, true), tone: 'great' })
  }
  if (sampled(current.read_iops) || sampled(current.write_iops)) {
    diskIoBadges.push({ label: 'IOPS', value: `${fmtNum(current.read_iops)}/${fmtNum(current.write_iops)}` })
  }
  if (sampled(current.await_ms)) diskIoBadges.push({ label: 'await', value: `${fmtNum(current.await_ms)}ms` })
  if (sampled(current.disk_util)) diskIoBadges.push({ label: 'util', value: `${fmtNum(current.disk_util)}%` })

  const gpuMemSummary = curGpus.map(g => {
    const used = gpuMetric(g, 'mem_used')
    if (used === null) return null
    const total = gpuMetric(g, 'mem_total')
    return total ? `${capacity(used)} / ${capacity(total)}` : capacity(used)
  }).filter(Boolean).join(' / ')

  const buildPlot = (key, title, unit, rawLines, extra = {}) => {
    const visible = rawLines.filter(([, field]) => has(field)).map(([label, field]) => [label, field, current[field]])
    if (!visible.length) return null
    return { type: 'plot', key, title, unit, lines: visible, ...extra }
  }

  const catalog = {
    backhaul: backhaul.value?.hasData ? { type: 'backhaul', key: 'backhaul' } : null,
    cpu: buildPlot('cpu', t('CPU 使用率','CPU Usage'), '%', [['CPU','cpu']], {
      badge: percent(s.cpu)
    }),
    memory: buildPlot('memory', t('内存使用率','Memory Usage'), '%', [[t('内存','RAM'),'ram_percent'],['Swap','swap_percent']], {
      badge: percent(current.ram_percent),
      subtitle: numeric(s.swap_total) && Number(s.swap_total) > 0
        ? `Swap ${capacity(s.swap_used)} / ${capacity(s.swap_total)}`
        : `${capacity(s.ram_used)} / ${capacity(s.ram_total)}`
    }),
    network: buildPlot('network', t('网络','Network'), 'B/s', [[t('实时下行','Live downlink'),'net_in_speed'],[t('实时上行','Live uplink'),'net_out_speed']], {
      badges: [
        { label: '▼', value: s.online ? bytes(s.net_in_speed, true) : '–', tone: 'good' },
        { label: '▲', value: s.online ? bytes(s.net_out_speed, true) : '–', tone: 'great' }
      ]
    }),
    load: buildPlot('load', t('负载监控','Load Monitor'), '', [[t('1 分钟','1m'),'load_1'],[t('5 分钟','5m'),'load_5'],[t('15 分钟','15m'),'load_15']], {
      badges: loads.length ? [
        { label: '1m', value: loads[0].toFixed(2), tone: 'great' },
        ...(loads[1] != null ? [{ label: '5m', value: loads[1].toFixed(2), tone: 'good' }] : []),
        ...(loads[2] != null ? [{ label: '15m', value: loads[2].toFixed(2), tone: 'warn' }] : [])
      ] : []
    }),
    disk: buildPlot('disk', t('磁盘使用率','Disk Usage'), '%', [[t('磁盘','Disk'),'disk_percent']], {
      badge: percent(current.disk_percent),
      subtitle: `${t('已用','Used')} ${capacity(s.disk_used)} / ${capacity(s.disk_total)}`
    }),
    disk_io: buildPlot('disk_io', t('磁盘 IO','Disk I/O'), 'B/s', [[t('读取','Read'),'read'],[t('写入','Write'),'write']], {
      badges: diskIoBadges
    }),
    gpu: buildPlot('gpu', t('GPU 使用率','GPU Usage'), '%', [...gpuMap.values()], {
      badge: curGpus.length ? curGpus.map(g => percent(g.info)).join(' / ') : ''
    }),
    gpu_mem: buildPlot('gpu_mem', t('GPU 显存','GPU Memory'), 'MiB', [...gpuMemMap.values()], {
      badge: gpuMemSummary
    }),
    gpu_clock: buildPlot('gpu_clock', t('GPU 频率','GPU SM Clock'), ' MHz', [...gpuClkMap.values()], {
      badge: curGpus.map(g => gpuMetric(g, 'sm_clock')).filter(v => v !== null).map(v => `${Math.round(v)} MHz`).join(' / ')
    }),
    gpu_power: buildPlot('gpu_power', t('GPU 功耗','GPU Power'), ' W', [...gpuPwrMap.values()], {
      badge: curGpus.map(g => gpuMetric(g, 'power')).filter(v => v !== null).map(v => `${v.toFixed(1)} W`).join(' / ')
    }),
    processes: buildPlot('processes', t('进程','Processes'), '', [[t('进程数','Processes'),'processes']], {
      badge: numeric(s.processes) ? String(s.processes) : '0'
    }),
    connections: buildPlot('connections', t('连接数','Connections'), '', [['TCP','tcp_conn'],['UDP','udp_conn']], {
      badges: [
        { label: 'TCP', value: numeric(s.tcp_conn) ? String(s.tcp_conn) : '0', tone: 'great' },
        { label: 'UDP', value: numeric(s.udp_conn) ? String(s.udp_conn) : '0', tone: 'good' }
      ]
    }),
    ping: buildPlot('ping', t('延迟','Latency'), ' ms', activeProbes.map(key => [lineName(site.config, key), 'ping_' + key])),
    loss: buildPlot('loss', t('丢包率','Packet Loss'), '%', activeProbes.map(key => [lineName(site.config, key), 'loss_' + key]))
  }

  return preferences.detailChartOrder.filter(key => show[key] && catalog[key]).map(key => catalog[key])
})

const isExpanded = key => preferences.expandedCharts.includes(key)
</script>

<template>
  <div class="row detail-top">
    <RouterLink class="back glass" to="/"><ArrowLeft />{{ t('全部节点','All servers') }}</RouterLink>
    <div class="inline">
      <button class="back glass detail-cfg-btn" :class="{ active: layoutEditing }" type="button"
        :aria-pressed="layoutEditing" @click="layoutEditing = !layoutEditing">
        <ArrowUpDown />{{ layoutEditing ? t('完成排序','Done') : t('拖动排序','Reorder') }}
      </button>
      <button v-if="openAppearance" class="back glass detail-cfg-btn" type="button" @click="openAppearance('detail')">
        <SlidersVertical />{{ t('显示项设置','Customize') }}
      </button>
    </div>
  </div>
  <div v-if="error" class="notice glass">{{ error }}<button @click="resume">{{ t('重试','Retry') }}</button></div>
  <p v-else-if="loading" class="empty glass">{{ t('加载中…','Loading…') }}</p>
  <template v-if="server">
    <section class="detail-card glass" :class="{ 'edit-outline': layoutEditing }">
      <div class="detail-name"><Identity :server="server"/></div>
      <dl v-if="facts.length" class="facts">
        <div v-for="item in facts" :key="item.key" class="fact-item"
          :class="{
            draggable: layoutEditing,
            dragging: infoDrag.dragging.value === item.key,
            'is-drag-over': infoDrag.over.value === item.key
          }"
          :draggable="layoutEditing"
          @dragstart="layoutEditing && infoDrag.onDragStart(item.key, $event)"
          @dragover="layoutEditing && infoDrag.onDragOver(item.key, $event)"
          @drop="layoutEditing && infoDrag.onDrop(item.key, $event)"
          @dragend="infoDrag.onDragEnd">
          <dt class="fact-dt">
            <span class="inline fact-label">
              <GripVertical v-if="layoutEditing" class="mini-grip" />
              <component :is="item.icon" class="fact-icon" />
              <span>{{ item.label }}</span>
            </span>
            <button v-if="layoutEditing" type="button" class="mini-hide" :title="t('隐藏','Hide')"
              @click="preferences.detailInfo[item.key] = false"><EyeOff /></button>
          </dt>
          <dd v-if="item.down !== undefined" class="fact-duplex">
            <span class="duplex-down">↓ {{ item.down }}</span>
            <span class="duplex-up">↑ {{ item.up }}</span>
          </dd>
          <dd v-else :class="item.tone ? 'fact-tone-' + item.tone : ''">{{ item.value }}</dd>
          <div v-if="item.progress !== null && item.progress !== undefined" class="fact-bar">
            <span :class="{ hot: item.progress >= 85, warm: item.progress >= 70 && item.progress < 85 }"
              :style="{ width: item.progress + '%' }" />
          </div>
          <small v-if="item.sub" class="fact-sub">{{ item.sub }}</small>
        </div>
      </dl>
    </section>

    <div class="row plot-head">
      <h2>{{ t('性能监控','Performance & Routes') }}</h2>
      <div class="segments glass">
        <button v-for="h in ranges.filter(value => value <= 24 || site.config.authorization)" :key="h"
          :aria-pressed="hours === h" @click="hours !== h && history(h)">{{ rangeName(h) }}</button>
      </div>
    </div>
    <div class="notice glass" v-if="historyError">{{ historyError }}<button @click="history(hours)">{{ t('重试','Retry') }}</button></div>

    <div class="plots" :aria-busy="fetching">
      <div v-for="block in detailBlocks" :key="block.key" class="plot-slot"
        :class="{
          'span-full': block.type === 'backhaul' || isExpanded(block.key),
          'is-editing': layoutEditing,
          'is-dragging': chartDrag.dragging.value === block.key,
          'is-drag-over': chartDrag.over.value === block.key
        }"
        :draggable="layoutEditing"
        @dragstart="layoutEditing && chartDrag.onDragStart(block.key, $event)"
        @dragover="layoutEditing && chartDrag.onDragOver(block.key, $event)"
        @drop="layoutEditing && chartDrag.onDrop(block.key, $event)"
        @dragend="chartDrag.onDragEnd">

        <section v-if="block.type === 'backhaul'" class="detail-backhaul glass" :class="{ editing: layoutEditing }">
          <div class="row detail-bh-head">
            <span class="inline">
              <span v-if="layoutEditing" class="drag-handle" :title="t('拖动排序','Drag to reorder')"><GripVertical /></span>
              <Route /><h3>{{ t('三网回程', 'Backhaul Routes') }}</h3>
            </span>
            <div class="inline">
              <span class="chip rating-chip" :class="'tone-' + backhaul.rating.tone">{{ backhaul.rating.label }}</span>
              <div v-if="layoutEditing" class="plot-tools">
                <button type="button" :title="t('前移','Move earlier')" @click="chartDrag.step('backhaul', -1)"><ChevronUp /></button>
                <button type="button" :title="t('后移','Move later')" @click="chartDrag.step('backhaul', 1)"><ChevronDown /></button>
                <button type="button" :title="t('隐藏此项','Hide')" @click="preferences.detailCharts.backhaul = false"><EyeOff /></button>
              </div>
            </div>
          </div>
          <div class="detail-bh-grid">
            <div v-for="item in backhaul.all" :key="item.key" class="detail-bh-item">
              <div class="row">
                <span class="detail-bh-label">{{ item.label }}</span>
                <span v-if="item.tag" class="chip tone-route">{{ item.tag }}</span>
              </div>
              <div class="row detail-bh-vals">
                <span class="chip" :class="'tone-' + latencyTone(item.ping, item.loss)">
                  {{ sampled(item.ping) ? formatPing(item.ping) : '—' }}
                </span>
                <small v-if="sampled(item.loss)">{{ t('丢包', 'Loss') }} {{ formatLoss(item.loss) }}</small>
              </div>
            </div>
          </div>
        </section>

        <HistoryPlot v-else
          :title="block.title" :unit="block.unit" :lines="block.lines" :hours="hours" :rows="rows"
          :badge="block.badge" :subtitle="block.subtitle" :badges="block.badges"
          :expanded="isExpanded(block.key)" :editable="layoutEditing"
          @toggle-expand="toggleChartExpanded(block.key)"
          @move-up="chartDrag.step(block.key, -1)"
          @move-down="chartDrag.step(block.key, 1)"
          @hide="preferences.detailCharts[block.key] = false" />
      </div>
    </div>
  </template>
</template>
