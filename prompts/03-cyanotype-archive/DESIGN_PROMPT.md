# Wayne Studio V2 — Prussian Cyanotype Archive

Build a zero-build, native HTML/CSS/JS personal digital studio portal for **Wayne Studio** (`wayne-apps.online`) styled as a 19th-century **Prussian Cyanotype Archive** (`Craft + Lab + Identity`).

## Visual Direction
- **Medium**: Anna Atkins-inspired Prussian-blue cyanotype sun-prints (`#0E3A6E` to `#1B5299`) paired with warm archival cotton rag paper (`#F8F6F0` / `#FFFFFF`) and crisp white photogram silhouettes.
- **Art Plates (4 text-free, UI-free plates in `assets/art/03-cyanotype-archive/`, detailed prompts in `ART_PROMPTS.md`)**:
  1. `hero-cyanotype.jpg` (16:9): deep luminous Prussian-blue emulsion with pure-white fern fronds and minimalist drafting compass arcs in the lower corners, leaving a vast calm blue center.
  2. `works-cyanotype.jpg` (16:9): hand-coated deckle-edge Prussian blue on warm ivory paper with crisp white ginkgo leaf, folded paper planes, and minimalist ruler ticks along the lower-left.
  3. `lab-cyanotype.jpg` (4:3): upper-half botanical specimen & blueprint compass circles over deep Prussian blue, calm lower half for the studio lab card.
  4. `twilight-cyanotype.jpg` (16:9): velvety midnight Prussian-blue wash with a single crisp white celestial arc and horizon meridian lines.
- **Typography & Surface Discipline**: High-contrast editorial serif for titles and frameless numbers; crisp sans-serif + tabular monospace for archival metadata. Subtle scroll parallax (`±18px`, `prefers-reduced-motion` aware). Zero neon glows, zero purple gradients, zero fake screenshots.

## Four-Section Structure & Real Content
1. **Top Nav & Hero**: Deep Prussian-blue hero with crisp pure-white headline (`独立制作，安静生长。`), subtle white-ink Kinetic Canvas dots, and a warm cotton-paper floating `tools.json` studio desk straddling the cyanotype frame.
2. **Selected Works**: Hand-coated deckle-edge cyanotype frame showcasing live apps from `tools.json` while preserving independent product identities (**发票盒** warm paper + crimson; **日课** sage green + warm white).
3. **Ongoing Explorations & Principles**: Cyanotype botanical specimen frame presenting **ming** and **AI 潮牌娃娃 · PLUSH.AI**, paired with studio principles on warm cotton paper and frameless editorial metrics (`0` / `2` / `1`).
4. **Twilight Closing CTA & Borderless Cotton-Paper Footer**: Midnight cyanotype meridian band for `Wayne ID` (`id.wayne-apps.online`) & `⌘K`, followed by a calm borderless `#F8F6F0` footer with GitHub source and `鄂ICP备2026071446号-1`.

## Engineering & Verification Constraints
- Keep native zero-build HTML/CSS/JS (`tools.json` fetched with `cache: "no-store"`), `Wayne ID` session check (`/api/session`, `credentials: "include"`), `0ms` `⌘K` keyboard launcher, and subtle scroll parallax (`±18px`, `prefers-reduced-motion` aware).
- **Missing-Asset Guardrail**: If any plate under `assets/art/03-cyanotype-archive/` is missing, NEVER fabricate hand-coded SVG ferns or vector silhouettes to fake cyanotype photograms; gracefully fall back to the pure deep Prussian-blue (`#0E3A6E`) and warm cotton rag (`#F8F6F0`) CSS palette until real art plates are supplied.
- Verify real browser rendering at desktop (`1440×900`) and mobile (`390×844`) with zero overflow.
