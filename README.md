# TCBUI 智能交互界面

零外部运行时依赖的多样式声明式 MCP Apps 交互界面插件，内置 **TCB Style S2**（默认，暗/亮）与 **Native** 原生极简（暗/亮）双皮肤四态实时切换。

## 核心特性

- **零依赖纯 ESM**：服务端 `dist/mcp-server.mjs` 支持 `Content-Length` 与 `NDJSON` 双帧 JSON-RPC 2.0，客户端构建为单文件 `dist/tcbui-app.html` 可离线运行。
- **双皮肤四态无损切换**：TCB Style S2（`#0b0f17` / `#f1f5fb`、纯径向极光层、三级 Liquid Glass、6 组 Mood `@property`、圆形 View Transitions 波纹）与 Native（`#212121` / `#ffffff`）；切换皮肤、明暗或展开态仅更新根属性与顶栏按钮态，完整保留表单输入、表格搜索/排序、时间轴折叠与当前 Tab 状态。
- **四项视觉精修与完整组件**：Hero/KPI 渐变面积折线与单位拆分、带评分/属性行/安全图片的横滑轮播卡、带强调色与行内代码/加粗徽章的方案卡、带序号连接线的纵向时间轴，以及 `tabs` 多标签滑动胶囊、`grid` 响应式多列容器、`alert`/`callout` 语义提示横幅、增强 `form`（`textarea`/`number`/`date`/`tags`/`radio`/`checkbox`/`select`）与温和空状态。
- **SEP-1865 双向握手**：支持 `ui/initialize`、`ping`、`hostContext` 同步、`tool-input` / `tool-result`、`ResizeObserver` 尺寸同步及 `ui/message` / `ui/update-model-context`。

## 工具清单

- `render_tcbui`（默认预加载）：校验并渲染声明式界面（默认 `style: "tcb"`）。
- `validate_tcbui`：声明式 Catalog 校验与修复提示。
- `list_tcbui_templates`：返回全部内置组件模板示例。
- `export_tcbui_html`：导出保留四态切换的自包含离线 HTML。

## 构建与测试

```bash
npm run build
npm test
```

作者：GuestRyan
