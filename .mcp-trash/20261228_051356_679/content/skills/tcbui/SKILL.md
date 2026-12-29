---
name: tcbui
description: Render zero-dependency declarative interactive UI cards via the tcbui MCP App with TCB Style S2 and Native dual skins.
---
# TCBUI 智能交互界面组件规范

- `render_tcbui({ spec, style?: "tcb"|"native", theme?: "auto"|"dark"|"light", mood?, displayMode?: "inline"|"expanded" })`（预加载）
- `validate_tcbui({ spec })` / `list_tcbui_templates()` / `export_tcbui_html({ spec, style?, theme?, mood?, outputPath? })`
- 组件：`hero`/`weather`（极光晕染 + 渐变面积折线）、`kpi`/`metrics`（主值/单位拆分 + 贴边面积火花线）、`carousel`（眉标评分 + KV 属性行 + 圆形翻页）、`comparison`/`cards`/`list`（强调色轮换 + 反引号行内代码徽章）、`chart`（SVG bar/line/donut）、`table`（排序/搜索/状态胶囊）、`form`、`approval`、`timeline`/`thinking`（圆形序号/✓ + 状态连接线）。
- 遵循 TCB Style S2：暗 `#0b0f17` / 亮 `#f1f5fb`、纯 radial-gradient 极光、`backdrop-filter` 同屏 ≤2 层、6 组 Mood `@property`、`data-motion="full"|"subtle"|"off"`（默认 `full`）。
