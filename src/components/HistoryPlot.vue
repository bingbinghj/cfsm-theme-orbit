<script setup>
import { ref, inject, onMounted, onUnmounted, watch, computed } from 'vue'
import { Chart, LineController, LinearScale, LineElement, PointElement, Tooltip, Filler } from 'chart.js'
import { Maximize2, Minimize2, GripVertical, ChevronUp, ChevronDown, EyeOff } from 'lucide-vue-next'
import { t, isDark } from '../utils/config'
import { bytes, capacity, numeric, probeValue } from '../utils/metrics'
Chart.register(LineController, LinearScale, LineElement, PointElement, Tooltip, Filler)

const props = defineProps({
  title: String,
  lines: Array,
  rows: Array,
  unit: String,
  hours: Number,
  badge: String,
  subtitle: String,
  badges: { type: Array, default: () => [] },
  expanded: Boolean,
  editable: Boolean
})
const emit = defineEmits(['toggle-expand', 'move-up', 'move-down', 'hide'])
const canvas = ref()
const hasWallpaper = inject('hasWallpaper')
const hiddenSeries = ref(new Set())
let chart

const colors = computed(() => isDark.value
  ? ['#44e0bb','#7cb6ff','#ffbe7c','#e6a1ff','#ff869b','#83dfe7','#aece7a','#d2c5ff']
  : ['#028571','#1e69bd','#b56909','#a348bd','#ce395f','#097e8b','#548c26','#6250bc']
)

function format(value) {
  if (props.unit === 'B/s') return bytes(value, true)
  if (props.unit === 'MiB') return capacity(value)
  return probeValue(value, props.unit)
}

function toggleSeries(field) {
  const next = new Set(hiddenSeries.value)
  if (next.has(field)) next.delete(field)
  else if (next.size < props.lines.length - 1) next.add(field)
  hiddenSeries.value = next
}

function draw() {
  if (!canvas.value) return
  const text = getComputedStyle(canvas.value).getPropertyValue('--muted')
  const grid = getComputedStyle(canvas.value).getPropertyValue('--line')
  const ctx = canvas.value.getContext('2d')
  const height = canvas.value.parentElement?.clientHeight || 200
  const datasets = props.lines.map(([name, field], i) => {
    const color = colors.value[i % colors.value.length]
    const grad = ctx.createLinearGradient(0, 0, 0, height)
    grad.addColorStop(0, color + (props.lines.length <= 2 ? '2e' : '16'))
    grad.addColorStop(1, color + '00')
    return {
      label: name,
      borderColor: color,
      backgroundColor: grad,
      borderWidth: 1.9,
      pointRadius: props.rows.length === 1 ? 3 : 0,
      pointHoverRadius: 4,
      tension: .18,
      fill: props.lines.length <= 2,
      spanGaps: false,
      hidden: hiddenSeries.value.has(field),
      data: props.rows
        .filter(row => row[field] !== undefined)
        .map(row => ({ x: Number(row.timestamp), y: numeric(row[field]) ? Number(row[field]) : null }))
    }
  })
  const options = {
    animation: false, responsive: true, maintainAspectRatio: false, parsing: false,
    interaction: { mode: 'nearest', axis: 'x', intersect: false },
    scales: {
      x: {
        type: 'linear',
        grid: { display: false },
        ticks: {
          color: text, maxRotation: 0, maxTicksLimit: props.expanded ? 9 : 5,
          callback(value) {
            const date = new Date(value)
            return props.hours > 24
              ? (date.getMonth() + 1) + '/' + date.getDate() + ' ' + date.getHours() + 'h'
              : date.toTimeString().slice(0, 5)
          }
        }
      },
      y: { beginAtZero: true, grid: { color: grid }, ticks: { color: text, maxTicksLimit: 5, callback: format } }
    },
    plugins: {
      tooltip: {
        callbacks: {
          title: items => new Date(items[0].parsed.x).toLocaleString(),
          label: item => item.dataset.label + ' ' + format(item.parsed.y)
        }
      }
    }
  }
  if (!chart) chart = new Chart(canvas.value, { type: 'line', data: { datasets }, options })
  else {
    chart.data.datasets = datasets
    chart.options = options
    chart.update('none')
  }
}

onMounted(draw)
watch([() => props.rows, () => props.lines, () => props.expanded, isDark, hasWallpaper, hiddenSeries], draw, { flush: 'post' })
onUnmounted(() => chart?.destroy())
</script>

<template>
  <article class="plot glass" :class="{ expanded, editing: editable }">
    <div class="plot-top">
      <div class="inline plot-title-wrap">
        <span v-if="editable" class="drag-handle" :title="t('拖动排序','Drag to reorder')"><GripVertical /></span>
        <i class="plot-dot" :style="{ background: colors[0] }" />
        <h3>{{ title }}</h3>
      </div>
      <div class="plot-head-right">
        <div v-if="badge" class="plot-kpi">
          <strong class="plot-value">{{ badge }}</strong>
          <small v-if="subtitle">{{ subtitle }}</small>
        </div>
        <div v-else-if="badges.length" class="plot-badges">
          <span v-for="(item, idx) in badges" :key="idx" class="plot-pill" :class="item.tone ? 'tone-' + item.tone : ''">
            <small v-if="item.label">{{ item.label }}</small>
            <b>{{ item.value }}</b>
          </span>
        </div>
        <div class="plot-tools">
          <template v-if="editable">
            <button type="button" :title="t('前移','Move earlier')" @click="emit('move-up')"><ChevronUp /></button>
            <button type="button" :title="t('后移','Move later')" @click="emit('move-down')"><ChevronDown /></button>
            <button type="button" :title="t('隐藏此项','Hide')" @click="emit('hide')"><EyeOff /></button>
          </template>
          <button type="button" class="expand-btn" :aria-pressed="expanded"
            :title="expanded ? t('还原宽度','Collapse') : t('全宽展开','Expand')"
            @click="emit('toggle-expand')">
            <Minimize2 v-if="expanded" /><Maximize2 v-else />
          </button>
        </div>
      </div>
    </div>
    <div class="legend">
      <button v-for="([label, field, current], i) in lines" :key="field" type="button"
        class="legend-btn" :class="{ muted: hiddenSeries.has(field) }"
        :aria-pressed="!hiddenSeries.has(field)" @click="toggleSeries(field)">
        <i :style="{ background: colors[i % colors.length] }" />{{ label }}
        <b>{{ format(current === undefined ? rows.at(-1)?.[field] : current) }}</b>
      </button>
    </div>
    <div class="chart"><canvas ref="canvas" :aria-label="title" />
      <small v-if="!rows.length">{{ t('暂无历史数据','No history') }}</small>
    </div>
  </article>
</template>
