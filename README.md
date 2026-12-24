<div align="center">

# 星环 · Orbit

**CF-Server-Monitor 磨砂玻璃 3D 地球与可拖动布局主题**

<p>
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3.5-42b883?style=flat-square&logo=vue.js&logoColor=white">
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-WebGL2-000000?style=flat-square&logo=three.js&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-6-646cff?style=flat-square&logo=vite&logoColor=white">
  <img alt="CFSM" src="https://img.shields.io/badge/CF--Server--Monitor-2.8%2B-f38020?style=flat-square&logo=cloudflare&logoColor=white">
</p>

<img src="./preview.png" alt="桌面端预览" width="100%">

</div>

<details>
<summary>移动端预览</summary>
<br>
<p align="center"><img src="./preview-mobile.png" alt="移动端预览" width="360"></p>
</details>

---

## 安装

在 CF-Server-Monitor **管理后台 → 设置 → 外观 → 主题地址** 填入：

```text
https://github.com/bingbinghj/cfsm-theme-orbit/tree/dist
```

> **提示**：Worker 会缓存 `/tree/dist` 约 1 小时；如需立即生效，可在 [`dist` 提交记录](https://github.com/bingbinghj/cfsm-theme-orbit/commits/dist) 复制最新 40 位 Commit SHA，改为 `.../tree/<SHA>`。

---

## 特性

- **3D 地球与 2D 地图**：夜光（默认自转，贴图加载失败自动以 3D 星空点阵兜底）、光栅、液体、大气、2D 五种模式，支持地区筛选与缩放复位。
- **节点卡片与详情页**：付费价值、剩余时间（悬停看精确到期日）、`IPv4/6` 标识、月流量进度条、最多 8 路延迟探测曲线，以及完整 16 项详情信息与 14 张监控图表（支持全宽展开）。
- **自由拖动排序**：支持在页面或设置抽屉直接拖拽重排首页板块、单个 VPS 卡片、首页控件、探测节点、详情信息与图表；支持本机与全站默认保存（含深浅色模式）。
- **壁纸与自定义图标**：支持站点默认、Bing 每日壁纸、HTTPS 图片地址与本地上传，自适应亮度曝光保障高可读性；支持自定义浏览器标签页图标。
- **Cloudflare 规则兼容**：自动携带同源凭证并在触发 JS 质询时平滑刷新。

---

## 本地开发

```sh
npm ci
npm run build
npm run demo
```

访问 `http://127.0.0.1:4173/` 即可预览。独立静态部署可在 `.env` 或 GitHub Secrets 配置 `API_BASE`、`BACKGROUND_IMAGE`、`CSP_API`、`CSP_STATIC`。

---

## 致谢

- [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor) · [MoviePilot v3](https://github.com/jxxghp/MoviePilot) · [monitor-theme-hello-world](https://github.com/arimrs/monitor-theme-hello-world) · [CFSM-Glassmorphism](https://github.com/allury/CFSM-Glassmorphism) · [Theme-Glassmorphism](https://github.com/Gongsc/Theme-Glassmorphism)
- 字体 [Inter](https://rsms.me/inter/)（SIL OFL 1.1），图标 [Lucide](https://lucide.dev/)，地理数据见 [`src/map-license.txt`](src/map-license.txt)。
