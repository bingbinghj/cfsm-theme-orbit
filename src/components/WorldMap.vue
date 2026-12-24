<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { Plus, Minus, LocateFixed, Play, Pause } from 'lucide-vue-next'
import coordinates from '../regions.json'
import { isDark, layoutEditing, mapModes, preferences, t } from '../utils/config'
import { regionName } from '../utils/metrics'
import { pageActive } from '../composables/usePageActivity'
import darkAtlas from '../atlas-dark.webp'
import lightAtlas from '../atlas-light.webp'

const props = defineProps({ regions: Object, online: Object, selected: String })
const emit = defineEmits(['select'])
const frame = ref()
const canvas = ref()
const fallback = ref(false)
const failure = ref('')
const flat = computed(() => preferences.map === 'flat' || fallback.value)
const atlas = computed(() => isDark.value ? darkAtlas : lightAtlas)
const markers = ref([])
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
const rotate = ref(!props.selected && !reducedMotion)
const inView = ref(true)
const spinning = computed(() => rotate.value && !flat.value && inView.value)
const zoom = ref(1)
const flatStyle = ref({})
const pointers = new Map()
const rad = Math.PI / 180
const mobileQuery = matchMedia('(max-width: 720px)')
const mobile = ref(mobileQuery.matches)
const onMobileChange = e => { mobile.value = e.matches }
const navReady = ref(false)
const inlineTools = computed(() => mobile.value || layoutEditing.value || !navReady.value)

let width = 0, height = 0, lat = 0, lon = 0
let offsetX = 0, offsetY = 0
let globe, drag, observer, visibilityObserver, animation, disposed, lastFrame, initializing
const visibleLabels = new Set()
const entries = computed(() => Object.keys(props.regions).filter(code => coordinates[code]).sort())
function center() {
  const code = props.selected || [...entries.value].sort((a,b) => props.regions[b] - props.regions[a])[0]
  const [y, x] = coordinates[code] || [26, 110]
  lat = Math.min(55, Math.max(-45, y)) * rad
  lon = x * rad
  offsetX = 0
  offsetY = 0
  draw()
}
function reset() {
  zoom.value = 1
  center()
}
function radius() {
  return Math.min(width * .36, height * .47) * zoom.value
}
function clampPosition(value, limit) {
  return Math.max(-limit, Math.min(limit, value))
}
function draw() {
  if (!width || !height) return
  const r = radius()
  const mapWidth = Math.min(width, height * 2) * zoom.value
  if (flat.value) {
    offsetX = clampPosition(offsetX, Math.max(0, (mapWidth - width) / 2))
    offsetY = clampPosition(offsetY, Math.max(0, (mapWidth / 2 - height) / 2))
    flatStyle.value = {
      width: mapWidth + 'px', height: mapWidth / 2 + 'px',
      left: (width - mapWidth) / 2 + offsetX + 'px', top: (height - mapWidth / 2) / 2 + offsetY + 'px'
    }
  } else {
    globe?.draw(lat, lon, 2 * r / height, preferences.map, !isDark.value, atlas.value)
  }
  const byCode = new Map()
  for (const code of entries.value) {
    const [a,b] = coordinates[code]
    const latitude = a * rad
    const delta = b * rad - lon
    const y = Math.sin(latitude)
    const z = Math.cos(latitude) * Math.cos(delta)
    const depth = flat.value ? 1 : z * Math.cos(lat) + y * Math.sin(lat)
    if (!flat.value && depth < .04) continue
    const left = width/2 + (flat.value ? offsetX + b / 360 * mapWidth : r * Math.cos(latitude) * Math.sin(delta))
    const top = height/2 + (flat.value ? offsetY - a / 360 * mapWidth : -r * (y * Math.cos(lat) - z * Math.sin(lat)))
    if (left < 0 || left > width || top < 0 || top > height) continue
    byCode.set(code, {
      code,
      left,
      top,
      depth,
      edge: !flat.value && depth < .18,
      show: false
    })
  }

  // Stable priority order with wide hysteresis so labels never flicker or re-rasterize per frame
  const priority = [...byCode.values()].sort((a, b) =>
    Number(b.code === props.selected) - Number(a.code === props.selected) ||
    (props.regions[b.code] || 0) - (props.regions[a.code] || 0) ||
    a.code.localeCompare(b.code)
  )
  const placed = []
  const nextVisible = new Set()
  const showLabels = preferences.map === 'globe' && !fallback.value
  for (const point of priority) {
    if (point.code === props.selected) {
      point.show = true
      nextVisible.add(point.code)
      placed.push(point)
      continue
    }
    if (!showLabels) continue
    const wasShown = visibleLabels.has(point.code)
    const minDepth = wasShown ? .22 : .36
    const minX = wasShown ? 66 : 92
    const minY = wasShown ? 22 : 30
    const padX = wasShown ? 38 : 50
    const inBounds = point.top >= 26 && point.top <= height - 10 && point.left >= padX && point.left <= width - padX
    if (inBounds && point.depth >= minDepth &&
        !placed.some(p => Math.abs(point.top - p.top) < minY && Math.abs(point.left - p.left) < minX)) {
      point.show = true
      nextVisible.add(point.code)
      placed.push(point)
    }
  }
  visibleLabels.clear()
  for (const code of nextVisible) visibleLabels.add(code)

  // Fixed DOM order by code keeps GPU compositor layers intact without jitter
  markers.value = [...byCode.values()]
}
function setZoom(value) {
  const next = Math.min(4, Math.max(1, value))
  offsetX *= next / zoom.value
  offsetY *= next / zoom.value
  zoom.value = next
  draw()
}
function wheel(e) {
  if (e.ctrlKey || (e.deltaY > 0 && zoom.value === 1) || (e.deltaY < 0 && zoom.value === 4)) return
  e.preventDefault()
  setZoom(zoom.value * Math.exp(-clampPosition(e.deltaY, 150) * .002))
}
function gesture() {
  const [a,b] = pointers.values()
  if (!a) return null
  return { x: a.x, y: a.y, lat, lon, offsetX, offsetY, zoom: zoom.value,
    distance: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
}
function begin(e) {
  if (e.button !== 0 || e.target.closest('.marker')) return
  if (!flat.value) rotate.value = false
  frame.value.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, e)
  drag = gesture()
}
function end(e) {
  pointers.delete(e.pointerId)
  drag = gesture()
}
function move(e) {
  if (!drag || !pointers.has(e.pointerId)) return
  pointers.set(e.pointerId, e)
  if (drag.distance) return setZoom(drag.zoom * gesture().distance / drag.distance)
  const dx = e.clientX - drag.x
  const dy = e.clientY - drag.y
  if (flat.value) {
    offsetX = drag.offsetX + dx
    offsetY = drag.offsetY + dy
  } else {
    lon = drag.lon - dx / radius()
    lat = clampPosition(drag.lat + dy / radius(), 1.5)
  }
  draw()
}
function tick(now) {
  if (!spinning.value || !pageActive.value) return
  const dt = Math.min(50, Math.max(0, now - lastFrame))
  if (dt > 0) {
    lon += .00009 * dt
    lastFrame = now
    draw()
  }
  animation = requestAnimationFrame(tick)
}
watch([spinning, pageActive], ([value, active]) => {
  cancelAnimationFrame(animation)
  if (value && active) {
    lastFrame = performance.now()
    animation = requestAnimationFrame(tick)
  }
}, { immediate: true })
watch(entries, (codes, old) => {
  if (!old.length && codes.length) center()
  else draw()
})
watch(() => props.selected, code => {
  if (code && flat.value) zoom.value = 1
  if (code) {
    rotate.value = false
    center()
  }
  else draw()
})
watch(isDark, draw)
function resize() {
  width = frame.value.clientWidth
  height = frame.value.clientHeight
  if (width && height) globe?.resize(width, height)
  draw()
}
async function initialize() {
  failure.value = ''
  if (flat.value) {
    draw()
    return
  }
  if (initializing) return
  try {
    if (!globe) {
      initializing = true
      if (!canvas.value.getContext('webgl2', { alpha: true, antialias: true })) {
        fallback.value = true
        draw()
        return
      }
      const module = await import('../utils/globe')
      if (disposed) return
      globe = module.globe(canvas.value)
      resize()
    } else {
      draw()
    }
  } catch {
    fallback.value = true
  } finally { initializing = false }
}
watch(() => preferences.map, (mode, old) => {
  if (mode === 'flat' || old === 'flat') zoom.value = 1
  initialize()
})
watch(fallback, unavailable => {
  if (!unavailable) return
  zoom.value = 1
  draw()
})
onMounted(() => {
  navReady.value = Boolean(document.getElementById('nav-map-tools'))
  mobileQuery.addEventListener('change', onMobileChange)
  observer = new ResizeObserver(resize)
  observer.observe(frame.value)
  if ('IntersectionObserver' in window) {
    visibilityObserver = new IntersectionObserver(items => {
      inView.value = items[0]?.isIntersecting ?? true
    }, { threshold: 0.02 })
    visibilityObserver.observe(frame.value)
  }
  reset()
  initialize()
})
onUnmounted(() => {
  disposed = true
  mobileQuery.removeEventListener('change', onMobileChange)
  cancelAnimationFrame(animation)
  observer.disconnect()
  visibilityObserver?.disconnect()
  globe?.dispose()
})
</script>

<template>
  <section class="world" :aria-label="t('地区分布','Regions')">
    <Teleport to="#nav-map-tools" :disabled="inlineTools">
      <div class="map-tools">
        <div v-if="!fallback" class="segment modes glass" role="group" :aria-label="t('地图样式','Map style')">
          <button v-for="[id,zh,en] in mapModes" :key="id" :aria-pressed="preferences.map === id"
            @click="preferences.map = id">{{ t(zh,en) }}</button>
        </div>
        <div class="segment map-controls glass">
          <button :title="t('放大','Zoom in')" :disabled="zoom >= 4" @click="setZoom(zoom * 1.25)"><Plus /></button>
          <button :title="t('缩小','Zoom out')" :disabled="zoom <= 1" @click="setZoom(zoom / 1.25)"><Minus /></button>
          <button :title="t('复位','Recenter')" @click="reset"><LocateFixed /></button>
          <button v-if="!fallback" :disabled="flat" :title="spinning ? t('暂停','Pause') : t('旋转','Rotate')" :aria-pressed="spinning" @click="rotate = !rotate">
            <component :is="spinning ? Pause : Play" />
          </button>
        </div>
      </div>
    </Teleport>
    <div ref="frame" class="projection" :class="{ flat }" @pointerdown="begin" @pointermove="move"
      @lostpointercapture="end" @wheel="wheel">
      <img v-if="flat" :src="atlas" :style="flatStyle" draggable="false" alt="" @error="failure = t('地图加载失败','Map unavailable')">
      <canvas v-show="!flat" ref="canvas" @webglcontextlost="fallback = true" />
      <button v-for="point in markers" :key="point.code" class="marker"
        :class="{ selected: selected === point.code, offline: !online[point.code], edge: point.edge }"
        :aria-label="regionName(point.code) + ' ' + regions[point.code]"
        :style="{ transform: `translate3d(${(point.left - 10).toFixed(2)}px, ${(point.top - 10).toFixed(2)}px, 0)` }"
        @click="emit('select', point.code)">
        <span :class="{ visible: point.show }">{{ regionName(point.code) }}<b>{{ regions[point.code] }}</b></span>
      </button>
    </div>
    <small v-if="failure" role="alert">{{ failure }}</small>
  </section>
</template>
