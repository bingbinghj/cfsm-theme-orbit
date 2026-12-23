<script setup>
import { computed, inject, onUnmounted, ref } from 'vue'
import { Route, ArrowUpRight, Globe, HelpCircle, SlidersVertical } from 'lucide-vue-next'
import { isDark, orderedProbes, sites, t } from '../utils/config'
import { lineName, numeric, probes, regionName, sampled } from '../utils/metrics'
import { backhaulRow, defaultProbeTargets, formatLoss, formatPing, latencyTone } from '../utils/backhaul'
import Spark from './Spark.vue'

const props = defineProps({ servers: Array })
const openAppearance = inject('openAppearance', null)
const onlyIssues = ref(false)
const showHelp = ref(false)
const narrowQuery = matchMedia('(max-width: 740px)')
const compact = ref(narrowQuery.matches)
const onViewport = e => { compact.value = e.matches }
narrowQuery.addEventListener('change', onViewport)
onUnmounted(() => narrowQuery.removeEventListener('change', onViewport))

const rows = computed(() => props.servers.map(backhaulRow))
const hasAny = computed(() => rows.value.some(row => row.hasData))
const visible = computed(() => onlyIssues.value
  ? rows.value.filter(row => row.rating.id === 'volatile' || row.rating.id === 'offline')
  : rows.value
)
const summary = computed(() => {
  let excellent = 0, good = 0, volatile = 0
  for (const row of rows.value) {
    if (row.rating.id === 'excellent') excellent++
    else if (row.rating.id === 'good') good++
    else if (row.rating.id === 'volatile' || row.rating.id === 'offline') volatile++
  }
  return { excellent, good, volatile }
})
const activeColumns = computed(() => {
  const config = sites[0]?.config || {}
  return orderedProbes()
    .filter(key => rows.value.some(row => row.byKey[key]))
    .map(key => [key, lineName(config, key)])
})
const palette = computed(() => isDark.value
  ? ['#50e5b5', '#7cbbff', '#ffc078', '#cc9eff', '#ff869b', '#7de0ea', '#b5d979', '#c9bcff']
  : ['#00816a', '#256dc0', '#b66609', '#8348c8', '#c63656', '#097d8a', '#558a24', '#5f4ec0']
)
const sparkColor = key => palette.value[Math.max(0, probes.indexOf(key)) % palette.value.length]
const flagUrl = server => /^[a-z]{2}$/i.test(server.region)
  ? sites[server.siteIndex].origin + '/flags/' + server.region.toLowerCase() + '.svg'
  : ''
const serverLink = server => ({
  name: 'server',
  params: { id: server.id },
  query: server.siteIndex ? { site: server.siteIndex } : {}
})
const targetSummary = computed(() => {
  const config = sites[0]?.config || {}
  return defaultProbeTargets.map(([key, host]) => [lineName(config, key), host])
})
</script>

<template>
  <section v-if="hasAny" class="backhaul-section" aria-labelledby="backhaul-heading">
    <div class="section-head">
      <div class="inline">
        <span class="section-icon"><Route /></span>
        <h2 id="backhaul-heading">{{ t('三网回程', 'Backhaul Routes') }}</h2>
        <span class="count-pill">{{ visible.length }}</span>
        <button class="info-pill" type="button" :aria-expanded="showHelp" :title="t('探测地址与设置说明', 'Probe targets & setup')"
          @click="showHelp = !showHelp"><HelpCircle /><span>{{ t('地址说明', 'Setup') }}</span></button>
      </div>
      <div class="backhaul-meta">
        <span class="chip tone-great">{{ t('极佳', 'Excellent') }} <b>{{ summary.excellent }}</b></span>
        <span class="chip tone-good">{{ t('优良', 'Good') }} <b>{{ summary.good }}</b></span>
        <span v-if="summary.volatile" class="chip tone-bad">{{ t('波动/离线', 'Issues') }} <b>{{ summary.volatile }}</b></span>
        <div class="segment backhaul-filter" role="group" :aria-label="t('回程筛选', 'Backhaul filter')">
          <button :aria-pressed="!onlyIssues" @click="onlyIssues = false">{{ t('全部', 'All') }}</button>
          <button :aria-pressed="onlyIssues" @click="onlyIssues = true">{{ t('仅异常', 'Issues') }}</button>
        </div>
      </div>
    </div>

    <div v-if="showHelp" class="backhaul-help glass">
      <div class="bh-help-grid">
        <div>
          <strong>{{ t('默认探测目标地址', 'Default probe targets') }}</strong>
          <p>{{ t('CF-Server-Monitor 支持最多 8 路延迟探测节点，公开接口仅返回名称与实测数据；默认目标如下：', 'CFSM supports up to 8 probe nodes; public API exposes names and readings only. Defaults:') }}</p>
          <div class="bh-targets">
            <span v-for="[name, host] in targetSummary" :key="host" class="bh-target-pill">
              <b>{{ name }}</b><code>{{ host }}</code>
            </span>
          </div>
        </div>
        <div>
          <strong>{{ t('如何自定义线路与节点', 'How to customize') }}</strong>
          <p>{{ t('1. 在「管理后台 → 设置 → 延迟探测节点」中修改各节点名称与 host[:port] 目标（单机可在编辑节点中覆盖）。', '1. Edit node names and host[:port] targets in Admin → Settings → Ping Nodes (or per-server settings).') }}</p>
          <p>{{ t('2. 在服务器「标签」中添加如 CT:CN2 GIA,CU:9929,CM:CMIN2 可自动识别并显示线路徽章。', '2. Add tags like CT:CN2 GIA,CU:9929,CM:CMIN2 on a server to display route badges.') }}</p>
          <div v-if="openAppearance" class="inline bh-help-actions">
            <button class="pill-btn" type="button" @click="openAppearance('widgets')"><SlidersVertical />{{ t('排序或筛选探测节点', 'Order / filter probe nodes') }}</button>
          </div>
        </div>
      </div>
    </div>

    <div class="backhaul-card glass">
      <div v-if="!visible.length" class="backhaul-empty">
        {{ t('当前筛选下没有异常回程节点', 'No volatile or offline routes in current filter') }}
      </div>
      <template v-else>
        <div v-if="!compact" class="table-wrap">
          <table class="backhaul-table">
            <thead>
              <tr>
                <th>{{ t('节点', 'Server') }}</th>
                <th v-for="[key, title] in activeColumns" :key="key">{{ title }}</th>
                <th>{{ t('综合评级', 'Rating') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in visible" :key="row.server.siteIndex + ':' + row.server.id" :class="{ offline: !row.server.online }">
                <th scope="row">
                  <RouterLink class="bh-node" :to="serverLink(row.server)">
                    <img v-if="flagUrl(row.server)" class="bh-flag" :src="flagUrl(row.server)" :alt="row.server.region">
                    <Globe v-else class="bh-flag-icon" />
                    <span class="bh-node-copy">
                      <strong :title="row.server.name">{{ row.server.name }}</strong>
                      <small>{{ regionName(row.server.region) }}</small>
                    </span>
                    <ArrowUpRight class="bh-arrow" />
                  </RouterLink>
                </th>
                <td v-for="[key] in activeColumns" :key="key">
                  <div v-if="row.byKey[key]" class="bh-cell">
                    <div class="bh-cell-top">
                      <span v-if="row.byKey[key].tag" class="chip tone-route">{{ row.byKey[key].tag }}</span>
                      <span class="chip" :class="'tone-' + latencyTone(row.byKey[key].ping, row.byKey[key].loss)">
                        {{ sampled(row.byKey[key].ping) ? formatPing(row.byKey[key].ping) : '—' }}
                      </span>
                      <small v-if="sampled(row.byKey[key].loss)" class="bh-loss" :class="{ high: numeric(row.byKey[key].loss) && Number(row.byKey[key].loss) >= 2 }">
                        {{ formatLoss(row.byKey[key].loss) }}
                      </small>
                    </div>
                    <Spark v-if="row.byKey[key].series.length > 1" class="bh-spark" :points="row.byKey[key].series" :color="sparkColor(key)" />
                  </div>
                  <span v-else class="bh-dash">—</span>
                </td>
                <td>
                  <span class="chip rating-chip" :class="'tone-' + row.rating.tone">{{ row.rating.label }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-else class="backhaul-mobile">
          <RouterLink v-for="row in visible" :key="'m:' + row.server.siteIndex + ':' + row.server.id"
            class="bh-m-card" :class="{ offline: !row.server.online }" :to="serverLink(row.server)">
            <div class="row bh-m-head">
              <span class="inline bh-m-name">
                <img v-if="flagUrl(row.server)" class="bh-flag" :src="flagUrl(row.server)" :alt="row.server.region">
                <strong :title="row.server.name">{{ row.server.name }}</strong>
              </span>
              <span class="chip rating-chip" :class="'tone-' + row.rating.tone">{{ row.rating.label }}</span>
            </div>
            <div class="bh-m-grid">
              <div v-for="item in row.all" :key="item.key" class="bh-m-item">
                <small>{{ item.label }}</small>
                <span class="chip" :class="'tone-' + latencyTone(item.ping, item.loss)">
                  {{ sampled(item.ping) ? formatPing(item.ping) : '—' }}
                </span>
                <small class="bh-m-sub">
                  <template v-if="item.tag">{{ item.tag }} · </template>
                  {{ sampled(item.loss) ? formatLoss(item.loss) : '—' }}
                </small>
              </div>
            </div>
          </RouterLink>
        </div>
      </template>
    </div>
  </section>
</template>
