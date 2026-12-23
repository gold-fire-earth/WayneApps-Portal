# Wayne Studio V2.1 — Contemporary Woodblock Atelier

Build a zero-build, native HTML/CSS/JS personal digital studio portal for **Wayne Studio** (`wayne-apps.online`) — an independent developer's Hybrid studio (`Craft + Lab + Identity`).

## Visual Direction (V2.1 Master Color DNA)
- **Medium**: Contemporary Japanese shin-hanga woodblock print on luminous handmade mulberry washi paper (`#F4F8FB` → `#C5DDEF`), deep abyssal ink-indigo & Prussian blue (`#040F20` → `#12396B`), and hand-stamped weathered terracotta-vermilion (`#C84231`, strictly ~1% UI accent).
- **Art Plates (4 main plates + 2 minimalist spot vignettes in `assets/art/01-woodblock-atelier/`, full specs in `ART_PROMPTS.md`)**:
  1. `hero-waves.jpg` (16:9): luminous icy-white to pale cerulean sky, weathered terracotta sun upper-right, deep ink-indigo rolling waves across the bottom 44%.
  2. `lab-pine.jpg` (4:3): frosty-white washi coastal black pine upper-left + distant terracotta sun mid-right + vast uncluttered lower 50% for the floating lab card.
  3. `twilight-moon.jpg` (16:9): deep midnight-indigo stormy swells with sea-mist terracotta dusk sun & water reflections.
  4. `footer-headland.jpg` (21:9): symmetrical twin black-pine rocky headlands embracing central Prussian-blue waves + centered low terracotta sun as the architectural finale above the footer.
  5. `spot-tools.jpg` & `spot-lantern.jpg` (1:1): ultra-minimalist printmaking tools & coastal lantern vignettes rendered with `mix-blend-mode: multiply` so the paper blends seamlessly onto white-wall gallery sections.
- **White-Wall Breathing Rhythm**: Keep the Selected Works section on an airy gallery white wall (`#FAFBFD` / `#FFFFFF`) accented by `spot-tools.jpg`, creating a clear light-and-dark symphony: Luminous Hero → White-Wall Works + Spot Vignette → Coastal Pine Lab + Lantern Vignette → Midnight Twilight CTA → Symmetrical Twin-Pine Headland Finale → Borderless White Footer.

## Four-Section Structure & Real Content
1. **Top Nav & Hero**: Transparent header (`Wayne Studio`, `作品 / 实验室 / 理念`, `展陈 / Prompt`, `⌘K`, `Wayne ID`). Sky-only subtle Kinetic Canvas spring dot-matrix (`prefers-reduced-motion` aware). Centered manifesto headline + floating interactive `tools.json` studio desk straddling sky and waves.
2. **Selected Works (Gallery White Wall + `spot-tools.jpg`)**: Interactive switcher showcasing live apps from `tools.json`, preserving independent product identities without fake screenshots:
   - **发票盒** (`//fapiaohe.wayne-apps.online`): warm paper ledger surface + crimson accent.
   - **日课** (`//health.wayne-apps.online`): sage green + warm white natural log aesthetic.
3. **Ongoing Explorations & Principles (`lab-pine.jpg` + `spot-lantern.jpg`)**: Interactive lab card presenting **ming** and **AI 潮牌娃娃 · PLUSH.AI**, paired with studio principles, the `spot-lantern.jpg` vignette (`mix-blend-mode: multiply`), and three frameless large serif metrics: `0` (外部框架依赖), `2` (已上线独立应用), `1` (统一 Wayne ID).
4. **Twilight Closing CTA + Twin-Pine Headland Finale + Borderless White Footer**: `Wayne ID` (`id.wayne-apps.online`) & `⌘K` over `twilight-moon.jpg`, followed by the wide `21:9` `footer-headland.jpg` architectural finale and borderless `#FFFFFF` footer with GitHub source and `鄂ICP备2026071446号-1`.

## Engineering & Verification Constraints
- Keep native zero-build HTML/CSS/JS (`tools.json` fetched with `cache: "no-store"`), `Wayne ID` session check (`/api/session`, `credentials: "include"`), `0ms` `⌘K` launcher, and subtle scroll parallax (`±18px`, `prefers-reduced-motion` aware).
- **Missing-Asset Guardrail**: If any plate under `assets/art/01-woodblock-atelier/` is missing, NEVER fabricate hand-coded SVG landscapes or vector waves; gracefully fall back to the pure washi & ink-indigo CSS color palette until real plates are supplied.
- Verify real browser rendering at desktop (`1440×900`) and mobile (`390×844`) with zero overflow.
