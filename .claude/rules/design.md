---
description: Design direction and active project preset
paths: ["apps/web/src/app/**", "apps/web/src/components/**"]
---
# Design Direction

Design preset: rumbo

Tokens live in `apps/web/src/app/globals.css`: light is "Bosque y ocre", dark is
"Índigo y lima", both by `prefers-color-scheme`. Use them through Tailwind
(`bg-surface`, `text-muted-foreground`, `text-positive`, `bg-warning-muted`…);
never the raw palette (`zinc-500`, `teal-600`) nor a `dark:` color variant.

- `primary` for actions, `accent` for progress and marks (not small text in light),
  `positive` income, `negative` expenses, `warning` installments and notices.
- Inter for the UI; Space Grotesk (`font-display`) for headings and large amounts.
- Logo: `RumboLogo` / `RumboBrand` in `apps/web/src/components/rumbo-logo.tsx`.
  Its two variants are the one place that uses `dark:`, to swap one SVG for the other.

## Preset selection
The frontend-expert agent always loads the `design-system` skill when building UI.
Priority order: (1) preset named in the prompt → (2) `Design preset:` in this rule → (3) `rumbo`.
