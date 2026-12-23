# Wayne Studio V2 — Kinetic Obsidian (Bento Cockpit Edition)

Build a zero-build, native HTML/CSS/JS personal digital studio portal for **Wayne Studio** (`wayne-apps.online`) in a cold, restrained obsidian engineering aesthetic — using a **dedicated Bento Cockpit layout skeleton** (`prompts/02-kinetic-obsidian/layout.html`) distinct from the vertical gallery editions.

## Visual Direction
- **Medium**: Matte deep obsidian canvas (`#090a0d`), crisp elevated dark zinc surfaces (`#111318` / `#161922`), hairline borders (`rgba(255, 255, 255, 0.08)`), high-contrast alabaster typography (`#eef2f8`), and a single emerald live-status pulse (`#34d399`).
- **Interactive Background**: Full-viewport HTML5 Canvas spring-physics dot-matrix responding smoothly to pointer glide and click/drag ripples (`prefers-reduced-motion` aware).
- **Typography**: Crisp geometric sans-serif + tabular monospace for system metadata, domain slugs, and keyboard shortcuts (`⌘K`). Zero purple neon gradients, zero heavy glass blur, zero decorative clutter.

## Dedicated Skeleton & Shared Data Contract (求同存异)
Unlike the four-band vertical scroll gallery used by the art-plate editions, Edition 02 mounts a dense **asymmetric 2-column Bento Engineering Cockpit** (`1.38fr / 0.82fr`) so all live applications, telemetry, and lab controls are immediately reachable above the fold:
1. **Compact Command Header**: Left-aligned studio status bar with inline `⌘K` launcher and Prompt drawer trigger.
2. **Primary Left Column**: Live-filterable `tools.json` launcher desk + compact Selected Works inspector preserving **发票盒** (`crimson`) and **日课** (`jade`) independent identities.
3. **Secondary Right Column**: 3-tile tabular telemetry strip (`0` 框架依赖 / `2` 已上线应用 / `1` Wayne ID), interactive Lab switcher (**ming**, **AI 潮牌娃娃 · PLUSH.AI**), and compact Wayne ID & engineering principles dock.

## Engineering Constraints
- Native zero-build HTML/CSS/JS, shared data slots (`tools.json` with `cache: "no-store"`, `/api/session` with `credentials: "include"`), `0ms` `⌘K` launcher, and `鄂ICP备2026071446号-1` preserved in footer.
