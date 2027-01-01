# TCBUI 使用规范

- 使用 `render_tcbui` 渲染多样式声明式界面（默认 `style: "tcb"`），`spec` 须为合法 JSON 对象（含 `title`、`blocks` 与可选 `promptChips`）。
- 双皮肤四态：`style: "tcb" | "native"`、`theme: "auto" | "dark" | "light"`、`mood: "blue" | "indigo" | "emerald" | "rose" | "amber" | "slate"`、`displayMode: "inline" | "expanded"`。
- 内置组件：`hero`/`weather`、`kpi`/`metrics`、`carousel`、`comparison`、`chart`、`table`、`form`、`approval`、`timeline`/`thinking`、`cards`/`list`。
- 字段不确定时按需调用 `list_tcbui_templates` 或 `validate_tcbui`；单文件离线交付调用 `export_tcbui_html`。
- 安全底线：禁止在表单或审批卡中索取密码、Token、API Key 或私钥；严禁注入脚本。
- 必填字段口径：`table` 须传字符串数组 `columns` + 二维数组 `rows`；`cards`/`list` 正文用 `desc`；`alert`/`callout` 用 `tone`（`info|ok|warn|danger`）+ `message`。
- 防空窗门禁：若 `render_tcbui` 返回校验失败，必须当轮修正字段并重渲染，严禁以空白或失败态结束对话。
- 去 AI 味：禁装饰性 Emoji 与编造数字，标签只给稀缺信息，每屏一个重点；用 `featured`/`span` 做非对称重点卡，`actions` 仅保留一个主按钮，选项 ≤5 的表单字段用可视化分段。
