# 设计规范

门户的定位是「个人工具总台」，气质偏**印刷品/旧报纸**：安静、克制、信息优先，
不是 SaaS 落地页。以下 token 和规则用于保持各页面一致；改视觉前先看这里。

## 颜色

| Token | 值 | 用途 |
|---|---|---|
| `--paper` | `#f7f4ed` | 页面底色（陈年纸） |
| `--ink` | `#1c1a17` | 主文字、粗分隔线 |
| `--ink-soft` | `#5c564c` | 次级文字、说明 |
| `--rule` | `#d8d0c0` | 发丝线、卡片描边 |
| `--seal` | `#b23a2f` | 印章红，只用于状态/强调，少量 |
| `--card` | `#fffdf8` | 卡片面 |

深色模式尚未在门户启用；如要加，按发票盒的 token 映射（纸→深褐、墨→米白）。

## 字体

```
标题： "Songti SC", "Noto Serif CJK SC", "Source Han Serif SC", Georgia, serif
正文： -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif
```

- 大标题用衬线，字号 `clamp(38px, 7vw, 64px)`，行高 1.02
- 卡片标题衬线 24px / 600；正文无衬线 15px，说明文字 13.5px
- 元信息（日期、分类、状态）10~12px，`letter-spacing: .12em~.18em`

## 间距与尺寸

- 间距阶梯：4 / 8 / 12 / 18 / 24 / 32 / 48 / 72
- 内容最大宽度 `980px`，左右留白桌面 24px、移动 18px
- 卡片网格：`repeat(auto-fill, minmax(260px, 1fr))`，间距 18px
- 卡片内边距 22px；圆角原则上 0（印刷品不用圆角），确需可用 2px

## 线条与层次

- 报头：底部 `3px double` 墨色；版块标题右侧接 1px 发丝线
- 卡片：1px `--rule` 描边 + 顶部 3px 墨线；占位卡用虚线
- 阴影只在 hover 出现：`0 10px 24px rgba(28,26,23,.08)`，配合 `translateY(-2px)`
- 禁止渐变、玻璃拟态、大面积色块、彩色阴影

## 动效

- 只做 hover 反馈：150ms ease，位移不超过 2px
- 不加进场动画、滚动动画；尊重 `prefers-reduced-motion`
- 焦点态必须可见：`outline: 2px solid var(--ink); outline-offset: 2px`

## 响应式

- 断点 640px（门户）/ 720px（发票盒）
- 移动端：单列卡片、字号最小 12px、点击区域不小于 40px
- 不做横向滚动；长标题允许换行

## 文案与信息

- 中文为主，标题可配小号英文标签（字距拉开）
- 状态用 Live / Soon 两档，不用“敬请期待”等冗词
- 一个工具一句话说清用途，不堆功能列表

## 禁止

- 不引组件库 / UI 框架
- 不用彩色 emoji 当图标（用单字 glyph 或线性图标）
- 不用原生 `<select>` 做自定义下拉
- 不把印章红当普通强调色大面积使用
