import { ref } from 'vue'

export function moveItem(list, fromKey, toKey) {
  const from = list.indexOf(fromKey)
  const to = list.indexOf(toKey)
  if (from < 0 || to < 0 || from === to) return false
  const [item] = list.splice(from, 1)
  list.splice(to, 0, item)
  return true
}

export function stepItem(list, key, delta) {
  const index = list.indexOf(key)
  const next = index + delta
  if (index < 0 || next < 0 || next >= list.length) return false
  const [item] = list.splice(index, 1)
  list.splice(next, 0, item)
  return true
}

export function useDragOrder(getList) {
  const dragging = ref(null)
  const over = ref(null)

  function onDragStart(key, event) {
    dragging.value = key
    over.value = null
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', String(key))
    }
  }

  function onDragOver(key, event) {
    if (!dragging.value) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
    over.value = dragging.value === key ? null : key
  }

  function onDrop(key, event) {
    event.preventDefault()
    const source = dragging.value || event.dataTransfer?.getData('text/plain')
    if (source && source !== key) {
      moveItem(getList(), source, key)
    }
    dragging.value = null
    over.value = null
  }

  function onDragEnd() {
    dragging.value = null
    over.value = null
  }

  function step(key, delta) {
    stepItem(getList(), key, delta)
  }

  return { dragging, over, onDragStart, onDragOver, onDrop, onDragEnd, step }
}
