# Design System: GFix Portal

> Paste this whole file into Stitch as the design context before prompting for a
> screen. Screen-specific prompts live at the bottom.

---

## 0. What this product is

An internal operations portal for a ~20-person digital agency. Four roles —
CEO/MD, Leader, Team, plus an Operations Manager flag — share one shell. People
live in it all day: assigning tasks, approving work, tracking attendance and
leave, chatting, running projects.

**It is a tool, not a landing page.** Several rules that make marketing sites feel
premium actively harm a dashboard, and are deliberately overridden below:

| Generic rule | Override here | Why |
|---|---|---|
| Density 4 (airy) | **Density 6** | Managers scan 5 departments and 18 people at once. Gallery spacing means scrolling to see one team. |
| Variance 8 (asymmetric) | **Variance 3** | Asymmetry defeats scanning. Comparable numbers must sit on a shared baseline. |
| Motion 6 (fluid) | **Motion 3** | This screen is opened 30× a day. Motion that delights once irritates the thirtieth time. |
| Inline-image headline typography | **Banned** | A signature technique for hero sections. Nonsense on an ops dashboard. |
| Hero section rules | **N/A** | There is no hero. The first row is data. |

Everything else from the base taste system stands, especially the anti-patterns.

---

## 1. Visual theme & atmosphere

Quiet, dense, instrument-like. The interface should feel closer to a trading
terminal than a SaaS marketing page — confident enough to be almost invisible,
so the data is the only thing with presence.

Dark is the primary theme; light is fully supported and equally considered.
Surfaces are near-neutral and separated by hairlines rather than shadows.
Colour appears only where it carries meaning: a department's identity, a status,
a single brand accent. Nothing glows. Nothing gradients.

The test: **remove every value from the screen and it should look like almost
nothing.** All visual weight belongs to the numbers.

---

## 2. Colour palette & roles

Two themes, same semantic roles. Values are live tokens in `client/src/index.css`.

### Dark (primary)

| Name | Hex | Role |
|---|---|---|
| Base Void | `#0B0D10` | Page background. Not pure black. |
| Surface | `#14171C` | Cards, sidebar, panels |
| Surface Raised | `#1B1F26` | Hover, active nav, inset wells |
| Surface High | `#252A33` | Pressed states, skeleton sweep |
| Hairline | `#262C35` | Default 1px border |
| Hairline Quiet | `#1F242C` | Internal dividers |
| Ink | `#F0F1F5` | Primary text, all numbers |
| Ink Muted | `#8892AA` | Labels, secondary text |
| Ink Faint | `#50596E` | Metadata, timestamps, units |
| Signal Blue | `#3B82F6` | Single accent — active nav, focus, primary action |

### Light

| Name | Hex | Role |
|---|---|---|
| Base Paper | `#F8F9FA` | Page background |
| Surface | `#FFFFFF` | Cards, sidebar, panels |
| Surface Raised | `#F1F3F5` | Hover, active nav |
| Hairline | `#DEE2E6` | Default 1px border |
| Ink | `#212529` | Primary text |
| Ink Muted | `#6C757D` | Labels |
| Ink Faint | `#ADB5BD` | Metadata |
| Signal Blue | `#2563EB` | Single accent |

### Status — meaning only, never decoration

`Done #22C55E` · `Overdue / Danger #EF4444` · `Pending #F59E0B` ·
`In Progress` uses Signal Blue.

Each has a 12%-alpha `-muted` companion for backgrounds. **A status colour on
something that is not a status is a bug.**

### Department identity

Departments carry their own colour from the database, used **only** as a small
swatch or a 2–3px edge marker — never as a card fill. Real departments:
Creative, Technical, Management, Training, New Joiners.

### Banned

Purple/violet accents · neon or outer glow · pure `#000000` · gradient text ·
more than one accent · warm-grey and cool-grey mixed in one view · saturated
fills behind numbers.

---

## 3. Typography

- **Sans — `Geist Variable`** for everything. Self-hosted. `Inter` is banned and
  has already been removed from this codebase.
- **Mono — `JetBrains Mono`** for IDs, timestamps, and dense tabular columns.
- **Serif — banned outright.** This is software.
- **Urdu — `Noto Nastaliq Urdu`**, already in the stack. Any text field may
  contain Urdu, so never assume Latin metrics; containers must tolerate taller
  line boxes and `dir="auto"`.

### Scale

| Role | Size / weight | Notes |
|---|---|---|
| Page title | 20px / 600 / -0.015em | Topbar only |
| Metric value | 30px / 600 / -0.02em | **`font-variant-numeric: tabular-nums`** |
| Section heading | 13px / 600 | Not a headline — a label |
| Body | 14px / 400 / 1.55 | |
| Metric label | 11px / 500 | Sentence case, **not** uppercase |
| Category label | 10px / 600 / 0.12em / uppercase / 75% opacity | Sidebar groups only |
| Metadata | 11px / 400 | Ink Faint |

**Tabular figures are mandatory on every number** that appears in a row or
column with other numbers. Without it, digit widths jitter and a row of stat
cards reads as sloppy — it is the single clearest tell of a designed data UI.

Hierarchy comes from **weight and colour**, never from size alone. Nothing above
30px anywhere in the product.

---

## 4. Components

### Metric tile
Hairline border, `10px` radius, `18×20px` padding, min-height `108px`.
Label top-left (11px, Ink Muted, sentence case), optional 28px icon top-right,
value bottom-left at 30px with tabular figures, optional one-line meta beneath in
Ink Faint.

Hover: border lightens one step. **No lift, no scale, no shadow bloom** — a grid
of tiles that all jump on hover is noise.
Clickable tiles get `cursor: pointer` and must navigate somewhere that shows the
same number filtered — if a tile says 6, the destination shows exactly 6 rows.

### Panel
Container for a list or chart. Hairline border, `10px` radius, header row with a
10px uppercase label and optional action on the right, `1px` divider, then body.
Panels do **not** react to hover — they are not interactive.

### Row (list item)
Transparent by default. On hover: `Surface Raised` fill and a hairline appears.
Full-row click target, minimum 44px tall. Rows are separated by space and
hairlines, **not** by being individually boxed. A list of ten cards is ten boxes;
a list of ten rows is one list.

### Progress
2px track, full-radius, `Surface Raised` background, accent or status fill.
Always paired with the numeric percentage in tabular figures — a bar alone is
not a readable value.

### Avatar
Circle. Image, or initials on a neutral fill. Stack overlaps at `-6px` with a
`+N more` chip in Ink Faint. Never colour-code an avatar by role.

### Skeleton
Matches the real element's exact box. Sweep is a `transform: translateX`
pseudo-element — **never animated `background-position`**, which repaints every
frame. No circular spinners anywhere.

### Empty state
Small icon, one plain sentence saying what would appear here, and the action that
creates the first one. Never a bare "No data".

---

## 5. Layout

- Content max-width **1280px**, centred, `28×32px` page padding.
- **CSS Grid** for structure. No `calc()` percentage arithmetic.
- Metric row: `repeat(auto-fill, minmax(210px, 1fr))` — adapts to 2/3/4 columns
  without breakpoint micro-management.
- Body: **asymmetric 2-column** where content justifies it — a wide primary
  column with a narrower secondary rail, not two equal halves. Equal halves imply
  equal importance, which is almost never true.
- Vertical rhythm on a 4px grid: `--space-1` … `--space-16`.
- **No overlapping elements.** No absolutely-positioned content stacking.
- `min-h-[100dvh]`, never `h-screen`.

### Responsive
Single column below 768px, no exceptions, and **no horizontal scroll ever** —
that is a hard failure. Tap targets ≥ 44px. Wide tables scroll inside their own
`overflow-x: auto` container; the page body never does.

---

## 6. Motion

Restrained and functional. Every animation must answer "what changed?"

- **Compositor only.** `transform` and `opacity`. Never `width`, `height`, `top`,
  `left`, or `background-position`.
- Durations: `120ms` feedback · `180ms` transitions · `260ms` entrances.
- Easing: `cubic-bezier(0.16, 1, 0.3, 1)`.
- Entrances fade + rise 8px. Stagger lists at `30ms`, capped at `250ms` total —
  a long stagger reads as lag, not polish.
- **No perpetual loops.** A pulsing element on a screen someone stares at all day
  is an irritant. The one exception is a genuine live indicator, e.g. a meeting
  currently in progress.
- **Never delay a user-initiated action to play an animation.** If a click opens
  a preview, it opens immediately and the animation carries the transition.
- `prefers-reduced-motion` must be honoured in JS-driven motion too — a CSS
  media query does not reach Framer Motion.

---

## 7. Anti-patterns — never do

Emojis in UI chrome · `Inter` · serif fonts · pure `#000000` · neon or glow
shadows · gradient text · more than one accent · a status colour used
decoratively · uppercase metric labels · non-tabular figures in a numeric column ·
hover lift on grids of cards · circular spinners · "No data" as an empty state ·
three equal cards used as a layout crutch · horizontal scroll on mobile ·
custom cursors · generic names (`John Doe`, `Acme`) · fake round numbers
(`99.99%`) · AI copy ("Elevate", "Seamless", "Unleash", "Next-Gen") ·
"Scroll to explore" and bouncing chevrons · broken Unsplash links.

**Use the real vocabulary of this product:** Creative Department, Technical
Department, Pending Approval, Overdue, Leave Request, Operations Manager.

---

## 8. Stitch prompt — CEO Dashboard

> Generate the CEO dashboard for GFix Portal, an internal agency operations tool,
> using the design system above. Dark theme.
>
> **Persistent shell:** 240px left sidebar (collapsible to 64px) on Surface with a
> hairline right edge — small-caps wordmark, user strip, grouped nav with a 3px
> inset accent rail on the active item. A 56px topbar sits on the page background
> with only a hairline beneath it and the page title at 20px/600. No accent bar
> before the title.
>
> **Content, max-width 1280px:**
>
> 1. **Greeting** — flat Surface card, hairline, no gradient and no glow.
>    "Welcome, Ahmed" at 22px/600 with a one-line subtitle.
>
> 2. **Metric row** — auto-fill grid, min 210px. Four tiles: Active Tasks `18`,
>    Active Projects `3`, Departments `5`, People `18`. Values 30px/600 with
>    tabular figures; labels 11px sentence case. Hairline borders, no glow, no
>    hover lift.
>
> 3. **Asymmetric body, ~1.6fr / 1fr:**
>    - *Left — Departments.* One row per department, not a card grid. Each row:
>      2px left edge in the department's own colour, name, lead name in Ink Muted,
>      then member count and active-task count right-aligned in tabular figures.
>      Real names: Creative, Technical, Management, Training, New Joiners.
>    - *Right — Top Performers.* Rank, avatar, name, department, points as a
>      right-aligned tabular figure. Ranks 1–3 marked by weight and accent colour,
>      not medal emojis.
>
> 4. **Active Projects** — full-width panel. Row per project: title, 2px progress
>    bar with the percentage beside it in tabular figures, lead avatar, due date
>    in Ink Faint. Use `RestaurantOS · 14% · due 31 Aug 2026`.
>
> Include the light theme as a second frame. Show the collapsed 64px sidebar as a
> third frame. No emojis, no gradients, no glow, no hover lift on tiles.

---

## 9. Screen backlog

Same shell, same rules — generate in this order:
Leader Dashboard (department-scoped, adds Overdue and Pending Approval) →
Task list → Task detail → Projects → Team directory grouped by department →
Chat → Leave → Settings.
