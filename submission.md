# 课程作业 Issue 

提交到[课程仓库 Issues](https://github.com/Jianghao/ucasmap/issues)，点击 **New Issue**。标题填写为 `2026-学号-沈思仪-北京中轴线的空间布局与游览建议`。部署后在无痕窗口验证作品链接，并填写以下正文。[课程提交规范](https://github.com/Jianghao/ucasmap/blob/gh-pages/docs/assignment-2026.md)

## 1. 作品链接

- [在线访问地址（GitHub Pages）](https://qingqingzi-code.github.io/beijing-central-axis/)
- [开源代码仓库（GitHub）](https://github.com/qingqingzi-code/beijing-central-axis)
- 作者信息　沈思仪（网页署名 ShenSiyi，202628008410001及资源与环境学院）

## 2. 作品简介与科学问题

北京中轴线贯穿老城南北，15 处遗产构成要素既沿轴线形成连续序列，也在两侧形成成对分布。作品关注两种布局如何共同组织古都空间，并将其转换为可按兴趣选择的游览分段。遗产清单依据 2024 年世界遗产资料，老城背景取自 OpenStreetMap。访客可以筛选五类遗产，比较两侧坛庙的位置和代表点直线距离，在地图上查看实景与参观建议。三维页由全球遥感影像过渡到北京老城高程，配合沿轴剖面观察起伏。时空地图比较不同年代的轴线范围。核心技术为 Leaflet、Canvas 2D、GeoJSON 和原生 JavaScript。

- [UNESCO 2024 年遗产图](https://whc.unesco.org/en/list/1714/maps)
- [北京市文化和旅游局 2025 年线路资料](https://www.beijing.gov.cn/renwen/zt/cjyjc/ldzn/xltj/202501/t20250117_3992066.html)
- [OpenStreetMap 数据与许可](https://www.openstreetmap.org/copyright)
- [Mapzen / AWS Terrain Tiles 高程数据](https://registry.opendata.aws/terrain-tiles/)
- [NASA Earth Observatory 2004 年 8 月全球遥感影像](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/#august)

## 3. 作品核心截图

- `screenshots/02-map-legend.png`
- `screenshots/11-space-time-change.png`
- `screenshots/13-terrain-fly-in.png`

提交时将以上 2–3 张图片拖入 Issue 正文。

## 4. Vibe Mapping 实践日志

- AI 工具与技术栈　Codex、Leaflet、原生 HTML/CSS/JavaScript 和 GeoJSON。
- 关键提示词思路　显式约束 15 处官方遗产清单、五类属性、地区范围、数据来源、坐标、图例以及移动端地图交互。
- 复核与迭代　详见 [实践日志](review.md)。发布前请补充本人实际参与的 2–3 处核查或纠偏记录。

## 5. 提交前 10 项制图规范自查

- [x] 1. 全国定位保留标准地图图幅和审图号。地球入场为自然遥感影像，遗产专题范围为北京老城。
- [x] 2. 数据真实可溯源，采用公开地理数据。
- [x] 3. 坐标基准一致，核对代表点与底图位置。
- [x] 4. 投影符合局部地图浏览与定位用途。
- [x] 5. 遗产使用名义分类。本题无面域统计填色。
- [x] 6. 专题与底图分离，以标记和文字辅助阅读。
- [x] 7. 图题、图例、比例尺和来源已附，网页署名 ShenSiyi。
- [x] 8. 详情支持点击，核验手机竖屏。
- [x] 9. 已优化本地加载并检查控制台。
- [ ] 10. 作品已配置 GitHub Pages，作者用无痕窗口核验公网后勾选。



