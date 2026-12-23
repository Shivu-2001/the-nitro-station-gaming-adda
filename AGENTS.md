# AGENTS.md

Project-specific guidance for AI coding agents.

<!-- ASTRYX:START -->
Astryx v0.7.19 · 174 components
CLI: run every command as `bunx astryx <cmd>` (shown below as `astryx ...`).

SETUP (once, in app entry e.g. main.tsx) — without these, components render unstyled:
  import "@astryxdesign/core/reset.css";
  import "@astryxdesign/core/astryx.css";

WORKFLOW — start every page from a template, never from scratch:
1. `astryx build "<idea>"` — names the template to scaffold from and the parts it lacks.
2. `astryx template <name> <path>` — scaffold it; keep its frame, gap and padding; replace the content.
3. `astryx component <Name>` to read props before using one; `astryx template <Block>` prints a block example to read for a part it lacks. Astryx names differ from other libraries: buttons, badges, tokens and tabs take their text in `label` (Text, Heading and Link take children), booleans start with `is` or `has` (`isOpen`, `isDisabled`), and every input takes `value` and `onChange`.
Changing an existing page? Keep it: skip step 2 and add components inside its sections; read a block example when it helps.
Before you deliver a build, run `astryx doctor --built <dir>`; don't deliver it if it fails.
When asked to share a page as one file, run `astryx experimental export <page.tsx>`: the file opens anywhere and its controls work; `--reverse` gets the source back.

RULES:
- No <div> — components handle all layout and spacing.
- Read `astryx docs layout` before changing a template's frame.
- Dense data = rows (Table, List/Item), not Card-wrapped lists. Badge = counts only.
- Style with component props first, then Tailwind utilities backed by tokens. No raw hex/px.
- Palettes and custom colors go through the theme, never :root overrides; so does a denser or roomier app, never gap and padding changes page by page. A change to one kind of part (the sidebar, its selected item, the gaps in a form) is a theme change too, not props on one page. Run `astryx theme add <slug>` to import; in code, extend an imported theme to customize it; `theme eject <slug>` only forks source. See `astryx docs theme`.
- SELF-CHECK: re-read the file; replace any style={{…}}, raw <div>/<span>, imported .css/@apply, or hardcoded/arbitrary value (bg-[#fff], p-[13px]) with the component or a token-backed utility.

`astryx help` lists every command. Key ones beyond the workflow:
  search "<query>"   find any component / hook / doc / template
  discover <words>   integrations you could add
  docs <topic>       getting-started, principles, tokens, theme … (`astryx docs` lists all)
  docs cli           commands and API reference
  docs authoring     build an integration package, and every field it holds
  upgrade --from <old version> --apply   run after a dependency bump
To remove this block, run `astryx init --remove-agents`, which removes it from the agent files at the project root and in the folder you run it in; from any other file it leaves, delete everything from ASTRYX:START to ASTRYX:END.
<!-- ASTRYX:END -->

<!-- UNSLOP:START -->
## Unslop Agent Skill (UI Design & Polish Workflow)

Installed from `https://github.com/heydamir/unslop` (created by Damir Sokolovsky / `@heydamir`, licensed under CC BY 4.0 — keep attribution in any copy or adaptation).

- **Skill entry point**: `.agents/skills/unslop/SKILL.md`
- **Supporting references**:
  - `.agents/skills/unslop/references/signs.md` (slop audit checklist & fixes)
  - `.agents/skills/unslop/references/tokens.md` (spacing, neutral ramps, accents, type scale, radii, motion tokens)
  - `.agents/skills/unslop/references/visuals.md` (hero scenes, product previews, object renders, prompt recipe)
  - `.agents/skills/unslop/references/effects.md` (glyph, halftone, dithering, duotone treatments)
  - `.agents/skills/unslop/references/refs.md` (finished reference screens in `references/refs/*.webp`)
  - `.agents/skills/unslop/references/rtl.md` and `.agents/skills/unslop/references/cjk.md` (RTL & CJK typography/layout overrides)
- **Utility scripts**: `.agents/skills/unslop/scripts/snapshot.mjs`, `story.mjs`, `story-path.mjs` (optional Playwright/ffmpeg capture and story video tools)

### When to apply
Whenever asked to build, redesign, polish, clean up, or improve any UI screen or component in this project, consult `.agents/skills/unslop/SKILL.md` and its relevant reference files before editing, and apply the Unslop methodology below.

### Core Workflow & Rules
1. **Audit first (`references/signs.md`)**: Inspect rendered output and code for signs of AI slop. Classify honestly as **Heavy slop** (full 9-pass redesign), **Light slop** (polish mode—fix only audit findings and preserve real brand), or **No slop** (never redesign a good screen just to make it different). Read `rtl.md` or `cjk.md` first for RTL/CJK screens.
2. **Define Direction (5 lines before editing)**: Derive from the product itself (never from generic trends): **Product** (one plain sentence), **Character** (2–3 concrete words; avoid `clean`, `modern`, `sleek`, `minimal`, `premium`), **World** (material/place guiding neutral tint, accent, and visual), **Moments** (1–2 rich focal elements carrying color/craft while chrome stays quiet), and **Signature** (one consistent product-specific detail). Keep existing real brand assets.
3. **Execute 9 redline passes in order** (`references/tokens.md`):
   - **Spacing**: Strict 4px grid; equal elements share height/padding/gap; tighter space inside groups than between groups; aligned icon, label, and number columns; no stray arbitrary values (`mt-[13px]`, `py-[11px]`).
   - **Color**: One neutral ramp tinted toward the world (graphite/warm/ink; keep app/dashboard surfaces neutral), 3 text roles (primary/secondary/muted), 1 restrained accent (≥4.5:1 contrast), hairline borders at 6–10% opacity, depth via surface steps and hairlines on dark themes. Remove hue-to-hue gradients, gradient text, colored glows/shadows, radial blobs, neon borders, and glass-slop cards.
   - **Icons**: Replace UI/label emojis with one consistent line icon set (`lucide-react`), uniform size (16–18px) and stroke (1.5), inheriting secondary/muted text color inside a fixed-width icon box.
   - **Copy**: Specific product-grounded headlines; no exclamation marks, greeting headlines (`Welcome back! 👋`), hype words (`supercharge`, `seamless`, `unlock`, `magic`, `AI-powered`), unverified social-proof claims, trailing periods on short labels/buttons, or noisy `PRO`/`New ✨`/`Beta 🚀` badges. Deltas must state their baseline (`+12% vs last month`).
   - **Type**: Character-appropriate interface family + at most one partner (mono or display); hierarchy from size and color (weights 400–500, 600 rare; avoid 700–900 headings unless part of an existing real brand); sentence case (no uppercase wide-tracked labels); zero or slightly positive tracking on small text; `tabular-nums` with one consistent format; no italic for emphasis.
   - **Layout**: Preserve features and section order; full desktop proportions for apps/dashboards; scene heroes or asymmetric splits with text on calm negative space; 1 primary and at most 1 secondary action; quiet navigation; clean mobile stacking.
   - **Details**: Nested border radii (`inner = outer - padding`, min 4px; not everything a pill); quiet mono counts and keycaps; single-accent purposeful charts; numbers-only stat cards; varied grid widths; hairline active states and clear keyboard focus rings.
   - **Visuals**: Remove decorative filler (glossy 3D blobs, orbs, nebulas, glowing grids, robots/brains); show real product previews or one coherent visual from the product's world blended smoothly into the page background (`references/visuals.md`, `references/refs.md`).
   - **Motion**: Remove meaningless loops (`animate-pulse`/`animate-ping` on non-live UI, breathing glows, parallax, `transition-all`, card `hover:scale`, bouncy springs). Transition only `color`, `background`, `border`, `opacity`, and `transform` with one ease-out curve (`cubic-bezier(0.22, 1, 0.36, 1)`) and purposeful durations (120–180ms feedback, 300–500ms entrances).
4. **Template Check**: Verify that swapping the product name for another product would no longer fit the screen, and confirm every item in `.agents/skills/unslop/SKILL.md` Checklist passes.
<!-- UNSLOP:END -->

<!-- HALLMARK:START -->
## Hallmark Design Skill (v2.0.0 — Anti-AI-Slop Architecture & Quality System)

Installed from `https://github.com/Nutlope/hallmark` (`skills/hallmark/`, MIT License). Original skill files, references, themes, and scripts are preserved intact at `.agents/skills/hallmark/`.

- **Skill entry point**: `.agents/skills/hallmark/SKILL.md`
- **Core references** (`.agents/skills/hallmark/references/`):
  - `direction.md` (custom design direction & material world)
  - `craft.md` (OKLCH color system, contrast, type discipline, spacing, motion, copy craft, section openings, tables/controls)
  - `gates.md` (the 16-rule unwaivable Floor, Reflex, and Finish quality gates)
  - `layout.md` (12-column canvas, type scale, section rhythm, 17 compositions, 8 hero postures)
  - `anatomy.md` (job-first page anatomy: book, visit, buy, try, subscribe, attend, sign up, hire, join, listen)
  - `macrostructures.md` + `macrostructures/` (21 non-repetitive landing-page shapes & 6-axis fingerprint)
  - `themes/` (48 curated OKLCH material themes, `index.json`, and `README.md`)
  - `genres/` (`atmospheric.md`, `editorial.md`, `modern-minimal.md`, `playful.md`)
  - `fonts.md`, `dark-mode.md`, `patterns.md`, `microinteractions.md`, `interaction-and-states.md`, `imagery.md`, `redesign.md`, `flow.md`, `export-formats.md`, `review-hero.md`, `review-finish.md`
- **Executable CLI scripts** (`.agents/skills/hallmark/scripts/`):
  - `node .agents/skills/hallmark/scripts/sloplint.mjs <files...> --genre <genre>` — Static quality gate linter across CSS, JSX/TSX, HTML, and Tailwind classes.
  - `node .agents/skills/hallmark/scripts/theme.mjs <list|deal|check|scaffold|validate|photos>` — Theme catalog browser, rotation dealer, contrast/face checker, and token scaffolder.
  - `node .agents/skills/hallmark/scripts/refcheck.mjs` — Validates skill references and integrity.

### When to Apply
Apply Hallmark whenever creating new pages, components, or UI, or performing UI redesigns/audits in this project. On existing pages, follow `references/redesign.md` (preserve all user content, brand identity, real assets, routes, handlers, and working functionality; never delete features).

### The 16-Rule Unwaivable Floor
Every UI change must honor the Hallmark Floor (`SKILL.md` & `references/gates.md`):
1. **Tokenized color & type (Gate 48, 22)**: Every color and font flows through `:root` / `@theme` OKLCH design tokens—no raw hex/rgb literals (`bg-[#hex]`, `text-[#hex]`) or stock Tailwind swatch defaults.
2. **GPU-safe motion only (Gate 10a)**: Never use `transition: all` / `transition-all`; never animate layout properties (`width`, `height`, `top`, `left`). Transition explicit properties (`color`, `background-color`, `border-color`, `opacity`, `transform`).
3. **Cohesive display typography (Gate 38i, 38iii)**: Never italicize a single word inside a roman heading; never split every heading into two colors for decorative accent. Let scale, weight, and line breaks carry hierarchy.
4. **Safe horizontal containment (Gate 34)**: Set `overflow-x: clip` on `html` and `body` (never `overflow-x: hidden` or `100vw`).
5. **Break-safe grid & display heads (Gate 50)**: Image-bearing grid tracks use `minmax(0, 1fr)`; display headings carry `overflow-wrap: break-word; min-width: 0`.
6. **Instant keyboard focus (Gates 26a, 15)**: Every interactive element has an immediate, un-animated `:focus-visible` outline (`>= 3:1` contrast).
7. **Reduced motion & script-resilient visibility (Gates 27, 62)**: Respect `prefers-reduced-motion: reduce`; never leave elements stuck at `opacity: 0` waiting on JS unless scoped under a `.js` class.
8. **Zero fabricated proof (Gate 46a)**: Never invent metrics, testimonials, logo walls, or fake badges.
9. **No tracked-caps eyebrows or labels (Gates 54, 67)**: Do not put uppercase tracked-out eyebrow labels above headings, table headers, nav links, or tags. Use body face, a step smaller, sentence case, untracked.
10. **Clean copy punctuation & affordances (Gate 63)**: Never use middle-dot-joined meta strings (`A · B · C`), arrows glued to link text (`Explore →`), or decorative status dots beside brand names or static headings.
11. **Zero AI-template clichés (Gates 2a, 4, 29, 30a, 47a)**: No purple-to-blue gradients, card-inside-card nesting, decorative glowing halos/blobs, emojis as icons, or fake drawn browser/OS frames.
12. **Above-the-fold clarity (Gate 44b, 66)**: Hero headline, concise lead line, and primary action are visible at `1280 × 800` without scrolling; no decorative "Scroll to..." cues.
13. **Focused copy density (Gate 58)**: Keep screens crisp and scannable (~80 words per viewport where applicable).
14. **Capped, centered container (Gate 44d)**: Cap main page containers cleanly (`1312–1440px` max-width) so wide monitors expand gutters rather than stretching prose.
15. **Hallmark CSS stamp (Gate 20)**: Maintain a valid Hallmark stamp comment within the first 40 lines of the primary stylesheet (`src/index.css`) recording genre, redesign/build mode, and any justified waivers.
16. **Automated pre-handoff audit**: Run `node .agents/skills/hallmark/scripts/sloplint.mjs <touched files> --genre <genre>` before finishing UI work—resolve every Floor `FAIL` and fix or justify every `REFLEX`.

### Google AI Studio Environment Notes & Supported Alternatives
- **Native**: Full static `sloplint.mjs` auditing, `theme.mjs` CLI, `refcheck.mjs`, and all reference docs work natively via Node.
- **Not natively available in Google AI Studio**:
  - Headless Chrome render tier (`sloplint --render`, `capture.mjs`, `picture.mjs`) requires `puppeteer-core` + Chromium, which is not installed in the container. **Alternative**: Run static `sloplint.mjs` on all CSS/TSX files + perform a structured cold in-thread visual/code review (`references/gates.md § 4–6`, `review-finish.md`).
  - Claude Code PostToolUse hooks (`install-hook.mjs` / `lint-hook.mjs`) do not run here. **Alternative**: Run `sloplint.mjs` explicitly before final build verification alongside `compile_applet` and `lint_applet`.
  - Isolated subagents and `TOGETHER_API_KEY` comp generation (`comp.md`, `imagegen.mjs`) are unavailable. **Alternative**: Run cold reviews in-thread and use Google AI Studio's native `generate_image` tool or real project assets when visuals are needed.
<!-- HALLMARK:END -->

<!-- RTK:START -->
## RTK Skill (Rust Token Killer — v0.49.0)

Installed from `https://github.com/rtk-ai/rtk` (CLI Apache-2.0 + `rtk-engine` BUSL-1.1). Skill files and references live at `.agents/skills/rtk/`.

- **Skill entry point**: `.agents/skills/rtk/SKILL.md`
- **References** (`.agents/skills/rtk/references/`):
  - `rtk-awareness.md`, `rtk-awareness-high.md`, `rtk-awareness-full.md`
  - `hooks.md` (hook contracts & rewrite registry)
  - `antigravity.md` (Antigravity integration notes)
  - `install.md` (CLI installation guide)

### When to Apply
- When the `rtk` binary is installed on `PATH`, consult `.agents/skills/rtk/SKILL.md` and prefix external shell commands (`rtk git status`, `rtk npm run build`, `rtk ls`) while leaving shell builtins/keywords unprefixed.
- When `rtk` is **not** installed in the current environment, run commands normally without failing or using the `rtk` prefix.
- Re-run as `rtk bypass <cmd>` only if condensed output is empty, garbled, or contradicts the exit code.
<!-- RTK:END -->


