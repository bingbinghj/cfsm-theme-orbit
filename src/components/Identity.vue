<script setup>
import { Globe } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import { sites, t } from '../utils/config'
import { regionName } from '../utils/metrics'
const props = defineProps({ server: Object })
const failed = ref(false)
const origin = computed(() => sites[props.server.siteIndex].origin)
const icon = computed(() => {
  const os = props.server.os?.toLowerCase() || ''
  if (os.includes('alpine')) return 'os-alpine.webp'
  const name = ['ubuntu','debian','centos','windows','rocky','fedora','macos','arch','alma','gentoo','nix'].find(id => os.includes(id))
  return 'os-' + (name || 'unknown') + '.svg'
})
</script>
<template>
  <div class="identity">
    <img class="flag" v-if="!failed && /^[a-z]{2}$/i.test(server.region)" :src="origin + '/flags/' + server.region.toLowerCase() + '.svg'"
      :alt="server.region" :title="regionName(server.region)" @error="failed = true">
    <Globe v-else />
    <div class="machine">
      <strong :title="server.name">{{ server.name }}</strong>
      <small>
        <img v-if="server.os" :src="origin + '/os-icons/' + icon" alt="">
        {{ server.os || server.arch || '–' }}
        <template v-if="server.cpu_cores"> · {{ server.cpu_cores }} {{ t('核', 'CPU') }}</template>
      </small>
    </div>
    <span class="status" :class="{ live: server.online }"><i />{{ server.online ? t('在线','Online') : t('离线','Offline') }}</span>
  </div>
</template>
