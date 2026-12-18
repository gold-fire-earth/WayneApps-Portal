# DESIGN.md — WayneApps Portal（Kinetic Obsidian）

门户的定位是 **Wayne 的个人数字名片与独立应用总台**（`www.wayne-apps.online`）。
视觉世界为 **Kinetic Obsidian（精密暗房工作台）**：以深黑曜石为画布、物理弹簧驱动的交互点阵为呼吸感、高对比克制排版为骨架、零依赖 `⌘K` 启动器为效率入口。

本规范吸收了 `emil-design-eng`、`impeccable`（`craft-floor`）与 `de-slop` 规程，所有后续改动必须遵守以下约束。

---

## 1. 色彩系统（Tokens）

全站以黑白灰层次为主，彩色只留给**真实状态**与**对应产品的身份色**，绝不做无意义的大面积霓虹或紫蓝渐变。

| Token | 值 | 用途 |
|---|---|---|
| `--bg` | `#090a0d` | 页面底层画布 |
| `--surface` | `#101217` | 主卡片表面 |
| `--surface-elevated` | `#161921` | 悬浮态、弹出面板、命令面板 |
| `--border` | `rgba(255, 255, 255, 0.085)` | 默认 1px 描边 |
| `--border-strong` | `rgba(255, 255, 255, 0.18)` | Hover / 聚焦边界 |
| `--ink` | `#eef0f4` | 主文字（对比度 > 15:1） |
| `--ink-secondary` | `#9aa2b1` | 正文说明（对比度 > 6.5:1） |
| `--ink-muted` | `#707889` | 次级元信息、域名、版本号（对比度 ≥ 4.5:1） |
| `--accent-live` | `#34d399` | Live 在线状态点与状态标签 |
| `--accent-crimson` | `#e05a4d` | 「发票盒」产品身份印记（呼应纸墨印章红） |
| `--accent-jade` | `#4fb286` | 「日课」产品身份印记（呼应绿白纸页） |
| `--focus-ring` | `#eef0f4` | 键盘 `:focus-visible` 焦点环 |

**浏览器表面着色**：`::selection`、`caret-color`、滚动条、`text-underline-offset` 与 `font-variant-numeric: tabular-nums` 均纳入暗房色板。

---

## 2. 排版与字号约束

- **正文字体**：`-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif`
- **等宽字体**：`"SF Mono", "JetBrains Mono", ui-monospace, Menlo, Monaco, Consolas, monospace`（**只用于**域名、快捷键、技术栈、坐标与状态数据，不当装饰道具）
- **字号层级（以 4 档主层级为主，快捷键与徽章最小 11px）**：
  1. 主标题：`clamp(32px, 4.5vw, 48px)`，行高 `1.12`，字距 `-0.03em`，纯色实墨（**禁用渐变文字**）
  2. 应用标题：`22px`，字重 `600`，行高 `1.25`
  3. 正文与说明：`14.5px` / `14px`，行高 `1.65`，正文行宽控制在 `56–72ch`
  4. 元信息 / 标签 / 快捷键：`11px–13px`
- **去 AI 味排版禁令**：
  - 标题上方**不加**无意义的英文小眉标（eyebrow / kicker）
  - 版块标题**不加** `01 / 02 / 03` 装饰编号
  - 不使用彩色 emoji 当图标；全站统一使用 `1.5px` 描边的极简几何 SVG 图标

---

## 3. 布局与圆角数学

- **内容最大宽度**：`1080px`，桌面左右留白 `28px`，移动端 `18px`
- **非对称架构**：顶部独立顶栏（品牌状态 + `⌘K` + GitHub + Wayne ID）→ 个人名片主舞台（8/4 非对称分栏）→ 应用展台（Live 主卡突出 + Soon 虚线克制态）→ 架构与身份收口单行条 → 备案页脚
- **圆角与层级**：
  - 外层卡片圆角 `16px`，桌面内边距 `28px`（移动端 `22px`）；内部子块圆角取 `8px–10px`
  - 卡片只用 `1px solid var(--border)` 表达层次，不叠宽软阴影做“幽灵卡片”
  - 禁止卡片套卡片（无嵌套阴影容器）

---

## 4. 动效工程（对齐 `emil-design-eng`）

- **唯一核心动效时刻（Authored Moment）**：背景原生 Canvas 交互点阵场——采用**阻尼弹簧物理插值**追踪指针位置，支持**光标拖动产生引力涟漪与速度尾迹**，鼠标静止时自动收敛休眠以降低 CPU/GPU 占用。
- **高频快捷键零动画**：`⌘K` 命令面板开启/关闭 `0ms` 即时响应（Raycast 原则），绝不拖慢键盘流。
- **按压与悬停手感**：
  - 可点击按钮与卡片统一 `:active { transform: scale(0.97); }`
  - 自定义曲线 `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`，时长严格 `140ms–220ms`
  - **禁止** `transition: all`，必须显式声明过渡属性
  - 所有 hover 动效与指针聚光灯统一包裹在 `@media (hover: hover) and (pointer: fine)` 中
- **无障碍降级**：`@media (prefers-reduced-motion: reduce)` 下关闭点阵动态循环与位移过渡，仅保留静态微弱点阵与颜色反馈。

---

## 5. 数据驱动与边界红线

1. **零构建直发**：纯静态 `index.html` + `styles.css` + `app.js` + `tools.json`，Caddy `file_server` 直接伺服，`git pull` 即生效。
2. **`tools.json` 向下兼容**：必选字段为 `name / desc / url / status / order`；可选增强字段为 `enName / tag / accent / stack / highlights / sso`。
3. **身份边界**：`id/` 目录与本地数据保持独立；门户前端仅提供统一的「Wayne ID」入口位与说明面板，待云服务器 Agent 收口登录后直接接入。
4. **合规信息**：页脚永久保留 `鄂ICP备2026071446号-1`（链接至 `https://beian.miit.gov.cn/`）。
