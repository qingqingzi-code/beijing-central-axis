# 沿轴而行 · 北京中轴线旅游地图

中国科学院大学《现代地图学 · 互联网地图学》课程实践。作者 ShenSiyi（沈思仪）。作品围绕北京老城的 7.8 公里历史轴线，表达 2024 年列入《世界遗产名录》的 15 处遗产构成要素。地图提供遗产分类、分段游览建议、两侧坛庙比较和逐点参观入口，以及三维高程、实景照片和年代对照。

## 本地运行

在 Windows 上双击 `start-local.cmd`，打开浏览器访问 [本地地图](http://127.0.0.1:8765/)。使用期间保持启动窗口开启。也可以在项目根目录运行 `python -m http.server 8765 --bind 127.0.0.1 --directory dist`。本地地址仅供同一台电脑访问。

使用顶部横栏切换栏目。点击页面空白处可进入下一栏，也可以上下滚动或滑动。内容板块有更多内容时先滚动阅读，抵达边缘后可用下一次手势换页。地图与三维保留各自拖动手势。可点击背景换页，内容板块内的空白点击只保留当前页。历史节点位于首页下方，展开后仍在首页。地图悬停或点按遗产标记可预览照片，点照片打开解说，再点照片放大。永定门两张照片在同一个点位中切换。地图、三维、照片和游览内容都在 `dist/`，包括底图、高程和照片文件。资料来源和官方参观入口指向各自网站。

遗产地图的「从全国定位」依次显示中国全图、北京市域和北京老城，最后缩放至可交互的中轴线全线。可以暂停、点选尺度、直接进入全线或跳转到三维地形。开启系统减少动态效果时，默认停在第一个尺度，等待用户操作。

点击封面「进入三维地形」或横栏「三维地形」时，直接从地球全景逐步拉近华北，再淡入北京老城俯视图并落到斜视角。入场可以跳过或重播。开启系统减少动态效果时，通过地址或手势进入会直接显示地形。

选中遗产点后，可以在详情内复制地标链接。打开链接会直接定位到相应地标。

## 技术栈

- HTML、CSS Grid 和原生 JavaScript ES Modules 构建界面。History API 处理面板切换、浏览器前进后退及视图链接。
- Leaflet 1.9.4 加载本地 GeoJSON，绘制二维遗产地图与比例尺。
- 空间定位使用两幅本地标准地图图片、Web Animations API 过渡和 Leaflet 镜头缩放。
- Canvas 2D 绘制高程网格的三维透视、轴线巡览和剖面。地球入场由 Python、NumPy 和 FFmpeg 预渲染为本地 MP4，连接 Canvas 视角过渡。照片采用 WebP。
- Python 3 的 `http.server` 提供本地静态 HTTP 服务。数据加工使用 Python 脚本，浏览器验证使用 Playwright。

## 公网评审与提交

已配置[作品网站](https://qingqingzi-code.github.io/beijing-central-axis/)与[公开源码仓库](https://github.com/qingqingzi-code/beijing-central-axis)。

1. 将源码包解压到公开 GitHub 仓库，保留 `dist/`、`scripts/`、`screenshots/` 和说明文件的目录结构。网页已署名 ShenSiyi。
2. 在仓库 **Settings → Pages** 选择 **Deploy from a branch**，指定 `main` 分支和 `/(root)` 后保存。如果主分支名称不同，选择实际主分支。以 `https://用户名.github.io/仓库名/dist/` 作为作品链接。用无痕窗口打开该链接，实测遗产地图、三维入场、时空变化和游览建议。[GitHub Pages 发布源说明](https://docs.github.com/zh/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
3. 用[Issue 草稿](submission.md)填写作品的公网链接、公开仓库、作者信息、简介、截图、人工纠偏记录和 10 项自查。到[课程 Issues](https://github.com/Jianghao/ucasmap/issues)新建 Issue。标题格式为 `2026-学号-姓名-作品主题`。[课程作业规范](https://github.com/Jianghao/ucasmap/blob/gh-pages/docs/assignment-2026.md)

`127.0.0.1` 只用于本机预览。公网发布后的可访问性以无痕测试为准。

## 数据与制图

| 文件 | 内容与依据 |
|---|---|
| `dist/data/heritage.json` | 15 处官方遗产构成要素、五类属性、序列和游览建议。每处记录附坐标取点依据、显示语义和参观来源。 |
| `dist/data/old-beijing.geojson` | OpenStreetMap 老城局部道路、水系及绿地，快照时间存于文件元数据。OSM 数据按 ODbL 1.0 提供。 |
| `dist/assets/location-china.jpg` | [天地图北京展示的中国标准地图完整图幅](https://beijing.tianditu.gov.cn/bzdt/img/homeimg/china.jpg)，自然资源部监制，审图号 GS(2016)2923号。 |
| `dist/assets/location-beijing.jpg` | [北京市行政区域界线基础地理底图（全市）完整图幅](https://beijing.tianditu.gov.cn/bzdt/img/homeimg/bj2020_25w_1.jpg)，审图号 京S(2021)023号。 |
| `scripts/coordinate-candidates.json` | 下载的 OSM 初始候选点，可按要素 ID 回查。 |
| `dist/assets/forbidden-city.webp` | CNHowey 的 2024 年故宫实景照片，按 CC BY-SA 4.0 许可缩放、转换，网页内裁切。 |
| `dist/data/terrain.json` | 由 12 张 Mapzen / AWS Terrain Tiles 的 Terrarium 瓦片解码并重采样而成的 76×102 高程网格，读取脚本为 `scripts/fetch_terrain.py`。 |
| `dist/assets/terrain-fly-in.mp4` | 使用 [NASA Earth Observatory 2004 年 8 月 Blue Marble 全球合成影像](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/#august)制作，地球采用球面正射投影。下载[渲染用影像](https://assets.science.nasa.gov/dynamicimage/assets/science/esd/eo/images/bmng/bmng-topography-bathymetry/august/world.topo.bathy.200408.3x5400x2700.jpg?w=5120&h=2560&fit=clip)后运行 `python scripts/render_terrain_intro.py <影像路径>` 可重制动画和首帧。 |
| `dist/data/axis-change.json` | 1420、1553 与 2024 三个对比阶段、各阶段的史料与示意端点。统一采用现状地理坐标和底图。 |
| `dist/data/point-photos.json` | 9 张新增的点位实景与周边取景，含拍摄信息、许可和文件页面。和图集复用的照片一起覆盖 15 个点位。加工脚本为 `scripts/fetch_point_photos.py`。 |
| `dist/data/experience.json` | 图集、年代节点和游览安排。逐张写明摄影者、年份、许可和原始页面，使用 `scripts/fetch_photos.py` 生成网页图和缩略图。 |
| `scripts/fetch_map.py` | 复现 OSM 查询、GeoJSON 转换及 Leaflet 下载。服务端会发布新的快照，因此重新运行的结果日期可能更新。 |

采用 WGS84 经纬度和 Leaflet Web Mercator 区域视图，图上比例尺以米／公里表示。颜色、形状和编号用于要素分类与识别。全线浏览时，必要时通过引线将标记与原位置分开。名录里的复合遗产使用代表点，如钟楼、太和殿和祈年殿。万宁桥中心坐标来自 Wikidata，当地岸线与过桥道路用于对照。南段道路遗存代表点依据北京市文物局的遗址范围说明及公开的相对距离近似定位。

两组坛庙的距离为代表点之间的近似直线距离。三维视图用 Canvas 进行透视绘制，按 WGS84 小范围近似换算为公里，高程夸张可调。剖面沿历史轴线的示意折线采样，以米表示高程。地形用于观察区域起伏，遗产符号指示代表位置。南北轴线是历史格局的示意表达。参观顺序是行程建议，具体入场和步行按现场管理办理。

- [北京市文物局遗产名录与格局](https://wwj.beijing.gov.cn/bjww/wwjzzcslm/1737418/1738088/1742735/543394323/index.html)
- [UNESCO 遗产范围图与 15 处构成要素](https://whc.unesco.org/document/208366)
- [北京市文化和旅游局游学主题线路](https://www.beijing.gov.cn/renwen/zt/cjyjc/ldzn/xltj/202501/t20250117_3992066.html)
- [Mapzen / AWS Terrain Tiles 高程数据](https://registry.opendata.aws/terrain-tiles/)
- [北京市规划和自然资源委员会中轴线历史资料](https://ghzrzyw.beijing.gov.cn/zhengwuxinxi/zxzt/wsghs/2021dyj/d3j/202102/t20210203_2252076.html)
- [天地图北京标准地图对照](https://beijing.tianditu.gov.cn/bzdt/)
- [OpenStreetMap 数据许可](https://www.openstreetmap.org/copyright)
- [万宁桥坐标](https://www.wikidata.org/wiki/Q10864932)
- [南段道路遗存位置](https://wwj.beijing.gov.cn/bjww/362771/362782/743928533/743928539/index.html) · [永定门北侧石板道公开距离](https://www.bjskpj.cn/bjzzx/bjzzx-jz/18036-2022-12-01-14-15-17)
- [首图与署名](https://commons.wikimedia.org/wiki/File:Forbidden_City_(20240627).jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- [Leaflet BSD-2-Clause 许可](dist/assets/leaflet-license.txt)

## 验收资料

- [10 项自查与 Vibe Mapping 实践日志](review.md)
- [作品核心截图](screenshots/)
- [课程 Issue 草稿](submission.md)
- 桌面与 390×844 手机竖屏的检查脚本位于 `scripts/check_preview.py` 、`scripts/check_experience.py` 、`scripts/check_workspace.py` 、`scripts/check_panel_details.py` 和 `scripts/check_axis_change.py`。脚本使用 Playwright 和 Windows 上的 Microsoft Edge。
- `scripts/check_location.py` 检查定位图幅、尺度切换、暂停、全线落点、三维入口及减少动态效果行为。
- `scripts/check_terrain_intro.py` 检查三维自动入场、结束时的斜视落点、跳过、重播与减少动态效果。






