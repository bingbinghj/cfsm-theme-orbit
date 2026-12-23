import { onMounted, onUnmounted, ref, watch } from 'vue'
import { pageActive } from './usePageActivity'
import { subscribe } from '../utils/api'
import { samples } from '../utils/metrics'

export const activeSites = ref([])
export function useFeed(site, { load, apply, single = false }) {
  const error = ref('')
  const loading = ref(true)
  let stop, flushTimer, generation = 0
  let subscribed = []
  let pending = []
  function receive(updates) {
    samples(updates, (id, patch) => pending.push({ id, patch }))
    if (!flushTimer) {
      flushTimer = setTimeout(() => {
        flushTimer = null
        apply(pending)
        pending = []
      }, single ? 400 : 1000)
    }
  }
  function close() {
    generation++
    site.busy.value = false
    stop?.()
    stop = null
    subscribed = []
    clearTimeout(flushTimer)
    flushTimer = null
    pending = []
  }
  async function start(refresh = false, manual = false) {
    if (site.busy.value || !pageActive.value) return
    const current = ++generation
    site.busy.value = true
    error.value = ''
    try {
      const ids = await load(refresh, manual)
      if (current !== generation) return
      if (stop && site.state.value === 'live' && ids.length === subscribed.length &&
          ids.every((id, index) => id === subscribed[index])) return
      stop?.()
      stop = null
      subscribed = []
      if (!ids.length) site.state.value = 'empty'
      if (pageActive.value && !site.paused.value && ids.length) {
        const stops = []
        stop = () => stops.forEach(disconnect => disconnect())
        subscribed = ids
        for (let i = 0; i < ids.length; i += 500) {
          stops.push(subscribe(site, ids.slice(i, i + 500), single, receive))
        }
      }
    } catch (e) {
      if (current === generation) {
        error.value = e.message
        if (!stop) site.state.value = 'error'
      }
    } finally {
      if (current === generation) {
        loading.value = false
        site.busy.value = false
      }
    }
  }
  watch(pageActive, active => {
    if (!active) close()
    else if (!site.paused.value && !['failed','error'].includes(site.state.value)) start(!loading.value)
  }, { flush: 'sync' })
  function resume() {
    site.paused.value = false
    return start(true, true)
  }
  onMounted(() => {
    site.resume = resume
    activeSites.value.push(site.index)
    if (pageActive.value) start()
  })
  onUnmounted(() => {
    close()
    activeSites.value = activeSites.value.filter(index => index !== site.index)
    site.resume = null
  })
  return { loading, error, resume }
}
