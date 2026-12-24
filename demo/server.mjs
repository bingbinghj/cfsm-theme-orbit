import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { WebSocketServer } from 'ws'

const locations = [
  ['HK','香港 · 九龙','亚洲','Ubuntu 24.04',4,'CT:CN2 GIA,CU:9929,CM:CMIN2','¥','35','month','1','1',2048],
  ['JP','日本 · 东京','亚洲','Debian 12',8,'CT:CN2 GT,CU:9929,CM:CMI','$','6.9','month','1','1',1024],
  ['SG','新加坡 · 裕廊','亚洲','Ubuntu 22.04',2,'CT:163,CU:4837,CM:CMI','$','49.9','year','1','0',1024],
  ['US','美国 · 洛杉矶','美洲','Debian 12',8,'CT:CN2 GIA,CU:4837','$','29.9','quarter','1','1',2048],
  ['DE','德国 · 法兰克福','欧洲','Rocky Linux 9',4,'CU:9929,CM:CMIN2','€','4.5','month','0','1',0],
  ['GB','英国 · 伦敦','欧洲','Ubuntu 24.04',2,'CT:163,CU:4837','£','3.8','month','1','0',1024],
  ['AU','澳大利亚 · 悉尼','大洋洲','Debian 12',4,'','$','8.5','month','1','1',1024],
  ['KR','韩国 · 首尔','亚洲','Ubuntu 24.04',4,'CT:CN2,CM:CMI','¥','42','month','1','1',2048],
  ['FR','法国 · 巴黎','欧洲','Debian 12',2,'','€','0','month','1','0',1024],
  ['CA','加拿大 · 多伦多','美洲','Ubuntu 22.04',8,'','$','55','year','1','1',2048],
  ['IN','印度 · 孟买','亚洲','Debian 12',4,'','$','5','month','1','0',1024],
  ['MO','澳门 · 氹仔','亚洲','Debian 12',2,'CT:CN2 GIA,CM:CMI','MOP$','68','month','1','1',0]
]
const sequence = length => Array.from({ length }, (_, i) => i)
function metrics(i, timestamp) {
  const wave = Math.sin(timestamp / 23000 + i) * 4 + 1.8 * Math.cos(timestamp / 4100)
  const l1 = Math.max(0.05, +(0.32 + i * 0.17 + wave * 0.06).toFixed(2))
  const l5 = Math.max(0.05, +(l1 * 0.88 + 0.08).toFixed(2))
  const l15 = Math.max(0.05, +(l1 * 0.76 + 0.14).toFixed(2))
  const readBps = Math.max(500, Math.round(8700 + i * 1600 + wave * 480))
  const writeBps = Math.max(500, Math.round(12000 + i * 2100 + wave * 1710))
  return {
    timestamp, last_updated: timestamp, cpu: 14 + (i * 31) % 76 + wave,
    load_avg: `${l1} ${l5} ${l15}`,
    ram_total: 8192, ram_used: 2354 + (1388 * i) % 4800 + wave * 58,
    swap_total: 2048, swap_used: Math.round(180 + (i * 97) % 620),
    disk_used: 16896 + (i * 21783) % 63122, disk_total: 102400,
    disk: {
      read_bps: readBps, write_bps: writeBps,
      read_iops: Math.max(5, Math.round(28 + i * 9 + wave * 3)),
      write_iops: Math.max(8, Math.round(44 + i * 11 + wave * 4)),
      await_ms: +(0.8 + i * 0.22 + Math.abs(wave) * 0.14).toFixed(1),
      util: +(3.2 + i * 1.4 + Math.abs(wave) * 0.9).toFixed(1)
    },
    disk_read_bps: readBps, disk_write_bps: writeBps,
    disk_read_iops: Math.max(5, Math.round(28 + i * 9 + wave * 3)),
    disk_write_iops: Math.max(8, Math.round(44 + i * 11 + wave * 4)),
    disk_await_ms: +(0.8 + i * 0.22 + Math.abs(wave) * 0.14).toFixed(1),
    disk_util: +(3.2 + i * 1.4 + Math.abs(wave) * 0.9).toFixed(1),
    net_out_speed: (i + 1) * 529536 + wave * 41773, net_in_speed: 548000 + i * 328448 + wave * 82021,
    processes: 75 + i * 21, tcp_conn: Math.round(44 + i + wave * 6), udp_conn: 10 + i,
    ping_ct: Math.round(31 + i * 9 + wave), ping_cu: Math.round(26 + i * 8 - wave),
    ping_cm: Math.round(42 + i * 7 + wave * .52), ping_bd: Math.round(24 + i * 6 + wave * .4),
    ping_node_1: Math.round(18 + i * 8 + wave * .5), ping_node_2: Math.round(92 + i * 11 - wave * .6),
    loss_ct: 0, loss_cu: 0, loss_cm: Math.max(0, Math.round(wave - 3)), loss_bd: 0,
    loss_node_1: 0, loss_node_2: i === 5 ? 2 : 0,
    gpu_info: i === 0 ? JSON.stringify([{
      id: '0', name: 'NVIDIA L4', info: +(42 + wave * 4).toFixed(1),
      mem_used: Math.round(6240 + wave * 180), mem_total: 24576,
      sm_clock: Math.round(1530 + wave * 35), power: +(48.5 + wave * 2.6).toFixed(1)
    }]) : '[]'
  }
}
function node(i) {
  const [region,name,server_group,os,cpu_cores,tags,currency,price,billing_cycle,ip_v4,ip_v6,traffic_limit] = locations[i]
  const now = Date.now() - (i === 8 ? 540000 : 0)
  const expire = new Date(Date.now() + (i === 2 ? 9 : 25 + i * 31) * 86400000).toISOString().slice(0, 10)
  const points = sequence(20).map(j => ({
    ts: now - (19-j) * 360000,
    ct: 28 + 10*i + Math.round(Math.sin(j*1.8+i)*4+Math.sin(j*7)*6),
    cu: 42 + i * 10 + Math.round(Math.cos(j*2.1)*8+Math.sin(j*.45+i)*4),
    cm: 37 + i*8 + Math.round(Math.cos(j*1.67+i)*5 + Math.sin(j*.9)*7),
    bd: 22 + i*6 + Math.round(Math.sin(j*1.4+i)*3),
    node_1: 18 + i*7 + Math.round(Math.cos(j*1.5+i)*4),
    node_2: 90 + i*9 + Math.round(Math.sin(j*1.2+i)*6)
  }))
  return {
    id: 'orbit-' + i, name, server_group, region, os, cpu_cores, tags, arch:'x86_64', cpu_info:'AMD EPYC 7B13',
    kernel_version:'6.8.0', boot_time: now - (9 + i*17) * 86400000 - (6 + i) * 3600000,
    currency, price, billing_cycle, expire_date: expire, traffic_limit: traffic_limit || '', reset_day: 1 + (i % 28),
    net_tx: (i+1) * 175000000000, net_rx: (i+1) * 246000000000,
    net_tx_monthly: (i+1) * 48000000000, net_rx_monthly: (i+1) * 62000000000,
    ip_v4, ip_v6,
    ping: points, loss: points.map(({ts}) => ({ts,ct:0,cu:0,cm:0,bd:0,node_1:0,node_2:0})), ...metrics(i,now)
  }
}
const mime = { '.css':'text/css', '.js':'text/javascript', '.woff2':'font/woff2', '.html':'text/html', '.webp':'image/webp', '.png':'image/png', '.svg':'image/svg+xml' }
const http = createServer(async (req,res) => {
  const {pathname, searchParams} = new URL(req.url, 'http://localhost')
  if (pathname === '/admin' && process.env.ORBIT_LOCAL_ADMIN === '1') {
    return res.writeHead(302, { Location: 'http://127.0.0.1:8787/admin#/admin' }).end()
  }
  const i = Number(searchParams.get('id')?.split('-')[1])
  const json = data => {
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(data))
  }
  if (pathname === '/api/config') return json({
    version:'Demo', site_title:'Orbit Monitor', is_public:true, default_language:'zh', preferred_theme:'dark',
    custom_ct_name:'电信', custom_cu_name:'联通', custom_cm_name:'移动', custom_bd_name:'BGP',
    node_1_name:'东京直连', node_2_name:'美西测速'
  })
  if (pathname === '/api/servers') {
    const servers = locations.map((_, index) => node(index))
    const sum = field => servers.reduce((total,s) => total + s[field],0)
    return json({
      servers,
      stats:{ total:12, online:11, offline:1, globalNetRx:sum('net_rx'),globalNetTx:sum('net_tx'),globalSpeedIn:sum('net_in_speed')-servers[8].net_in_speed,globalSpeedOut:sum('net_out_speed')-servers[8].net_out_speed },
      sysConfig:{ show_three_net_details:true, show_tf:true, show_expire:true, show_price:true }
    })
  }
  if (pathname === '/api/server' && locations[i]) return json(node(i))
  if (pathname === '/api/history/all' && locations[i]) {
    const end = node(i).timestamp
    return json(sequence(100).map(j => metrics(i,end - (99-j)*Number(searchParams.get('hours'))*36000)))
  }
  const file = pathname === '/' ? '/index.html' : pathname
  if (!/^\/(?:index\.html|(?:assets|flags|os-icons)\/[a-zA-Z0-9_.-]+)$/.test(file)) return res.writeHead(404).end()
  try {
    const local = file.startsWith('/flags/') || file.startsWith('/os-icons/')
    const data = local ? await readFile('.work/upstream/public' + file).catch(async () => {
      const icon = await fetch('https://raw.githubusercontent.com/huilang-me/CF-Server-Monitor/main/public' + file)
      if (!icon.ok) throw new Error('Missing icon')
      return Buffer.from(await icon.arrayBuffer())
    }) : await readFile('dist' + file)
    res.setHeader('Content-Type',mime[extname(file)])
    res.end(data)
  } catch { res.writeHead(404).end() }
})
const sockets = new WebSocketServer({ server:http, path:'/api/ws' })
sockets.on('connection',(ws, req) => {
  const key = new URL(req.url,'http://localhost').searchParams.get('subscribe')
  let ids = key === 'all' ? [] : [key]
  ws.on('message', message => {
    const payload = JSON.parse(message)
    if (payload.type === 'subscribe' && key === 'all') ids = payload.ids
  })
  function update() {
    const updates = ids.filter(id => id !== 'orbit-8').map(serverId => {
      const data = metrics(Number(serverId.split('-')[1]),Date.now())
      return { serverId, samples:[{ ts:data.timestamp, data }] }
    })
    ws.send(JSON.stringify({ type:'batchUpdate', updates }))
    timer = setTimeout(update, 2000)
  }
  let timer = setTimeout(update, 2000)
  ws.on('close',() => clearTimeout(timer))
})
const port = Number(process.env.ORBIT_DEMO_PORT || 4173)
http.listen(port,'127.0.0.1',() => console.log('Orbit demo http://127.0.0.1:' + port))
