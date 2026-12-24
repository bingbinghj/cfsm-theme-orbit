<script setup>
import { ref, computed, provide, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Sun, Moon, SlidersVertical, Settings, X, Check, RefreshCw,
  Monitor, Undo2, Save, ImagePlus, LayoutGrid, List,
  GripVertical, ArrowUpDown, Maximize2, Minimize2, ArrowLeftRight
} from 'lucide-vue-next'
import {
  primary, config, sites, theme, isDark, preferences, layoutEditing,
  loadAppearance, saveLocalAppearance, resetLayoutOrder, syncOverviewFromWidgetOrder,
  mapModes, t, adminURL,
  homeSectionKeys, homeWidgetKeys, detailInfoKeys, detailChartKeys,
  isProbeVisible, toggleProbe, setAllProbes, toggleChartExpanded
} from './utils/config'
import { lineName } from './utils/metrics'
import { configure, jwt } from './utils/http'
import { saveOptions } from './utils/api'
import { activeSites } from './composables/useFeed'
import { usePageActivity } from './composables/usePageActivity'
import { useWallpaper } from './composables/useWallpaper'
import { useDragOrder } from './composables/useDragOrder'

usePageActivity()
const { wallpaperLayer, exposure, error: imageError, loading, processing, file, hasWallpaper, canSave, changeMode, chooseFile } = useWallpaper()
provide('hasWallpaper', hasWallpaper)
const ready = ref(false)
const error = ref('')
const dialog = ref()
const drawerTab = ref('style')
const route = useRoute()
const router = useRouter()
function openAppearance(tab = 'style') {
  drawerTab.value = tab
  feedback.value = ''
  dialog.value?.showModal()
}
provide('openAppearance', openAppearance)
function enterLayoutEditing() {
  dialog.value?.close()
  layoutEditing.value = true
}
watch([ready, () => route.query.appearance], ([loaded, appearance]) => {
  if (!loaded || appearance !== '1') return
  openAppearance('style')
  const query = { ...route.query }
  delete query.appearance
  router.replace({ query })
}, { flush: 'post' })
const saving = ref(false)
const feedback = ref('')
const active = computed(() => activeSites.value.map(i => sites[i]))
const refreshing = computed(() => active.value.some(site => site.busy.value))
const accents = [
  ['mint', '#3dddb5', '薄荷'],
  ['sky', '#57aeff', '晴空'],
  ['amber', '#ffbb68', '琥珀'],
  ['rose', '#ff85a8', '玫瑰']
]
const themeModes = [
  ['light', '浅色', 'Light', Sun],
  ['dark', '深色', 'Dark', Moon],
  ['auto', '跟随系统', 'System', Monitor]
]
const wallpaperModes = [
  ['site', '站点默认', 'Default'],
  ['bing', 'Bing 每日', 'Bing'],
  ['custom', '图片网址', 'URL'],
  ['file', '本地图片', 'Local']
]
const drawerTabs = [
  ['style', '外观', 'Style'],
  ['widgets', '组件与探测', 'Widgets'],
  ['detail', '详情项', 'Details']
]

const homeOrderDrag = useDragOrder(() => preferences.homeOrder)
const widgetOrderDrag = useDragOrder(() => preferences.homeWidgetOrder)
const probeOrderDrag = useDragOrder(() => preferences.probeOrder)
const infoOrderDrag = useDragOrder(() => preferences.detailInfoOrder)
const chartOrderDrag = useDragOrder(() => preferences.detailChartOrder)

function onWidgetDrop(key, event) {
  widgetOrderDrag.onDrop(key, event)
  syncOverviewFromWidgetOrder()
}

const labelFrom = (list, key) => {
  const item = list.find(([id]) => id === key)
  return item ? t(item[1], item[2]) : key
}
const probeItems = computed(() => preferences.probeOrder.map(key => [key, lineName(config, key)]))
function sectionEnabled(key) {
  if (key === 'overview') return preferences.widgets.overviewStats || preferences.widgets.overviewFlows || preferences.map !== 'hidden'
  if (key === 'toolbar') return preferences.widgets.toolbar
  return true
}
function toggleSectionEnabled(key) {
  if (key === 'servers') return
  if (key === 'toolbar') preferences.widgets.toolbar = !preferences.widgets.toolbar
  else if (key === 'overview') {
    const next = !sectionEnabled('overview')
    preferences.widgets.overviewStats = next
    preferences.widgets.overviewFlows = next
    if (next && preferences.map === 'hidden') preferences.map = 'globe'
    if (!next) preferences.map = 'hidden'
  }
}
function toggleWidget(key) {
  preferences.widgets[key] = !preferences.widgets[key]
}
function setFlagGroup(target, mode, coreKeys = []) {
  for (const key of Object.keys(target)) {
    target[key] = mode === 'all' ? true : coreKeys.includes(key)
  }
}
function refresh() {
  if (refreshing.value) return
  for (const site of active.value) site.resume()
}
watch(preferences, () => { feedback.value = '' }, { flush: 'sync' })
function saveBrowser(reset) {
  try {
    saveLocalAppearance(reset)
    feedback.value = reset ? t('已恢复全站默认设置', 'Site defaults restored') : t('已保存到此浏览器', 'Saved in this browser')
  } catch {
    feedback.value = t('浏览器存储不可用', 'Browser storage unavailable')
  }
}
configure(primary).then(() => {
  loadAppearance()
  ready.value = true
}).catch(e => error.value = e.message)

async function save() {
  if (file.value || !canSave.value) return
  saving.value = true
  try {
    await saveOptions()
    feedback.value = t('已保存', 'Saved')
  } catch (e) { feedback.value = e.message }
  finally { saving.value = false }
}
</script>

<template>
  <div ref="wallpaperLayer" aria-hidden="true" :style="{ '--exposure': exposure }"></div>
  <nav class="shell">
    <div id="nav-map-tools" class="nav-map-slot" />
    <div class="actions glass">
      <button :title="isDark ? t('浅色','Light') : t('深色','Dark')" :aria-label="isDark ? t('浅色','Light') : t('深色','Dark')"
        @click="theme = isDark ? 'light' : 'dark'"><Sun v-if="isDark"/><Moon v-else/></button>
      <button class="refresh-btn" :title="t('刷新数据','Refresh data')" :aria-label="t('刷新数据','Refresh data')"
        :aria-busy="refreshing" :disabled="refreshing || !active.length" @click="refresh"><RefreshCw /></button>
      <button :title="t('主题设置','Appearance')" :aria-label="t('主题设置','Appearance')"
        @click="openAppearance('style')"><SlidersVertical /></button>
      <a :title="t('管理后台','Admin')" :aria-label="t('管理后台','Admin')" :href="adminURL()"><Settings /></a>
    </div>
  </nav>
  <main class="shell">
    <template v-for="site in active" :key="site.index">
      <div v-if="site.paused.value || site.state.value === 'failed'" class="notice glass">
        {{ sites.length > 1 ? site.origin : '' }}
        {{ site.paused.value ? t('更新已暂停，是否继续？', 'Updates paused. Resume?') : t('连接已断开', 'Disconnected') }}
        <button @click="site.resume()"><RefreshCw />{{ t('重新连接','Reconnect') }}</button>
      </div>
    </template>
    <p v-if="error" class="notice glass" role="alert">{{ error }}<a href="">{{ t('重试','Retry') }}</a></p>
    <RouterView v-else-if="ready" :key="$route.path + ':' + ($route.query.site || 0)" />
    <p v-else class="empty">{{ t('正在加载…','Loading…') }}</p>
  </main>

  <div v-if="layoutEditing" class="layout-dock glass" role="region" :aria-label="t('拖动排序工具栏','Layout reorder dock')">
    <span class="dock-label"><ArrowUpDown />{{ t('拖动排序','Reorder') }}</span>
    <div class="inline dock-actions">
      <button type="button" class="pill-btn" @click="saveBrowser(false)"><Monitor />{{ t('保存到此浏览器','Save locally') }}</button>
      <button type="button" class="bar-pill" @click="resetLayoutOrder"><Undo2 />{{ t('恢复默认','Reset') }}</button>
      <button type="button" class="pill-btn dock-done" @click="layoutEditing = false"><Check />{{ t('完成','Done') }}</button>
    </div>
    <small v-if="feedback" class="dock-feedback" role="status">{{ feedback }}</small>
  </div>

  <dialog ref="dialog" class="drawer" @click.self="dialog.close()">
    <div class="settings">
      <div class="drawer-head">
        <h2>{{ t('主题设置','Appearance') }}</h2>
        <div class="inline">
          <button :title="t('恢复全站默认','Restore defaults')" :aria-label="t('恢复全站默认','Restore defaults')"
            :disabled="processing" @click="saveBrowser(true)"><Undo2 /></button>
          <button :title="t('关闭','Close')" :aria-label="t('关闭','Close')" @click="dialog.close()"><X /></button>
        </div>
      </div>
      <div class="drawer-tabs">
        <div class="segmented grid-3" role="tablist" :aria-label="t('设置分类','Settings sections')">
          <button v-for="[id, zh, en] in drawerTabs" :key="id" role="tab"
            :aria-selected="drawerTab === id" :aria-pressed="drawerTab === id" @click="drawerTab = id">
            {{ t(zh, en) }}
          </button>
        </div>
      </div>
      <div class="drawer-body">
        <template v-if="drawerTab === 'style'">
          <section class="settings-section">
            <h3 class="section-title">{{ t('主题模式','Theme') }}</h3>
            <div class="option-cards three" role="group" :aria-label="t('主题模式','Theme')">
              <button v-for="[id, zh, en, icon] in themeModes" :key="id" class="choice-card"
                :aria-pressed="theme === id" @click="theme = id">
                <component :is="icon" />
                <span>{{ t(zh, en) }}</span>
              </button>
            </div>
          </section>
          <section class="settings-section">
            <h3 class="section-title">{{ t('强调色','Accent') }}</h3>
            <div class="color-grid" role="group" :aria-label="t('强调色','Accent')">
              <button v-for="[id, color, label] in accents" :key="id" class="swatch-card"
                :aria-pressed="preferences.accent === id" :title="t(label, id)" @click="preferences.accent = id">
                <span class="swatch-dot" :style="{ background: color }">
                  <Check v-if="preferences.accent === id" />
                </span>
                <small>{{ t(label, id) }}</small>
              </button>
            </div>
          </section>
          <section class="settings-section">
            <h3 class="section-title">{{ t('壁纸与玻璃','Wallpaper & Glass') }}</h3>
            <div class="segmented" role="group" :aria-label="t('壁纸','Wallpaper')">
              <button v-for="[id, zh, en] in wallpaperModes" :key="id" :aria-pressed="preferences.wallpaper === id"
                :disabled="processing" @click="changeMode(id)">{{ t(zh, en) }}</button>
            </div>
            <div class="settings-panel">
              <input v-if="preferences.wallpaper === 'custom'" type="url" :aria-label="t('图片地址','Image URL')"
                placeholder="https://…" v-model.trim="preferences.image" autocomplete="off" spellcheck="false">
              <label class="file-picker" v-if="file">
                <ImagePlus />{{ preferences.image ? t('更换图片','Replace image') : t('选择图片','Choose image') }}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" :disabled="processing" @change="chooseFile">
              </label>
              <small v-if="imageError" role="alert">{{ imageError }}</small>
              <small v-else-if="processing || loading" role="status">{{ t('正在加载壁纸…','Loading wallpaper…') }}</small>
              <label class="slider-field" v-if="hasWallpaper || preferences.wallpaper !== 'site'">
                <span class="row"><span>{{ t('壁纸遮罩','Overlay') }}</span><output>{{ preferences.shade }}%</output></span>
                <input type="range" min="68" max="90" v-model.number="preferences.shade">
              </label>
              <label class="slider-field">
                <span class="row"><span>{{ t('玻璃模糊','Glass blur') }}</span><output>{{ preferences.blur }} px</output></span>
                <input type="range" min="0" max="40" v-model.number="preferences.blur">
              </label>
              <label class="slider-field">
                <span class="row"><span>{{ t('面板不透明度','Opacity') }}</span><output>{{ preferences.opacity }}%</output></span>
                <input type="range" min="30" max="90" v-model.number="preferences.opacity">
              </label>
            </div>
          </section>
          <section class="settings-section">
            <h3 class="section-title">{{ t('节点分布','Map') }}</h3>
            <div class="segmented grid-3" role="group" :aria-label="t('节点分布','Map')">
              <button v-for="[id, zh, en] in mapModes" :key="id" :aria-pressed="preferences.map === id"
                @click="preferences.map = id">{{ t(zh, en) }}</button>
              <button :aria-pressed="preferences.map === 'hidden'" @click="preferences.map = 'hidden'">{{ t('隐藏','Hidden') }}</button>
            </div>
          </section>
          <section class="settings-section">
            <h3 class="section-title">{{ t('节点布局','Layout') }}</h3>
            <div class="option-cards two" role="group" :aria-label="t('节点布局','Layout')">
              <button class="choice-card" :aria-pressed="preferences.layout === 'grid'" @click="preferences.layout = 'grid'">
                <LayoutGrid /><span>{{ t('卡片','Cards') }}</span>
              </button>
              <button class="choice-card" :aria-pressed="preferences.layout === 'list'" @click="preferences.layout = 'list'">
                <List /><span>{{ t('列表','List') }}</span>
              </button>
            </div>
          </section>
          <section class="settings-section">
            <div class="row">
              <h3 class="section-title">{{ t('标题','Title') }}</h3>
              <button v-if="preferences.title" class="link-btn" type="button" @click="preferences.title = ''">{{ t('清空','Clear') }}</button>
            </div>
            <input type="text" :aria-label="t('标题','Title')"
              :placeholder="t('留空仅显示图标','Leave empty for icon only')"
              v-model.trim="preferences.title" autocomplete="off">
          </section>
          <section class="settings-section">
            <div class="row">
              <h3 class="section-title">{{ t('图标','Icon') }}</h3>
              <button v-if="preferences.favicon" class="link-btn" type="button" @click="preferences.favicon = ''">{{ t('恢复默认','Default') }}</button>
            </div>
            <input type="url" :aria-label="t('图标','Icon')"
              placeholder="https://…"
              v-model.trim="preferences.favicon" autocomplete="off" spellcheck="false">
          </section>
        </template>

        <template v-else-if="drawerTab === 'widgets'">
          <button type="button" class="launch-reorder" @click="enterLayoutEditing">
            <ArrowUpDown /><span>{{ t('页面拖动排序','Drag on page') }}</span>
          </button>

          <section class="settings-section">
            <div class="row">
              <h3 class="section-title">{{ t('首页板块','Home Sections') }}</h3>
              <button class="link-btn" type="button" @click="resetLayoutOrder">{{ t('恢复顺序','Reset') }}</button>
            </div>
            <div class="drag-list" role="list" :aria-label="t('首页板块顺序','Home section order')">
              <div v-for="key in preferences.homeOrder" :key="key" class="drag-row" role="listitem"
                :class="{ dragging: homeOrderDrag.dragging.value === key, 'is-drag-over': homeOrderDrag.over.value === key }"
                draggable="true"
                @dragstart="homeOrderDrag.onDragStart(key, $event)"
                @dragover="homeOrderDrag.onDragOver(key, $event)"
                @drop="homeOrderDrag.onDrop(key, $event)"
                @dragend="homeOrderDrag.onDragEnd">
                <span class="inline drag-row-main">
                  <GripVertical class="row-grip" />
                  <span>{{ labelFrom(homeSectionKeys, key) }}</span>
                </span>
                <div class="inline">
                  <button v-if="key === 'overview' && preferences.map !== 'hidden'" type="button" class="mini-icon-btn"
                    :title="t('切换地图左右位置','Swap map side')"
                    @click="preferences.mapSide = preferences.mapSide === 'left' ? 'right' : 'left'">
                    <ArrowLeftRight />
                  </button>
                  <button v-if="key !== 'servers'" type="button" role="switch" class="switch"
                    :aria-checked="sectionEnabled(key)" @click="toggleSectionEnabled(key)" />
                </div>
              </div>
            </div>
          </section>

          <section class="settings-section">
            <div class="row">
              <h3 class="section-title">{{ t('首页控件','Home Widgets') }}</h3>
              <button class="link-btn" type="button" @click="setFlagGroup(preferences.widgets, 'all')">{{ t('全部开启','Enable all') }}</button>
            </div>
            <div class="drag-list compact-list" role="group" :aria-label="t('首页子控件开关','Home sub-widgets')">
              <div v-for="key in preferences.homeWidgetOrder" :key="key" class="drag-row"
                :class="{ dragging: widgetOrderDrag.dragging.value === key, 'is-drag-over': widgetOrderDrag.over.value === key, disabled: !preferences.widgets[key] }"
                draggable="true"
                @dragstart="widgetOrderDrag.onDragStart(key, $event)"
                @dragover="widgetOrderDrag.onDragOver(key, $event)"
                @drop="onWidgetDrop(key, $event)"
                @dragend="widgetOrderDrag.onDragEnd">
                <span class="inline drag-row-main">
                  <GripVertical class="row-grip" />
                  <span>{{ labelFrom(homeWidgetKeys, key) }}</span>
                </span>
                <button type="button" role="switch" class="switch" :aria-checked="preferences.widgets[key]" @click="toggleWidget(key)" />
              </div>
            </div>
          </section>

          <section class="settings-section">
            <div class="row">
              <h3 class="section-title">{{ t('探测节点','Probe Nodes') }}</h3>
              <button class="link-btn" type="button" @click="setAllProbes">{{ t('全部显示','Show all') }}</button>
            </div>
            <div class="drag-list compact-list" role="group" :aria-label="t('探测节点显示','Visible probe nodes')">
              <div v-for="[key, name] in probeItems" :key="key" class="drag-row"
                :class="{ dragging: probeOrderDrag.dragging.value === key, 'is-drag-over': probeOrderDrag.over.value === key, disabled: !isProbeVisible(key) }"
                draggable="true"
                @dragstart="probeOrderDrag.onDragStart(key, $event)"
                @dragover="probeOrderDrag.onDragOver(key, $event)"
                @drop="probeOrderDrag.onDrop(key, $event)"
                @dragend="probeOrderDrag.onDragEnd">
                <span class="inline drag-row-main">
                  <GripVertical class="row-grip" />
                  <span>{{ name }}</span>
                </span>
                <button type="button" role="switch" class="switch" :aria-checked="isProbeVisible(key)" @click="toggleProbe(key)" />
              </div>
            </div>
          </section>
        </template>

        <template v-else>
          <button type="button" class="launch-reorder" @click="enterLayoutEditing">
            <ArrowUpDown /><span>{{ t('页面拖动排序','Drag on page') }}</span>
          </button>

          <section class="settings-section">
            <div class="row">
              <h3 class="section-title">{{ t('基础信息','Server Info') }}</h3>
              <div class="inline">
                <button class="link-btn" type="button" @click="setFlagGroup(preferences.detailInfo, 'all')">{{ t('全选','All') }}</button>
                <button class="link-btn" type="button" @click="setFlagGroup(preferences.detailInfo, 'core', ['uptime','os','cpu','memory_disk','load','live_speed'])">{{ t('精简','Compact') }}</button>
              </div>
            </div>
            <div class="drag-list compact-list" role="group" :aria-label="t('探针详情基础信息','Server info fields')">
              <div v-for="key in preferences.detailInfoOrder" :key="key" class="drag-row"
                :class="{ dragging: infoOrderDrag.dragging.value === key, 'is-drag-over': infoOrderDrag.over.value === key, disabled: !preferences.detailInfo[key] }"
                draggable="true"
                @dragstart="infoOrderDrag.onDragStart(key, $event)"
                @dragover="infoOrderDrag.onDragOver(key, $event)"
                @drop="infoOrderDrag.onDrop(key, $event)"
                @dragend="infoOrderDrag.onDragEnd">
                <span class="inline drag-row-main">
                  <GripVertical class="row-grip" />
                  <span>{{ labelFrom(detailInfoKeys, key) }}</span>
                </span>
                <button type="button" role="switch" class="switch" :aria-checked="preferences.detailInfo[key]"
                  @click="preferences.detailInfo[key] = !preferences.detailInfo[key]" />
              </div>
            </div>
          </section>

          <section class="settings-section">
            <div class="row">
              <h3 class="section-title">{{ t('监控图表','Charts') }}</h3>
              <div class="inline">
                <button class="link-btn" type="button" @click="setFlagGroup(preferences.detailCharts, 'all')">{{ t('全选','All') }}</button>
                <button class="link-btn" type="button" @click="setFlagGroup(preferences.detailCharts, 'core', ['cpu','memory','network','load','ping','loss'])">{{ t('核心','Core') }}</button>
              </div>
            </div>
            <div class="drag-list compact-list" role="group" :aria-label="t('探针详情监控图表','Monitoring charts')">
              <div v-for="key in preferences.detailChartOrder" :key="key" class="drag-row"
                :class="{ dragging: chartOrderDrag.dragging.value === key, 'is-drag-over': chartOrderDrag.over.value === key, disabled: !preferences.detailCharts[key] }"
                draggable="true"
                @dragstart="chartOrderDrag.onDragStart(key, $event)"
                @dragover="chartOrderDrag.onDragOver(key, $event)"
                @drop="chartOrderDrag.onDrop(key, $event)"
                @dragend="chartOrderDrag.onDragEnd">
                <span class="inline drag-row-main">
                  <GripVertical class="row-grip" />
                  <span>{{ labelFrom(detailChartKeys, key) }}</span>
                </span>
                <div class="inline">
                  <button type="button" class="mini-icon-btn"
                    :aria-pressed="preferences.expandedCharts.includes(key)"
                    :title="preferences.expandedCharts.includes(key) ? t('双列显示','Half width') : t('全宽展开','Full width')"
                    @click="toggleChartExpanded(key)">
                    <Minimize2 v-if="preferences.expandedCharts.includes(key)" /><Maximize2 v-else />
                  </button>
                  <button type="button" role="switch" class="switch" :aria-checked="preferences.detailCharts[key]"
                    @click="preferences.detailCharts[key] = !preferences.detailCharts[key]" />
                </div>
              </div>
            </div>
          </section>
        </template>
      </div>
      <div class="settings-actions">
        <button class="save" @click="saveBrowser(false)" :disabled="!canSave"><Monitor />{{ t('保存到此浏览器','Save locally') }}</button>
        <button class="restore" @click="saveBrowser(true)" :disabled="processing"><Undo2 />{{ t('使用全站默认','Use site defaults') }}</button>
        <small v-if="file">{{ t('本地图片仅存当前浏览器','Saved in this browser only') }}</small>
        <button v-else-if="config.authorization && jwt()" class="save primary-save" @click="save" :disabled="saving || !canSave"><Save />{{ t('保存全站默认','Save site default') }}</button>
        <a v-else :href="adminURL()">{{ t('登录后台保存全站设置','Sign in to save site defaults') }}</a>
        <span v-if="feedback" role="status">{{ feedback }}</span>
      </div>
    </div>
  </dialog>
</template>
