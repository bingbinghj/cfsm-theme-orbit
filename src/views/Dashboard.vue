<script setup>
import { computed, reactive, ref, watch, watchPostEffect } from 'vue'
import {
  Server, Radio, RadioTower, ArrowUpRight, ArrowDownLeft, Globe2,
  Search, LayoutGrid, List, X, GripVertical, ArrowUpDown, ArrowLeftRight,
  ChevronUp, ChevronDown, EyeOff
} from 'lucide-vue-next'
import { useDashboard } from '../composables/useDashboard'
import { useDragOrder } from '../composables/useDragOrder'
import { homeSectionKeys, isDark, layoutEditing, preferences, t } from '../utils/config'
import { bytes, ratio, regionName } from '../utils/metrics'
import ServerCard from '../components/ServerCard.vue'
import WorldMap from '../components/WorldMap.vue'
import Spark from '../components/Spark.vue'
import BackhaulSection from '../components/BackhaulSection.vue'

const { sources, servers, stats } = useDashboard()
const loading = computed(() => sources.some(source => source.loading.value) && !servers.value.length)
const counts = computed(() => [
  ['total', t('节点总数','Servers'), Server], ['online', t('在线','Online'), Radio], ['offline',t('离线','Offline'), RadioTower]
])
const samples = ref([])
watch(stats, current => {
  if (!current.total) {
    samples.value = []
    return
  }
  const prev = samples.value.at(-1)
  if (prev && prev.up === current.globalSpeedOut && prev.down === current.globalSpeedIn) return
  samples.value = [...samples.value.slice(-29), { up: current.globalSpeedOut, down: current.globalSpeedIn }]
}, { immediate: true })
const flows = computed(() => [
  ['up', t('实时上行','Live uplink'), ArrowUpRight, bytes(stats.value.globalSpeedOut, true).split(' '), bytes(stats.value.globalNetTx), isDark.value ? '#50e5b5' : '#00816a'],
  ['down', t('实时下行','Live downlink'), ArrowDownLeft, bytes(stats.value.globalSpeedIn, true).split(' '), bytes(stats.value.globalNetRx), isDark.value ? '#7cbbff' : '#256dc0']
])
const showStats = computed(() => preferences.widgets.overviewStats)
const showFlows = computed(() => preferences.widgets.overviewFlows)
const showMap = computed(() => preferences.map !== 'hidden')
const showTotals = computed(() => showStats.value || showFlows.value)
const showOverview = computed(() => showTotals.value || showMap.value)

const serverKey = s => `${s.siteIndex}:${s.id}`
const orderedServers = computed(() => {
  const list = servers.value
  const order = preferences.serverOrder
  if (!order.length) return list
  const rank = new Map(order.map((key, idx) => [key, idx]))
  return [...list].sort((a, b) => {
    const ra = rank.has(serverKey(a)) ? rank.get(serverKey(a)) : 1e9
    const rb = rank.has(serverKey(b)) ? rank.get(serverKey(b)) : 1e9
    return ra - rb
  })
})
function ensureServerOrder() {
  const currentKeys = orderedServers.value.map(serverKey)
  if (preferences.serverOrder.length !== currentKeys.length ||
      currentKeys.some((k, i) => preferences.serverOrder[i] !== k)) {
    preferences.serverOrder = currentKeys
  }
  return preferences.serverOrder
}

const sectionDrag = useDragOrder(() => preferences.homeOrder)
const overviewDrag = useDragOrder(() => preferences.overviewOrder)
const serverDrag = useDragOrder(ensureServerOrder)

const sectionLabel = key => {
  const found = homeSectionKeys.find(([id]) => id === key)
  return found ? t(found[1], found[2]) : key
}
const visibleSections = computed(() => preferences.homeOrder.filter(key => {
  if (key === 'overview') return showOverview.value
  if (key === 'toolbar') return preferences.widgets.toolbar
  if (key === 'backhaul') return preferences.widgets.backhaul && filtered.value.length > 0
  return true
}))
function hideSection(key) {
  if (key === 'toolbar') preferences.widgets.toolbar = false
  else if (key === 'backhaul') {
    preferences.widgets.backhaul = false
    preferences.backhaul = false
  } else if (key === 'overview') {
    preferences.widgets.overviewStats = false
    preferences.widgets.overviewFlows = false
    preferences.map = 'hidden'
  }
}

const regionTabs = ref()
const regionCode = server => /^[A-Z]{2}$/.test(server.region) ? server.region : 'unknown'
const onlineRegions = computed(() => Object.fromEntries(orderedServers.value.filter(s => s.online).map(s => [s.region, true])))
const regions = computed(() => {
  const result = {}
  for (const s of orderedServers.value) {
    const code = regionCode(s)
    result[code] = (result[code] || 0) + 1
  }
  return result
})
const regionCount = computed(() => Object.keys(regions.value).filter(code => code !== 'unknown').length)
watchPostEffect(() => {
  const tabs = regionTabs.value
  const code = filters.region
  if (!tabs) return
  if (!code) {
    tabs.scrollLeft = 0
    return
  }
  const active = tabs.querySelector('.active')
  if (!active) return
  const left = active.offsetLeft
  const right = left + active.offsetWidth
  if (left < tabs.scrollLeft) tabs.scrollLeft = left
  else if (right > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = right - tabs.clientWidth
})
function clearFilters() {
  Object.assign(filters, { search: '', region: '', status: '' })
}
function pickRegion(code) {
  filters.region = filters.region === code ? '' : code
}
const filtered = computed(() => orderedServers.value.filter(s => {
  if (filters.region && regionCode(s) !== filters.region) return false
  if (filters.status === 'busy' && !(s.online && (s.cpu >= 80 || ratio(s.ram_used,s.ram_total) >= 80))) return false
  if (filters.status === 'online' && !s.online || filters.status === 'offline' && s.online) return false
  const search = filters.search.trim().toLowerCase()
  return !search || [s.name,s.tags,s.server_group,s.region,s.os,regionName(s.region)].join(' ').toLowerCase().includes(search)
}))
</script>
<script>
const filters = reactive({ search: '', region: '', status: '' })
</script>
<template>
  <div v-for="s in sources" :key="s.site.index">
    <div class="notice glass" v-if="s.error.value">{{ s.site.origin }} · {{ s.error.value }}
      <button @click="s.resume">{{ t('重试','Retry') }}</button>
    </div>
  </div>

  <div class="home-stack" :class="{ 'is-editing': layoutEditing }">
    <div v-for="section in visibleSections" :key="section" class="home-block"
      :data-section="section"
      :class="{
        'is-editing': layoutEditing,
        'is-dragging': sectionDrag.dragging.value === section,
        'is-drag-over': sectionDrag.over.value === section
      }"
      @dragover="layoutEditing && sectionDrag.dragging.value && sectionDrag.onDragOver(section, $event)"
      @drop="layoutEditing && sectionDrag.dragging.value && sectionDrag.onDrop(section, $event)">

      <div v-if="layoutEditing" class="block-bar glass" draggable="true"
        @dragstart="sectionDrag.onDragStart(section, $event)"
        @dragend="sectionDrag.onDragEnd">
        <span class="inline block-drag-title">
          <GripVertical class="drag-icon" />
          <strong>{{ sectionLabel(section) }}</strong>
          <small v-if="section === 'servers'" class="block-hint">{{ t('可拖动下方单个 VPS 卡片排序','Drag VPS cards below to reorder') }}</small>
        </span>
        <div class="inline block-bar-actions">
          <button v-if="section === 'overview' && showStats && showFlows" type="button" class="bar-pill"
            @click="overviewDrag.step('stats', preferences.overviewOrder[0] === 'stats' ? 1 : -1)">
            <ArrowUpDown />{{ t('统计/网速上下互换','Swap stats/speed') }}
          </button>
          <button v-if="section === 'overview' && showMap && showTotals" type="button" class="bar-pill"
            @click="preferences.mapSide = preferences.mapSide === 'left' ? 'right' : 'left'">
            <ArrowLeftRight />{{ preferences.mapSide === 'left' ? t('地图置右','Map right') : t('地图置左','Map left') }}
          </button>
          <button type="button" :title="t('上移','Move up')" @click="sectionDrag.step(section, -1)"><ChevronUp /></button>
          <button type="button" :title="t('下移','Move down')" @click="sectionDrag.step(section, 1)"><ChevronDown /></button>
          <button v-if="section !== 'servers'" type="button" :title="t('隐藏此板块','Hide section')" @click="hideSection(section)"><EyeOff /></button>
        </div>
      </div>

      <section v-if="section === 'overview'" class="overview"
        :class="{ compact: !showMap || !showTotals, 'map-left': preferences.mapSide === 'left' && showMap && showTotals }">
        <div v-if="showTotals" class="totals" :class="{ 'single-block': !showStats || !showFlows }">
          <template v-for="sub in preferences.overviewOrder" :key="sub">
            <div v-if="sub === 'stats' && showStats" class="numbers overview-sub">
              <button v-for="[key,label,icon] in counts" :key="key" class="stat-card glass" :class="key"
                :aria-pressed="key === 'total' ? undefined : filters.status === key"
                @click="key === 'total' ? clearFilters() : filters.status = filters.status === key ? '' : key">
                <span class="stat-icon"><component :is="icon" /></span>
                <span class="stat-copy">
                  <span class="stat-label">{{ label }}</span>
                  <strong>{{ loading ? '–' : stats[key] }}</strong>
                </span>
              </button>
              <div class="stat-card regions glass">
                <span class="stat-icon"><Globe2 /></span>
                <span class="stat-copy">
                  <span class="stat-label">{{ t('地区','Regions') }}</span>
                  <strong>{{ loading ? '–' : regionCount }}</strong>
                </span>
              </div>
            </div>

            <div v-else-if="sub === 'flows' && showFlows" class="flows overview-sub">
              <div v-for="[direction, label, icon, speed, traffic, color] in flows" :key="direction" :class="direction" class="flow-card glass">
                <div class="flow-label"><span class="flow-icon"><component :is="icon" /></span>{{ label }}</div>
                <div class="speed">{{ speed[0] }} <small>{{ speed[1] }}</small></div>
                <div class="row flow-footer">
                  <small>{{ t('累计','Total') }} {{ traffic }}</small>
                  <Spark v-if="samples.length > 1" :points="samples.map(sample => sample[direction])" :color="color"/>
                </div>
              </div>
            </div>
          </template>
        </div>
        <WorldMap v-if="showMap" :regions="regions" :online="onlineRegions" :selected="filters.region" @select="pickRegion"/>
      </section>

      <section v-else-if="section === 'toolbar'" class="toolbar glass">
        <div class="tabs" role="group" :aria-label="t('地区','Region')">
          <button :class="{ active: !filters.region }" :aria-pressed="!filters.region" @click="filters.region = ''">
            {{ t('全部节点','All servers') }} <span>{{ orderedServers.length }}</span>
          </button>
          <div class="region-tabs" ref="regionTabs">
            <button v-for="(count,code) in regions" :key="code" :class="{ active: filters.region === code }"
              :aria-pressed="filters.region === code" @click="filters.region = code">
              {{ code === 'unknown' ? t('未知地区','Unknown') : regionName(code) }} <span>{{ count }}</span>
            </button>
          </div>
        </div>
        <div class="tools">
          <label class="search">
            <Search />
            <input type="search" :placeholder="t('搜索节点','Search')" v-model="filters.search">
            <button v-if="filters.search" class="clear-search" type="button" :aria-label="t('清除搜索','Clear search')" @click="filters.search = ''"><X /></button>
          </label>
          <select v-model="filters.status" :aria-label="t('状态','Status')">
            <option value="">{{ t('全部状态','Any status') }}</option>
            <option value="online">{{ t('在线','Online') }}</option>
            <option value="offline">{{ t('离线','Offline') }}</option>
            <option value="busy">{{ t('高负载','High load') }}</option>
          </select>
          <div class="segment">
            <button v-for="[type, icon, name] in [['grid',LayoutGrid,t('卡片','Cards')],['list',List,t('列表','List')]]" :key="type"
              :aria-pressed="preferences.layout === type" :title="name" @click="preferences.layout = type"><component :is="icon" /></button>
            <button :aria-pressed="layoutEditing" :title="t('拖动排列组件','Reorder layout')" @click="layoutEditing = !layoutEditing"><ArrowUpDown /></button>
          </div>
        </div>
      </section>

      <template v-else-if="section === 'servers'">
        <div class="grid" :class="{ list: preferences.layout === 'list' }">
          <div v-for="s in filtered" :key="serverKey(s)" class="server-slot"
            :data-server="serverKey(s)"
            :class="{
              'is-editing': layoutEditing,
              'is-dragging': serverDrag.dragging.value === serverKey(s),
              'is-drag-over': serverDrag.over.value === serverKey(s)
            }"
            :draggable="layoutEditing"
            @dragstart.stop="layoutEditing && serverDrag.onDragStart(serverKey(s), $event)"
            @dragover.stop="layoutEditing && serverDrag.dragging.value && serverDrag.onDragOver(serverKey(s), $event)"
            @drop.stop="layoutEditing && serverDrag.dragging.value && serverDrag.onDrop(serverKey(s), $event)"
            @dragend.stop="serverDrag.onDragEnd">
            <ServerCard :server="s" :editable="layoutEditing"
              @move-up="serverDrag.step(serverKey(s), -1)"
              @move-down="serverDrag.step(serverKey(s), 1)" />
          </div>
        </div>
        <div v-if="!filtered.length" class="empty glass">
          {{ loading ? t('加载中…','Loading…') : orderedServers.length ? t('没有匹配的节点','No matches') : t('暂无节点','No servers') }}
          <button v-if="orderedServers.length" @click="clearFilters"><X />{{ t('清除筛选','Clear filters') }}</button>
        </div>
      </template>

      <BackhaulSection v-else-if="section === 'backhaul'" :servers="filtered" />
    </div>
  </div>
</template>
