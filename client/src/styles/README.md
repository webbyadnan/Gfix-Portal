# Styling conventions

## One source of truth for colour

`src/index.css` holds the canonical palette on `:root` / `.dark`:
`--bg-base`, `--bg-surface`, `--bg-surface-2`, `--bg-surface-3`, `--border`,
`--text-primary`, `--text-secondary`, `--text-tertiary`, `--accent`,
`--success` / `--danger` / `--warning` (each with a `-muted` pair).

The shadcn/Tailwind names (`--background`, `--card`, `--primary`,
`--muted-foreground`, …) are **aliases** that point at those. Never give an
alias its own literal value — that is exactly how the two palettes drifted
apart before, leaving shadcn components on a different grey from the rest of
the app in dark mode.

## `accent` means "hover surface", not "brand"

Tailwind's `accent` utility maps to `--surface-hover` (a muted grey), matching
what shadcn components expect. The brand colour is `primary`, or the `brand-*`
utilities. `var(--accent)` in hand-written CSS is still brand blue — the two
namespaces differ deliberately.

## Don't rename existing tokens

~9,000 lines of CSS reference the palette names above. Add new names and alias
old ones; never do a global rename. Aliases get dropped file-by-file only when
that file is being rewritten anyway.

## Spacing and type

Use `--space-*` (4px grid) and the semantic `--pad-page` / `--pad-card` /
`--gap-card` / `--gutter-section` for layout rhythm, and `--text-*` with its
paired `--lh-*` for type. Hardcoded pixel literals still exist throughout the
older sheets; convert them opportunistically when touching a file, not in a
sweeping pass.

## Motion

`--ease-out`, `--dur-fast|med|slow` are the shared language — use them rather
than inventing new curves, and mirror them in JS if animating there, so CSS and
framer-motion motion feel identical.

Animate `transform` and `opacity` only. Both run on the compositor; `width`,
`height`, `top`, `left` and `box-shadow` force layout or paint every frame. If
a layout property genuinely must animate (the sidebar collapse does), scope the
damage with `contain: layout`.

Keyframes are **global regardless of which file declares them**, and the
last-parsed definition silently wins — parse order depends on bundler chunking,
so a collision can work in dev and break in prod. Prefix new ones and keep them
in one place.
