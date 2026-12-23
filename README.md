# 星环 Orbit

CF-Server-Monitor 第三方主题，使用 Vue 3、Three.js、Chart.js 和 Vite。首页在「全部节点」旁按地区显示节点数，点击地区标签可联动地图并筛选卡片或列表。地区较多时可横向滚动。详情页展示实时指标与历史曲线。

默认显示带星环且自动旋转的夜光地球（滚动出视口或开启系统减少动态效果时自动暂停以降低 GPU 占用）。地图上方可切换夜光、光栅点阵、液体、大气和 2D，支持拖动、滚轮或双指缩放、复位和 3D 自转开关。大气模式使用 4K 地形贴图，移动和停止时使用相同的光照和纹理过滤。缺少 WebGL 2 时自动显示 2D。标记使用国家或地区参考坐标，绿色表示当地有在线节点，红色表示当地节点全部离线。点击标记可按地区筛选。

首页参考 MoviePilot v3 的卡片与磨砂玻璃设计，将节点状态、实时上行/下行与速率趋势、地区筛选栏卡片化呈现，右上角提供深浅色切换、刷新数据（保留当前筛选、地球视角与详情时间范围，节点列表不变时复用现有 WebSocket 连接）、主题设置抽屉和管理后台入口。

首页节点列表下方及节点详情页提供「三网回程」板块（参考 Hello World），按用户自定义顺序直接分列展示全部已启用的延迟探测节点（最多 **8 路**：电信、联通、移动、BGP 及自定义节点 `node_1`–`node_4`），呈现延迟分档、丢包率、窗口趋势曲线与综合评级（极佳、优良、一般、波动、离线），并可自动识别节点标签中的线路标识（如 `CN2 GIA`、`9929`、`4837`、`CMIN2`、`CMI` 或 `[ct:线路]`）。探测目标地址在「管理后台 → 设置 → 延迟探测节点」中配置（默认三网与 BGP 目标分别为 `gd-ct-dualstack.ip.zstaticcdn.com`、`gd-cu-dualstack.ip.zstaticcdn.com`、`gd-cm-dualstack.ip.zstaticcdn.com`、`ip.zstaticcdn.com`，也可在单机编辑中覆盖）。

首页节点卡片完整对齐原版 CF-Server-Monitor 信息展示：支持单独展示付费价值、剩余时间（悬停显示精确到期日期）、双栈 `IPv4/6` 与单栈 `IPv4` / `IPv6` 协议标识、自定义标签、月流量上下行与进度条（无上限时显示 `∞` 渐变条），以及全部已启用探测节点的实时曲线。

右侧主题设置抽屉提供「外观」「组件与探测」「详情项」三个分类标签，所有板块、子控件开关、探测节点、详情基础信息与图表均支持**直接拖动排序**与实时预览，并可一键进入**页面内拖动排序模式**：
- **首页全要素拖动排列**：支持拖拽调整「概览与地球」「地区与搜索栏」「节点列表」「三网回程」四个板块顺序、**单个 VPS 节点的展示顺序**、地图左右位置、首页子控件顺序与显隐开关。
- **探测节点排序与筛选**：支持拖拽调整最多 8 路探测节点的展示顺序并自由勾选显示范围，首页卡片、三网回程表与详情页延迟/丢包曲线同步生效。
- **完整对齐原版详情页信息与图表**：涵盖 16 项基础信息（运行时间、剩余时间、操作系统/架构、内核版本、CPU 信息、GPU 信息、总磁盘/内存、负载均值、总流量、实时速度、月流量、月流量限制与进度条、启动时间、最后更新、地区与网络、分组与标签）以及 15 项监控图表/板块（三网回程、CPU 使用率、内存使用率含 Swap、网络、负载监控、磁盘使用率、磁盘 IO 含 IOPS/await/util、GPU 使用率/显存/频率/功耗、进程、连接数、延迟、丢包率），每张图表支持全宽展开/还原、图例点击显隐，且基础信息卡片与图表均支持直接拖拽排列顺序。

## 兼容 Cloudflare 安全规则与 Bing 壁纸

- **Cloudflare 7.1 安全规则（JavaScript 质询）**：同源 API 请求自动携带浏览器会话凭证；当 `cf_clearance` 过期触发 Cloudflare 质询（`cf-mitigated: challenge` / HTML 403）时自动刷新完成质询，无需手动重试。
- **Bing 每日壁纸多源容错**：按顺序尝试 `raw.githubusercontent.com/bing-wallpapers/wallpaper-china`（当天/前两天 4K、最新提交日期自动探测及轻量预览图），若不可达再回退至 `cn.bing.com` UHD 壁纸源；若被站点 CSP 策略拦截，将精确提示被拦截的域名（可按提示在后台「外观 → CSP 静态域名」放行，如 `https://raw.githubusercontent.com,https://cn.bing.com`，或直接使用本地图片上传）。

## 本地预览

使用 Node.js 22 和 npm，在项目根目录运行以下命令。

```sh
npm ci
npm run build
npm run demo
```

打开 `http://127.0.0.1:4173/`。演示服务提供 12 台虚拟节点、模拟历史和 WebSocket 推送，首次使用的系统图标与旗帜来自上游默认皮肤。管理入口和全站设置保存需要连接实际后端。演示服务独立于生产构建。

## 接入 CF-Server-Monitor

1. 执行 `npm run build`。输出目录 `dist/` 仅包含 `index.html` 与 `assets/`。压缩包解压后同样是这两项。
2. 在 GitHub 仓库的同一目录发布这两项。例如使用下方工作流发布至 `dist` 分支。
3. 在 CF-Server-Monitor 后台外观设置中填写主题目录地址 `https://github.com/bingbinghj/cfsm-theme-orbit/tree/dist`（或你自己的仓库 `https://github.com/<账号>/<仓库>/tree/dist`），保存后打开站点首页。使用子目录时在地址末尾加上相应路径。
4. 使用同源 Worker 的默认设置即可从当前站点读取 API、旗帜和系统图标。管理入口指向该 Worker 的 `/admin#/admin`。

浏览器标签页只显示站点图标，默认使用 CFSM 图标。主题读取后台的默认语言、深浅色以及价格、到期、流量、三网展示开关。高负载筛选指在线且 CPU 或内存使用率达到 80% 的节点。

通过右上角主题设置或 `/#/?appearance=1` 即时预览配色、面板不透明度、地图与布局。选择「保存到此浏览器」可在本机覆盖全站设置，选择「使用全站默认」可清除本机覆盖。管理员登录后可选择「保存为全站默认设置」，数据保存在 `theme_options.orbit`。地图字段 `map` 支持 `globe`、`raster`、`liquid`、`atmosphere`、`flat` 和 `hidden`。

## 壁纸与玻璃

右上角竖向滑杆打开主题设置，齿轮进入管理后台。默认沿用站点背景。内置 Bing 每日壁纸按北京时间切换，使用 [Bing 中国区壁纸归档](https://github.com/bing-wallpapers/wallpaper-china)。当天图片尚未发布时先显示前一天的图片，页面可见时每 30 分钟重试。

自定义图片支持 HTTPS 图片网址或本地选图。外部图片源需在 CFSM 后台 CSP 静态域名中放行。网址和 Bing 模式可以保存为全站默认。本地图片会缩放到最长边 2048 像素以内，以 WebP 保存在当前浏览器。

玻璃模糊、面板不透明度和壁纸遮罩支持即时预览。深浅色模式根据壁纸中位亮度和高光调整曝光，跨域图片无法采样时使用默认曝光。

## 独立静态站和多站

本地开发从项目根目录的 `.env` 读取以下变量。运行 `npm run dev` 后使用终端显示的地址。GitHub Actions 从仓库 Secrets 读取同名变量。

| 变量 | 用途 |
| --- | --- |
| API_BASE | 独立部署时填写 Worker 的 HTTPS origin，多个源以英文逗号分隔。同源留空 |
| BACKGROUND_IMAGE | 静态站背景图片 URL |
| CSP_API | 额外允许连接的 origin，以逗号分隔 |
| CSP_STATIC | 额外允许的静态资源 origin，以逗号分隔 |

在每个 Worker 的 `CORS_ALLOWED_ORIGINS` 加入页面的纯 origin，例如 `http://localhost:5173,https://<账号>.github.io`。配置值会进入静态页面，请只填写公开地址。私有站跨域需要页面所在域已有有效 JWT，同源部署可复用后台登录状态。多站分别加载配置、服务器和订阅，首站提供页面外观。详情页的 `site` 参数记录来源序号。

## 发布

推送 `main` 或 `master`，或在 Actions 手动执行 Build Orbit，工作流会将产物追加到 `dist` 分支，并保留源码提交说明。在 Settings → Actions → General 启用工作流写权限（`contents: write`）。如需独立 Pages，在 Settings → Pages 选择 Deploy from a branch，指定 `dist` 和 `/ (root)`，设置 `API_BASE` 后重新构建。使用默认 Actions 令牌推送分支时，Pages 可能需要手动触发首次发布。

首页每个后端首次进入时读取一次列表，实时数据按秒合并。页面隐藏会停止连接，恢复可见时更新快照。详情页默认读取 10 分钟历史，超过 24 小时的选项仅登录后可见。配置在内存中复用，Turnstile 首次验证或凭证失效时额外使用带一次性令牌的配置请求换取 Worker 颁发的凭证。

## 参考与资源

- 玻璃层次和壁纸曝光参考 [MoviePilot v3](https://github.com/jxxghp/MoviePilot) 与 [前端实现](https://github.com/jxxghp/MoviePilot-Frontend/tree/v3)。默认标签页图标来自 [CF-Server-Monitor](https://github.com/huilang-me/CF-Server-Monitor/blob/main/public/favicon.png)。

- [开发接口](https://github.com/huilang-me/CF-Server-Monitor/blob/main/theme-develop.md) 与 [主题开发约束](https://github.com/huilang-me/CF-Server-Monitor/blob/main/theme-ai-prompt.md)
- 交互与视觉参考 [Theme Glassmorphism](https://github.com/Gongsc/Theme-Glassmorphism)、[Komari Glassmorphism](https://github.com/sanrokamlan-prog/komari-theme-Glassmorphism)、[Hello World](https://github.com/arimrs/monitor-theme-hello-world) 和 [CFSM Glassmorphism](https://github.com/allury/CFSM-Glassmorphism)。
- 陆地点阵、深浅色地图底图数据和 4K 地形贴图取自 [Hello World 地理数据](https://github.com/arimrs/monitor-theme-hello-world/tree/main/src/data)，来源为 Natural Earth 1:50m 和 NASA Blue Marble。许可见 [map-license.txt](src/map-license.txt)。
- 地球夜景基于 [three-globe 示例贴图](https://github.com/vasturiano/three-globe/blob/master/example/img/earth-night.jpg) 调色、缩放并压缩为 WebP。地区参考坐标来自 [Google DSPL countries.csv](https://github.com/google/dspl/blob/master/samples/google/canonical/countries.csv)，保留两位小数。
- 字体 [Inter](https://rsms.me/inter/) 使用 SIL OFL 1.1，图标来自 [Lucide](https://lucide.dev/)。依赖许可见构建输出的 `assets/notices.txt`。
