# DESIGN.md — Wayne Studio Portal（开放式提示词展陈架构）

**Wayne Studio**（`www.wayne-apps.online`）是一个独立开发者的个人数字工作室门户（定位为 `Hybrid: Craft + Lab + Identity`），汇聚已上线独立应用、在研实验项目、开放式提示词展陈库与 `Wayne ID` 统一身份入口。

从 V2 开始，门户采用 **Prompt-Driven Multi-Edition（提示词驱动的多展陈架构）**：`prompts/manifest.json` 与各版本目录下的 `DESIGN_PROMPT.md` 是前端视觉呈现的唯一真实来源，而各主题的视觉原稿与外包出图单卡 `ART_PROMPTS.md` 按主题分层存放在 `assets/art/<edition>/`。

---

## 1. 五步设计工作流（含外包出图分工）

任何新展陈主题或视觉改版，统一遵循以下五步法：

1. **寻找真正优秀的设计案例**
   不急着自己发明视觉风格，先从成熟案例中找到值得研究的设计。
2. **分析视觉结构**
   研究它的构图、排版、色彩、空间、交互和内容组织，并映射到本项目真实内容。
3. **精简高密度提示词 + 外包出图单卡分离**
   - `prompts/<nn>-<slug>/DESIGN_PROMPT.md`：只写必要的品牌信息、内容、交互和工程约束，用于生成网页代码。
   - `assets/art/<nn>-<slug>/ART_PROMPTS.md`：每张背景画幅的精确出图提示词（画幅比例、色值、留白安全区、目标文件名），可直接外包给 **Nano Banana / GPT Image / Midjourney** 等专业生图模型多轮抽卡，选中后覆盖对应文件名即刻生效，无需修改代码。
4. **直接生成可运行原型**
   不再用大量静态概念图替代真实网页，直接以原生 HTML / CSS / JS 落地可交互版本。
5. **浏览器实测和审美评审**
   看真实页面（桌面 `1440×900` 与移动端 `390×844`），比较实际效果，再决定是否修改。

---

## 2. 开放式提示词展陈体系与权限控制

门户通过 `prompts/manifest.json` 加载全部展陈版本，访客可在顶栏「展陈 / Prompt」抽屉或 `⌘K` 实时查阅原稿并切换皮肤（支持 `localStorage` 记忆与 `?edition=<id>` 直链）：

| 编号 | Edition ID | 名称 | 视觉媒介与色板 | 骨架与资产目录 |
| :--- | :--- | :--- | :--- | :--- |
| `01` | `woodblock-atelier` | **和纸木刻** | 高透光和纸 `#F4F8FB` · 墨蓝卷浪 `#12396B` · 印泥朱砂 `#C84231` | 画廊骨架 · `assets/art/01-woodblock-atelier/` |
| `02` | `kinetic-obsidian` | **黑曜石工作台**（独立骨架） | 深空黑曜石 `#090a0d` · Bento 双栏控制台 · 全域弹簧点阵 | `prompts/02-kinetic-obsidian/layout.html` |
| `03` | `cyanotype-archive` | **普鲁士蓝晒** | 深普鲁士蓝晒 `#0E3A6E` · 暖白棉纸 `#F8F6F0` · 植物反白剪影 | 画廊骨架 · `assets/art/03-cyanotype-archive/` |
| `04` | `cassette-riso` | **卡带孔版**（默认 · 独立骨架） | 暖米纸孔版印刷 `#F6F2E9` · 深墨青 `#1B3B48` · 芥末黄 `#D9A441` · 珊瑚红 `#F0544F` | `prompts/04-cassette-riso/layout.html` · `assets/art/04-cassette-riso/` · `assets/audio/` |

> **模块化解耦约定（04 卡带孔版）**：`tools.json` 支持为每个已上线应用声明 `slogan`、卡带封面 `cover`（如 `assets/art/04-cassette-riso/cart-*.webp`）与配套 `bgm`（`assets/audio/bgm-*.mp3`），新增应用只需补充一条数据即可自动挂入卡带货架，无需修改展陈骨架代码。

### 管理员与访客的主题可见性权限
- **访客与普通成员**：仅能看到并切换管理员已开放的主题列表（由 `id.wayne-apps.online/api/portal/editions` 下发，离线或本地预览时兜底读取 `prompts/manifest.json` 中的 `public` 字段）。
- **管理员（`Wayne ID` 角色为 `owner`）**：登录后可浏览并试切全部主题（含未公开主题），并在 Prompt 展陈抽屉或 `id.wayne-apps.online/admin` 中直接配置「访客可见」与「默认主题」，一键持久化到统一身份服务数据库。

---

## 3. 跨展陈不变的硬性设计原则

- **独立子产品身份不可抹平**：**发票盒**始终保留暖纸账簿与朱红点缀，**日课**始终保留鼠尾草绿与暖白自然记录感。
- **拒绝虚构内容**：不使用虚构产品截图、虚假遥测数据、虚构合作方 Logo 条或无意义英文装饰徽章。
- **求同存异与克制动效**：各主题共享数据与功能槽位（`tools.json`、`⌘K`、`Wayne ID`），允许按视觉媒介定制独立骨架；滚动动效仅做无回弹单次轻缓沉降，自定义指针保留原生系统光标，并在 `@media (prefers-reduced-motion: reduce)` 下完全关闭。
- **工程与合规边界**：纯原生零构建、`tools.json`（`cache: "no-store"`）、`0ms` `⌘K` 启动器、Caddy 侧屏蔽 `/id/*`、页脚永久保留 `鄂ICP备2026071446号-1`。
