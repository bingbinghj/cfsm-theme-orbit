<div align="center">

# 星环 · Orbit

**为 [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor) 打造的磨砂玻璃 3D 地球、三网回程与可拖动布局主题**

<p>
  <img alt="Vue 3" src="https://img.shields.io/badge/Vue-3.5-42b883?style=flat-square&logo=vue.js&logoColor=white">
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-WebGL2-000000?style=flat-square&logo=three.js&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-6-646cff?style=flat-square&logo=vite&logoColor=white">
  <img alt="CFSM" src="https://img.shields.io/badge/CF--Server--Monitor-2.8%2B-f38020?style=flat-square&logo=cloudflare&logoColor=white">
</p>

<p>
  <a href="#快速安装">快速安装</a> ·
  <a href="#核心特性">核心特性</a> ·
  <a href="#拖动排序与显示项设置">拖动排序</a> ·
  <a href="#三网回程与探测节点">三网回程</a> ·
  <a href="#壁纸与-cloudflare-规则兼容">壁纸与 CSP</a> ·
  <a href="#本地开发与独立部署">本地开发</a>
</p>

<br>

<img src="./preview.png" alt="星环 Orbit 桌面端预览" width="100%">

</div>

<details>
<summary>查看移动端预览截图</summary>
<br>
<p align="center">
  <img src="./preview-mobile.png" alt="星环 Orbit 移动端预览" width="360">
</p>
</details>

---

## 快速安装

### 方式一：直接使用已构建主题（推荐）

1. 打开 CF-Server-Monitor 管理后台：**设置 → 外观 → 主题地址**。
2. 填入以下 `dist` 分支地址并保存：

```text
https://github.com/bingbinghj/cfsm-theme-orbit/tree/dist
```

3. 保存后返回监控首页即可生效。

> **更新后没有立刻看到变化？**
>
> CF-Server-Monitor Worker 默认会将分支形式的主题（`/tree/dist`）在 Cloudflare Edge 缓存 **1 小时**（`THEME_ASSET_CACHE_TTL_SECONDS = 3600`）。
>
> - **自动更新**：等待缓存自然过期后，使用 `Ctrl + F5` 强制刷新即可。
> - **立即生效**：打开仓库 [`dist` 分支提交记录](https://github.com/bingbinghj/cfsm-theme-orbit/commits/dist)，复制最新一次提交的 40 位 Commit SHA，改为填入：
>   ```text
>   https://github.com/bingbinghj/cfsm-theme-orbit/tree/<40位Commit-SHA>
>   ```
>   改用新 SHA 后缓存键会立即切换，秒级生效。

---

### 方式二：Fork 自行构建

1. Fork 本仓库，在 **Settings → Actions → General** 开启工作流写权限（`Read and write permissions`）。
2. 推送到 `main` 分支，或在 **Actions** 中手动运行 **Build Orbit**。
3. 工作流会自动构建并将纯静态产物（`index.html` 与 `assets/`）发布到 `dist` 分支。
4. 在后台填入 `https://github.com/<你的用户名>/cfsm-theme-orbit/tree/dist`。

---

## 核心特性

### 交互式 3D 地球与五种地图模式

默认展示带轨道星环且自动旋转的夜光地球，滚动出视口或开启系统「减少动态效果」时自动暂停渲染以节省 GPU 占用；不支持 WebGL 2 时自动平滑回退至 2D 平面地图。

| 模式 | 视觉风格 | 说明 |
| :--- | :--- | :--- |
| **夜光**（默认） | 城市夜景 + 双层星环 | 支持拖动旋转、滚轮/双指缩放、自动旋转与一键复位 |
| **光栅** | 陆地点阵网格 | 自适应深浅色，轻量极简 |
| **液体** | 海岸线轮廓 + 柔和高光 | 结合地形起伏与流体光泽 |
| **大气** | 4K 地形 + 大气散射 | 静止与拖动保持一致滤波，零抖动闪烁 |
| **2D** | 平面世界地图 | 支持平移缩放与地区筛选 |

- 地图标记按国家/地区坐标自动聚合（绿色代表存在在线节点，红色代表全部离线）。
- 点击地图标记或地区标签栏可双向联动筛选，移动端支持地区栏横向滑动。

---

### 节点卡片与详情页

**首页节点卡片**（对齐原版 CF-Server-Monitor，采用 MoviePilot v3 磨砂玻璃层次）：

- 顶部独立展示 **付费价值**、**剩余时间**（悬停弹出精确到期日期）、**双栈 `IPv4/6` / 单 `IPv4` / 单 `IPv6`** 与自定义标签。
- 实时资源进度条（CPU + 1 分钟负载、内存、磁盘），支持高负载语义配色（≥70% 琥珀、≥85% 红）。
- 独立 **月流量进度条**（下行/上行明细、已用百分比、无上限时显示 `∞` 渐变条，悬停显示计费方式与重置日）。
- 底部实时上行/下行速度、运行时间，以及全部已启用探测节点（最多 8 路）的迷你趋势曲线。

**节点详情页**：

- **16 项基础信息卡片**：运行时间、剩余时间、操作系统/架构、内核版本、CPU 信息、GPU 信息、总磁盘/内存（含 Swap）、负载均值、总流量、实时速度、月流量、月流量限制（含进度条与重置日）、启动时间、最后更新、地区与网络、分组与标签。
- **15 项监控图表/板块**：三网回程、CPU 使用率、内存使用率、网络、负载监控（1/5/15m）、磁盘使用率、磁盘 IO（R/W/IOPS/await/util）、GPU 使用率 / 显存 / 频率 / 功耗、进程、连接数（TCP/UDP）、延迟、丢包率。
- 每张图表均支持 **全宽展开/还原** 以及点击图例单独显隐曲线。

---

## 拖动排序与显示项设置

点击右上角 **竖向滑杆图标**（或访问 `/#/?appearance=1`）即可打开右侧磨砂抽屉，所有修改实时预览，支持「保存到此浏览器」与管理员「保存为全站默认设置」（写入 `theme_options.orbit`）。

| 分类页签 | 可配置项 |
| :--- | :--- |
| **外观** | 浅色 / 深色 / 跟随系统、4 种强调色、壁纸来源、遮罩 / 模糊 / 不透明度、地图模式、卡片 / 列表布局 |
| **组件与探测** | **拖动排序**首页 4 大板块、切换地图左右位置、**拖动排序并开关**首页子控件、**拖动排序并勾选**最多 8 路探测节点 |
| **详情项** | **拖动排序并开关**全部 16 项基础信息、**拖动排序 / 开关 / 全宽切换**全部 15 项监控图表 |

> 点击首页工具栏的 `⇅` 按钮或详情页顶部的 **「拖动排序」**，还可以直接在页面上拖拽重排板块、**单个 VPS 卡片**、详情信息卡片与监控图表。

---

## 三网回程与探测节点

首页节点列表下方及详情页内置「三网回程」板块（零额外首页请求，直接复用探针实时数据与窗口样本）：

- 按你拖动的顺序直接分列展示全部已启用探测节点（电信、联通、移动、BGP 及自定义节点 1–4），呈现延迟分档、丢包率、趋势曲线与综合评级（极佳 / 优良 / 一般 / 波动 / 离线）。
- 在后台编辑服务器时，于 **标签** 中填入如 `CT:CN2 GIA,CU:9929,CM:CMIN2` 即可自动渲染对应线路徽章。
- 探测目标地址请在 CF-Server-Monitor **管理后台 → 设置 → 延迟探测节点** 中修改（默认三网与 BGP 地址分别为 `gd-ct-dualstack.ip.zstaticcdn.com`、`gd-cu-dualstack.ip.zstaticcdn.com`、`gd-cm-dualstack.ip.zstaticcdn.com`、`ip.zstaticcdn.com`）。

---

## 壁纸与 Cloudflare 规则兼容

### Bing 每日壁纸与自定义壁纸

- **自适应可读性**：参考 MoviePilot v3，换图时自动采样中位亮度与高光分布并调节曝光，确保极端明暗照片下文字与图表均保持高对比度。
- **Bing 多源容错**：优先从 `raw.githubusercontent.com/bing-wallpapers/wallpaper-china` 加载 4K 壁纸（支持自动发现最新日期与预览图回退），若不可达自动尝试 `cn.bing.com` UHD 壁纸源。
- **CSP 放行提示**：若开启外部壁纸或某些环境提示拦截，系统会精确提示被拦截的域名；只需在后台 **外观 → CSP 静态域名** 中添加对应源（例如 `https://raw.githubusercontent.com,https://cn.bing.com`）即可，或直接使用「本地图片」（WebP 压缩存于浏览器，零跨域依赖）。

### Cloudflare 7.1 安全规则（JavaScript 质询）

- 同源请求自动携带浏览器凭证（`cf_clearance` / `cfsm_ua`）。
- 当质询凭证过期触发 Cloudflare 安全质询（`cf-mitigated: challenge` 或 403 HTML 响应）时，主题会自动刷新完成质询，避免接口报错卡死。

---

## 本地开发与独立部署

### 本地预览（含 12 节点模拟数据）

需要 Node.js 22+：

```sh
npm ci
npm run build
npm run demo
```

启动后访问 `http://127.0.0.1:4173/` 即可体验完整功能（含 6 路探测、GPU / Disk IO、WebSocket 实时推送）。

### 独立静态部署与多站聚合

如需部署至 GitHub Pages 或聚合多个 CF-Server-Monitor 后端，在根目录 `.env` 或 GitHub Repository Secrets 中配置以下变量：

| 变量 | 说明 |
| :--- | :--- |
| `API_BASE` | 后端 Worker 的 HTTPS origin，多站用英文逗号分隔；同源部署留空 |
| `BACKGROUND_IMAGE` | 静态站默认背景图片 URL |
| `CSP_API` | 额外允许请求的 API origin，逗号分隔 |
| `CSP_STATIC` | 额外允许加载的静态资源 / 壁纸 origin，逗号分隔 |

> 跨域独立部署时，请在对应 Worker 的 `CORS_ALLOWED_ORIGINS` 环境变量中添加静态页面的纯 origin（如 `https://bingbinghj.github.io`）。

---

## 参考与致谢

- 接口与数据规范：[CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor)（[theme-develop.md](https://github.com/huilang-me/CF-Server-Monitor/blob/main/theme-develop.md)）
- 玻璃材质、曝光算法与抽屉控件参考：[MoviePilot v3](https://github.com/jxxghp/MoviePilot) / [MoviePilot-Frontend](https://github.com/jxxghp/MoviePilot-Frontend/tree/v3)
- 视觉与交互参考：[Theme-Glassmorphism](https://github.com/Gongsc/Theme-Glassmorphism)、[komari-theme-Glassmorphism](https://github.com/sanrokamlan-prog/komari-theme-Glassmorphism)、[monitor-theme-hello-world](https://github.com/arimrs/monitor-theme-hello-world)、[CFSM-Glassmorphism](https://github.com/allury/CFSM-Glassmorphism)
- 地理数据与贴图：Natural Earth 1:50m、NASA Blue Marble（见 [`src/map-license.txt`](src/map-license.txt)）、[three-globe](https://github.com/vasturiano/three-globe)、Google DSPL `countries.csv`
- 字体与图标：[Inter](https://rsms.me/inter/)（SIL OFL 1.1）、[Lucide](https://lucide.dev/)（依赖许可见构建产物 `assets/notices.txt`）
