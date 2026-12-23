import { ref, onMounted, onUnmounted } from 'vue'

export const pageActive = ref(!document.hidden)

export function usePageActivity() {
  let checkTimer, frame, suspendTimer
  function clearCheck() {
    clearTimeout(checkTimer)
    clearTimeout(suspendTimer)
    cancelAnimationFrame(frame)
  }
  function suspend() {
    clearCheck()
    pageActive.value = false
  }
  function sync() {
    clearCheck()
    pageActive.value = !document.hidden
  }
  function checkRendering() {
    clearCheck()
    if (document.hidden) return suspend()
    // A minimized window can lose focus before the visibility event arrives.
    // A visible second monitor keeps painting, so leave that subscription running.
    checkTimer = setTimeout(() => {
      if (document.hasFocus()) return
      frame = requestAnimationFrame(sync)
      suspendTimer = setTimeout(() => { pageActive.value = false }, 850)
    }, 300)
  }
  onMounted(() => {
    sync()
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pagehide', suspend)
    window.addEventListener('pageshow', sync)
    window.addEventListener('blur', checkRendering)
    window.addEventListener('focus', sync)
  })
  onUnmounted(() => {
    clearCheck()
    document.removeEventListener('visibilitychange', sync)
    window.removeEventListener('pagehide', suspend)
    window.removeEventListener('pageshow', sync)
    window.removeEventListener('blur', checkRendering)
    window.removeEventListener('focus', sync)
  })
}
