---
name: tcbui
description: Render zero-dependency declarative interactive UI cards via the tcbui MCP App with TCB Style S2 and Native dual skins.
---
# TCBUI 智能交互界面组件规范

- `render_tcbui({ spec, style?: "tcb"|"native", theme?: "auto"|"dark"|"light", mood?, displayMode?: "inline"|"expanded" })`（预加载）
- `validate_tcbui({ spec })` / `list_tcbui_templates()` / `export_tcbui_html({ spec, style?, theme?, mood?, outputPath? })`
- 组件：`hero`/`weather`（极光晕染 + 渐变面积折线 + 可选 `image`/`avatar`）、`kpi`/`metrics`（主值/单位拆分 + 仅提供 ≥2 点 `spark` 时绘制面积折线）、`carousel`（眉标评分 + KV 属性行 + 圆形翻页 + 可选 `image`）、`comparison`/`cards`/`list`（强调色轮换 + 安全行内 `` `code` `` 与 `**加粗**` + 可选 `image`/`avatar`）、`tabs`（滑动胶囊 + 递归 `blocks`）、`grid`（`columns: 2|3` 响应式）、`alert`/`callout`（`info|ok|warn|danger` + `actions`）、`chart`（SVG bar/line/donut）、`table`（排序/搜索/空状态/状态胶囊）、`form`（支持 `text`/`textarea`/`number`/`date`/`select`/`radio`/`checkbox`/`toggle`/`range`/`tags` + `{label,value}` 选项）、`approval`、`timeline`/`thinking`（圆形序号/✓ + 状态连接线）。
- 遵循 TCB Style S2：暗 `#0b0f17` / 亮 `#f1f5fb`、纯 radial-gradient 极光、`backdrop-filter` 同屏 ≤2 层、6 组 Mood `@property`、`data-motion="full"|"subtle"|"off"`（默认 `full`）；图片仅允许 `https://` 或 `data:image/(png|jpeg|webp|gif);base64,`。
