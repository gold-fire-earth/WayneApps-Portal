# WayneApps Portal（Wayne Studio）

`www.wayne-apps.online` 的独立数字工作室门户与应用入口：纯原生 HTML / CSS / JavaScript、零构建步骤、开放式提示词展陈驱动，`git pull` 即生效。

> 开源仓库：`github.com/gold-fire-earth/WayneApps-Portal`

## 它和子应用是什么关系

**独立项目，互不依赖代码。** 门户负责「工作室介绍 + 开放式提示词展陈 + 已上线应用入口 + 在研实验展示 + 统一身份引导」，各业务应用独立运行与部署。

```text
浏览器
  │
  ├──► www.wayne-apps.online      (本仓库：Caddy file_server 静态伺服)
  ├──► fapiaohe.wayne-apps.online (Invoice_Management 发票盒 · FastAPI + Vue 3 · Live)
  ├──► health.wayne-apps.online   (Health Tracker 日课 · React 18 PWA · Live)
  └──► id.wayne-apps.online       (统一身份服务：登录 / 注册 / 会话 / OAuth2 PKCE / 门户主题可见性)
```

## 文件结构

```text
index.html        语义化页面结构（Hero 工作台 + 作品展台 + 实验室与理念 + 尾屏 + 展陈抽屉 + ⌘K）
styles.css        多展陈样式表（和纸木刻 / 黑曜石工作台 / 普鲁士蓝晒 / 卡带孔版 + 克制滚动视差）
app.js            展陈加载与管理员可见性控制、弹簧物理 Canvas、tools.json 渲染、⌘K 启动器
tools.json        已上线应用清单（唯一业务数据源，cache: "no-store"，含卡带封面与 BGM 配置）
prompts/          开放式提示词展陈库（manifest.json + 各版本 DESIGN_PROMPT.md / 独立 layout.html）
assets/art/       按主题分层的背景原稿与外包出图单卡（01-woodblock-atelier/、03-cyanotype-archive/、04-cassette-riso/）
assets/audio/     主题与子应用配套音频（04 卡带孔版背景音及 tools.json 绑定的应用 BGM）
DESIGN.md         多展陈设计架构、五步工作流与工程边界
id/               独立统一身份服务（Python stdlib，部署静态站时需在 Caddy 屏蔽 /id/*）
```

## 五步设计工作流（含外包出图分工）

本仓库所有视觉改版与新主题共创，统一遵循以下五步法（详见 [DESIGN.md](DESIGN.md) 与 [prompts/README.md](prompts/README.md)）：

1. **寻找真正优秀的设计案例**：不急着自己发明视觉风格，先从成熟案例中找到值得研究的设计。
2. **分析视觉结构**：研究它的构图、排版、色彩、空间、交互和内容组织。
3. **精简高密度提示词 + 外包出图单卡分离**：产出网页母版 `DESIGN_PROMPT.md` 与单图出图卡 `ART_PROMPTS.md`（支持外包给 Nano Banana / GPT Image 等生图工具多轮抽卡，抽完直接覆盖 `assets/art/<edition>/` 对应文件名即可，无需改代码）。
4. **直接生成可运行原型**：不再用大量静态概念图替代真实网页。
5. **浏览器实测和审美评审**：看真实页面，比较实际效果，再决定是否修改。

## 管理员与访客的主题切换权限

- **管理员登录（`role === "owner"`）**：可预览全部展陈主题，并在右上角「展陈 / Prompt」抽屉或 `id.wayne-apps.online/admin` 后台中设置「访客可见」主题及「默认主题」，一键保存至 `id.wayne-apps.online/api/portal/editions`。
- **其他用户与未登录访客**：仅能看到并主动切换管理员已勾选开放的主题。

## 本地预览

```bash
cd WayneApps-Portal
python3 -m http.server 8787
# 浏览器打开本地 127.0.0.1:8787
# 可通过 ?edition=cyanotype-archive、?edition=kinetic-obsidian 或 ?edition=cassette-riso 直达指定展陈
```

## 部署（服务器侧）

约定 checkout 在 `/srv/apps/portal`：

```bash
cd /srv/apps/portal && git pull
# 静态前端直接生效；若更新了 id/app.py，需重启 id.wayne-apps.online 服务
# Caddy 侧需继续屏蔽 /id/*，避免暴露统一身份服务源码与本地数据
```
