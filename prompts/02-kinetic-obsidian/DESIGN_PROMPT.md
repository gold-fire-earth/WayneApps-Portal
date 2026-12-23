# Wayne Studio V1 — Kinetic Obsidian

Build a zero-build, native HTML/CSS/JS personal digital studio portal for **Wayne Studio** (`wayne-apps.online`) in a cold, restrained obsidian engineering aesthetic.

## Visual Direction
- **Medium**: Matte deep obsidian canvas (`#090a0d`), crisp elevated dark zinc surfaces (`#111318` / `#161922`), hairline borders (`rgba(255, 255, 255, 0.08)`), high-contrast alabaster typography (`#eef2f8`), and a single emerald live-status pulse (`#34d399`).
- **Interactive Background**: Full-viewport HTML5 Canvas spring-physics dot-matrix responding smoothly to pointer glide and click/drag ripples (`prefers-reduced-motion` aware).
- **Typography**: Crisp geometric sans-serif + tabular monospace for system metadata, domain slugs, and keyboard shortcuts (`⌘K`). Zero purple neon gradients, zero heavy glass blur, zero decorative clutter.

## Structure & Real Content
1. **Top Nav & Hero**: Minimal floating header with live status dot, `展陈 / Prompt` switcher, `⌘K` launcher, and `Wayne ID` session status. Hero introduces Wayne Studio alongside an interactive live-filterable `tools.json` launcher desk.
2. **Selected Works**: Data-driven showcase from `tools.json` preserving each product's distinct accent identity — **发票盒** (`crimson`) and **日课** (`jade`) — without fabricated screenshots.
3. **Ongoing Explorations & Principles**: Honest Lab showcase (**ming**, **AI 潮牌娃娃 · PLUSH.AI**) paired with studio engineering tenets and frameless tabular metrics (`0` 外部框架 / `2` 上线应用 / `1` 统一身份).
4. **Closing CTA & Footer**: Quiet dark closing band for `Wayne ID` (`id.wayne-apps.online`) and `⌘K`, followed by a minimal footer with GitHub source and `鄂ICP备2026071446号-1`.

## Engineering Constraints
- Native zero-build HTML/CSS/JS, `tools.json` (`cache: "no-store"`), `/api/session` (`credentials: "include"`), and `0ms` `⌘K` launcher.
