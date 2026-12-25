# Wayne Studio · Open Design Prompts Collection

这里存放 **Wayne Studio** 门户的开放式视觉母版提示词。前端通过读取 `prompts/manifest.json` 动态加载展陈版本，访客可在右上角「展陈 / Prompt」抽屉或 `⌘K` 中实时查阅 `DESIGN_PROMPT.md` 并切换整站视觉风格；管理员（`Wayne ID` 角色 `owner`）可勾选哪些主题对访客公开。

## 五步共创工作流（含外包出图分工）

1. **寻找真正优秀的设计案例**：不急着自己发明视觉风格，先从成熟案例中找到值得研究的设计。
2. **分析视觉结构**：研究它的构图、排版、色彩、空间、交互和内容组织。
3. **精简高密度提示词 + 外包出图单卡分离**：
   - 本目录下沉淀 `prompts/<nn>-<slug>/DESIGN_PROMPT.md`（网页结构、交互与工程约束）。
   - 配套图片目录 `assets/art/<nn>-<slug>/ART_PROMPTS.md` 沉淀每张背景图的精确英文提示词，可直接外包给 **Nano Banana / GPT Image / Midjourney** 等专业生图模型多轮抽卡，选中后覆盖对应文件名即刻生效。
4. **直接生成可运行原型**：直接落进门户原生 HTML / CSS / JS，不再用大量静态概念图替代真实网页。
5. **浏览器实测和审美评审**：在桌面与移动端真机视口里看实际效果，再决定微调或开放给访客。

## 当前收录

- `01-woodblock-atelier/DESIGN_PROMPT.md` — **和纸木刻（木刻新版画）** · 资产目录：`assets/art/01-woodblock-atelier/`
- `02-kinetic-obsidian/DESIGN_PROMPT.md` — **黑曜石工作台（独立骨架）** · 独立布局：`prompts/02-kinetic-obsidian/layout.html` · 纯原生 Canvas
- `03-cyanotype-archive/DESIGN_PROMPT.md` — **普鲁士蓝晒（默认展陈）** · 资产目录：`assets/art/03-cyanotype-archive/`
- `04-cassette-riso/DESIGN_PROMPT.md` — **卡带孔版（独立骨架）** · 独立布局：`prompts/04-cassette-riso/layout.html` · 资产目录：`assets/art/04-cassette-riso/`（配套音频：`assets/audio/`）
