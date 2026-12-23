import { defineConfig, loadEnv } from 'vite'
import { readFileSync } from 'node:fs'
import vue from '@vitejs/plugin-vue'

function origins(value) {
  return (value || '').split(/[,\s]+/).filter(Boolean).map(entry => {
    const url = new URL(entry)
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid origin')
    return url.origin
  })
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env }
  const bases = origins(env.API_BASE)
  const api = [...bases, ...origins(env.CSP_API)]
  const connect = [...api, ...api.map(value => value.replace(/^http/, 'ws'))].join(' ')
  const assets = [...bases, ...origins(env.CSP_STATIC)]
  const image = env.BACKGROUND_IMAGE?.trim()
  if (image) assets.push(...origins(image))
  const hosts = [...new Set(assets)].join(' ')
  const turnstile = 'https://challenges.cloudflare.com'
  const csp = [
    "default-src 'self'", "object-src 'none'", "base-uri 'self'",
    "connect-src 'self' " + turnstile + ' ' + connect,
    "img-src 'self' https: data: blob: " + hosts,
    "font-src 'self' data: " + hosts,
    "style-src 'self' 'unsafe-inline' " + hosts,
    "script-src 'self' 'unsafe-inline' " + turnstile + ' ' + hosts,
    'frame-src ' + turnstile
  ].join('; ')
  return {
    base: './',
    plugins: [vue(), {
      name: 'orbit-settings',
      generateBundle() {
        const files = ['vue/LICENSE', 'vue-router/LICENSE', 'lucide-vue-next/LICENSE',
          'three/LICENSE', 'chart.js/LICENSE.md', '@kurkle/color/LICENSE', '@fontsource-variable/inter/LICENSE']
        const notices = files.map(file => file + '\n' + readFileSync('node_modules/' + file, 'utf8'))
        notices.push('Earth texture: https://github.com/vasturiano/three-globe/blob/master/example/img/earth-night.jpg')
        notices.push('Atlas, land points and relief adapted from https://github.com/arimrs/monitor-theme-hello-world (Natural Earth 1:50m and NASA Blue Marble)\n' + readFileSync('src/map-license.txt', 'utf8'))
        notices.push('Reference locations: https://github.com/google/dspl/blob/master/samples/google/canonical/countries.csv')
        notices.push('Default favicon: https://github.com/huilang-me/CF-Server-Monitor/blob/main/public/favicon.png')
        this.emitFile({ type: 'asset', fileName: 'assets/notices.txt', source: notices.join('\n\n') })
      },
      transformIndexHtml(html) {
        let head = '<meta name="apiBase" content="' + escapeHtml(bases.join(',')) + '">'
        if (mode === 'production') head += '\n    <meta http-equiv="Content-Security-Policy" content="' + escapeHtml(csp) + '">'
        if (image) head += '\n    <style>body{background-image:url("' + new URL(image).href.replaceAll('<', '%3C') + '")}</style>'
        return html.replace('<meta name="apiBase" content="">', () => head)
      }
    }]
  }
})
