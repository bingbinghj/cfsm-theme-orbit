<script setup>
import { computed, inject, onUnmounted, ref } from 'vue'
import { Route, ArrowUpRight, Globe, HelpCircle, SlidersVertical, ExternalLink } from 'lucide-vue-next'
import { adminURL, isDark, orderedProbes, sites, t } from '../utils/config'
import { lineName, numeric, regionName, sampled } from '../utils/metrics'
import { backhaulRow, carriers, defaultProbeTargets, formatLoss, formatPing, latencyTone } from '../utils/backhaul'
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
const activeCarriers = computed(() => orderedProbes().filter(key => carriers.includes(key)))
const hasExtras = computed(() => rows.value.some(row => row.extras.length > 0))
const carrierHeaders = computed(() => {
  const config = sites[0]?.config || {}
  return activeCarriers.value.map(key => [key, lineName(config, key) + t('回程', '')])
})
const sparkColors = computed(() => isDark.value
  ? { ct: '#50e5b5', cu: '#7cbbff', cm: '#ffc078' }
  : { ct: '#00816a', cu: '#256dc0', cm: '#b66609' }
)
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
          <strong>{{ t('探测目标地址来源', 'Probe targets') }}</strong>
          <p>{{ t('CF-Server-Monitor 支持最多 8 个延迟探测节点（三网 + BGP + 自定义节点 1–4）。出于隐私保护，公开接口仅返回名称与实测值；可在后台修改全局或单机目标：', 'CFSM supports up to 8 latency probe nodes (CT/CU/CM/BGP + Node 1–4). Public API only exposes names and metrics; edit targets in Admin:') }}</p>
          <div class="bh-targets">
            <span v-for="[name, host] in targetSummary" :key="host" class="bh-target-pill">
              <b>{{ name }}</b><code>{{ host }}</code>
            </span>
          </div>
        </div>
        <div>
          <strong>{{ t('如何自定义配置', 'How to configure') }}</strong>
          <p>{{ t('1. 前往「管理后台 → 设置 → 延迟探测节点」自定义各节点名称和 host[:port] 地址（单机可在编辑节点中覆盖）。', '1. Open Admin → Settings → Ping Nodes to set node names and host[:port] targets (or override per server).') }}</p>
          <p>{{ t('2. 在节点「标签」中填写如 CT:CN2 GIA,CU:9929,CM:CMIN2 可自动显示线路徽章。', '2. Add tags like CT:CN2 GIA,CU:9929,CM:CMIN2 on a server to show route badges.') }}</p>
          <div class="inline bh-help-actions">
            <a class="pill-btn" :href="adminURL()"><ExternalLink />{{ t('去后台配置节点', 'Configure in Admin') }}</a>
            <button v-if="openAppearance" class="pill-btn" type="button" @click="openAppearance('widgets')"><SlidersVertical />{{ t('选择显示哪些探测节点', 'Filter probe nodes') }}</button>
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
                <th v-for="[key, title] in carrierHeaders" :key="key">{{ title }}</th>
                <th v-if="hasExtras">{{ t('BGP / 扩展探测节点', 'BGP & Extra Nodes') }}</th>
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
                <td v-for="(item, idx) in row.domestic" :key="activeCarriers[idx]">
                  <div v-if="item" class="bh-cell">
                    <div class="bh-cell-top">
                      <span v-if="item.tag" class="chip tone-route">{{ item.tag }}</span>
                      <span class="chip" :class="'tone-' + latencyTone(item.ping, item.loss)">
                        {{ sampled(item.ping) ? formatPing(item.ping) : '—' }}
                      </span>
                      <small v-if="sampled(item.loss)" class="bh-loss" :class="{ high: numeric(item.loss) && Number(item.loss) >= 2 }">
                        {{ t('丢包', 'Loss') }} {{ formatLoss(item.loss) }}
                      </small>
                    </div>
                    <Spark v-if="item.series.length > 1" class="bh-spark" :points="item.series" :color="sparkColors[item.key]" />
                  </div>
                  <span v-else class="bh-dash">—</span>
                </td>
                <td v-if="hasExtras">
                  <div v-if="row.extras.length" class="bh-extras">
                    <div v-for="extra in row.extras" :key="extra.key" class="bh-extra-item"
                      :title="extra.label + ' · ' + (sampled(extra.ping) ? formatPing(extra.ping) : '—') + ' / ' + (sampled(extra.loss) ? formatLoss(extra.loss) : '—')">
                      <small>{{ extra.label }}</small>
                      <span class="chip" :class="'tone-' + latencyTone(extra.ping, extra.loss)">
                        {{ sampled(extra.ping) ? formatPing(extra.ping) : formatLoss(extra.loss) }}
                      </span>
                      <small v-if="sampled(extra.loss) && numeric(extra.loss) && Number(extra.loss) > 0" class="bh-loss high">
                        {{ formatLoss(extra.loss) }}
                      </small>
                    </div>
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
