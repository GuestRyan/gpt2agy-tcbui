---
name: tcbui
description: Render zero-dependency declarative interactive UI cards via the tcbui MCP App (v1.0.2) with restrained TCB Style S2 and Native dual skins.
---
# TCBUI 智能交互界面组件规范

- `render_tcbui({ spec, style?: "tcb"|"native", theme?: "auto"|"dark"|"light", mood?, displayMode?: "inline"|"expanded" })`（预加载）
- `validate_tcbui({ spec })` / `list_tcbui_templates()` / `export_tcbui_html({ spec, style?, theme?, mood?, outputPath? })`
- 组件：`hero`/`weather`（极光晕染 + 渐变面积折线 + 可选 `image`/`avatar`）、`kpi`/`metrics`（主值/单位拆分 + 仅提供 ≥2 点 `spark` 时绘制面积折线）、`carousel`（眉标评分 + KV 属性行 + 圆形翻页 + 可选 `image`）、`comparison`/`cards`/`list`（强调色轮换 + 安全行内 `` `code` `` 与 `**加粗**` + 可选 `image`/`avatar`）、`tabs`（滑动胶囊 + 递归 `blocks`）、`grid`（`columns: 2|3` 响应式）、`alert`/`callout`（`info|ok|warn|danger` + `actions`）、`chart`（SVG bar/line/donut）、`table`（排序/搜索/空状态/状态胶囊）、`form`（支持 `text`/`textarea`/`number`/`date`/`select`/`radio`/`checkbox`/`toggle`/`range`/`tags` + `{label,value}` 选项）、`approval`、`timeline`/`thinking`（圆形序号/✓ + 状态连接线）。
- 遵循 TCB Style S2：暗 `#0b0f17` / 亮 `#f1f5fb`、纯 radial-gradient 极光、`backdrop-filter` 同屏 ≤2 层、6 组 Mood `@property`、`data-motion="full"|"subtle"|"off"`（默认 `full`）；图片仅允许 `https://` 或 `data:image/(png|jpeg|webp|gif);base64,`。
- v1.0.2 去 AI 味布局：`cards`/`grid` 子项支持 `featured: true` 或 `span: 2` 做非对称重点卡；`alert`/`approval`/`hero` 的 `actions` 与 `form` 只有一个主按钮（`primary: true` 或首个），其余自动降级为轻量文字按钮；列表/对比行用轻 1px 分隔线与留白取代框套框与重投影；`form` 的 `radio`/`select` 在选项 ≤5 或 `visual: true` 时渲染紧凑可视化分段块（设 `visual: false` 可关闭）。
- 去 AI 味调用守则：禁装饰性 Emoji；禁编造假数字、假在线数或未经提供的统计值；eyebrow/badge 只给稀缺信息、不留空占位；每屏只设一个重点，避免机械等大卡片阵列；文案贴近用户当前处境，不写空泛宣传语。
