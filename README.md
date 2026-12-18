# WayneApps Portal

`www.wayne-apps.online` 的个人数字名片与应用总台：纯静态、零构建步骤，改完文件刷新即生效。

> 开源仓库：[gold-fire-earth/WayneApps-Portal](https://github.com/gold-fire-earth/WayneApps-Portal)

## 它和子应用是什么关系

**独立项目，互不依赖代码。** 门户负责「个人名片展示 + 应用入口总台 + 统一身份入口引导」，各业务应用独立运行与部署。

```
浏览器
  │
  ├──► https://www.wayne-apps.online      (本仓库：Caddy file_server 静态伺服)
  ├──► https://fapiaohe.wayne-apps.online (Invoice_Management · FastAPI + Vue 3)
  ├──► https://health.wayne-apps.online   (Health Tracker 日课 · React 18 PWA，Soon)
  └──► https://id.wayne-apps.online       (统一身份服务：登录 / 登记入住 / 会话 / OAuth2 PKCE)
```

两边的唯一耦合是 `tools.json` 里的声明条目。任何一个应用升级或重启，门户与其他应用照常访问。

## 文件结构

```
index.html    语义化页面结构（个人名片 + 应用展台 + ⌘K 启动器 + Wayne ID 说明面板）
styles.css    Kinetic Obsidian 设计系统样式表（暗房色板、响应式、动效降级）
app.js        弹簧物理 Canvas 点阵场、tools.json 动态渲染、零延迟 ⌘K 快捷键启动器
tools.json    应用清单（唯一数据源，cache: "no-store"）
DESIGN.md     Kinetic Obsidian 设计规范与去 AI 味约束
id/           独立统一身份服务（Python stdlib，部署静态站时需在 Caddy 屏蔽 /id/*）
```

## 本地预览

`tools.json` 通过 `fetch` 加载，直接双击 `index.html` 会被浏览器拦，起一个本地静态服务即可：

```bash
cd WayneApps-Portal
python3 -m http.server 8080
# 打开 http://localhost:8080
```

## 新增或更新应用

只改 `tools.json`，不用动 HTML/JS：

| 字段 | 必填 | 说明 |
|---|---|---|
| `name` | 是 | 应用中文名 |
| `desc` | 是 | 简短定位说明 |
| `url` | 否 | 协议相对链接 `//<name>.wayne-apps.online` |
| `status` | 是 | `live` 可点击进入；`soon` 渲染为虚线筹备态 |
| `order` | 是 | 数字，越小越靠前 |
| `enName` | 否 | 英文副标题 |
| `tag` | 否 | 分类标签（未填 `stack` 时兜底显示） |
| `glyph` | 否 | 卡片左上角单字印记 |
| `accent` | 否 | 产品主题印记色：`crimson`（发票盒）或 `jade`（日课） |
| `stack` | 否 | 技术栈数组，如 `["FastAPI", "SQLite WAL", "Vue 3"]` |
| `highlights` | 否 | 核心能力一句话摘要 |
| `sso` | 否 | 身份接入状态说明（`soon` 状态卡片底部展示） |

## 部署（服务器侧）

约定 checkout 在 `/srv/apps/portal`：

```bash
cd /srv/apps/portal && git pull
# 纯静态，无需构建与重启；Caddy 的 www 站点 root 指向该目录
# 注意：Caddy 侧需继续屏蔽 /id/*，避免暴露统一身份服务源码与本地数据
```

## 设计与约束

详见 [DESIGN.md](DESIGN.md)。核心原则：零构建、零重型组件库、原生弹簧点阵交互、零延迟 `⌘K` 启动器、严格对比度与无障碍降级。
