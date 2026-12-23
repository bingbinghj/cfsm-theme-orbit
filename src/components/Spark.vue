<script setup>
import { ref, onMounted, watchEffect } from 'vue'
import { numeric } from '../utils/metrics'
const props = defineProps({ points: Array, color: String })
const plot = ref()
let lastSignature = ''
onMounted(() => watchEffect(() => {
  const values = props.points || []
  const signature = props.color + '|' + values.join(',')
  if (signature === lastSignature) return
  lastSignature = signature
  const ctx = plot.value.getContext('2d')
  const valid = values.filter(numeric).map(Number)
  ctx.clearRect(0,0,240,64)
  if (!valid.length) return
  const max = Math.max(...valid), min = Math.min(...valid)
  const fill = ctx.createLinearGradient(0,0,0,64)
  fill.addColorStop(0, props.color + '65')
  fill.addColorStop(1, props.color + '02')
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.strokeStyle = props.color
  ctx.fillStyle = fill
  let start
  values.forEach((value, i) => {
    if (!numeric(value)) return
    const x = 3 + 234 * i / Math.max(1, values.length - 1)
    const y = max === min ? 41 : 53 - 46 * (value - min) / (max - min)
    if (!numeric(values[i-1])) {
      ctx.beginPath()
      ctx.moveTo(x,y)
      start = x
    }
    ctx.lineTo(x,y)
    if (!numeric(values[i+1])) {
      ctx.stroke()
      ctx.lineTo(x,64)
      ctx.lineTo(start,64)
      ctx.fill()
    }
  })
}))
</script>
<template><canvas ref="plot" class="spark" width="240" height="64" aria-hidden="true" /></template>
