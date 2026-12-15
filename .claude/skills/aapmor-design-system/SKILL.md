---
name: aapmor-design-system
description: Aapmor brand and UI design system for the PMT frontend — colors from the Aapmor logo, Tailwind 4 theme tokens, typography, spacing, shadcn/ui component usage, status/priority color mapping, app shell layout, accessibility rules. Use whenever building or restyling any UI, choosing colors, or placing the logo.
---

# Aapmor design system

## Brand assets
- `public/brand/aapmor-logo.svg` — full wordmark on white (2048×512, 4:1).
- `public/brand/aapmor-logo-transparent.svg` — same, no background rect.
- The letter counters are painted white, so the logo works **only on white/light surfaces**.
  On the dark sidebar, place it inside a white rounded tile, or ask for a dark-mode variant.
- Render with `next/image`, always with `alt="Aapmor"`; min height 24px; keep clear space ≥ letter height/2.
- Never recolor, stretch, or add effects to the logo.

## Brand palette (from the logo)
| Token | Value | Use |
|---|---|---|
| `brand-navy` | `#091325` | Primary text on light, sidebar background, primary buttons |
| `brand-blue` | `#0600FF` | Accent, links, focus ring, active nav, selected states |
| `brand-periwinkle` | `#7897FF` | Accent light, hover, chart series 2, highlights |
| `brand-gradient` | `linear-gradient(180deg,#7897FF,#0600FF)` | Sparingly: hero/login, progress fill, logo swoosh. Never on body text |

Neutrals use Tailwind `slate`. Background `#FFFFFF`, app canvas `slate-50`, borders `slate-200`.

## Tailwind 4 tokens
Tokens live in `src/app/globals.css` under `@theme` (Tailwind 4 has no `tailwind.config.js`).
When setting up or changing theme, use:

```css
@import "tailwindcss";

@theme {
  --color-brand-navy: #091325;
  --color-brand-blue: #0600FF;
  --color-brand-periwinkle: #7897FF;
  --color-brand-50: #EEF1FF;
  --color-brand-100: #DCE3FF;
  --color-brand-500: #3B3BFF;
  --color-brand-600: #0600FF;
  --color-brand-700: #0500CC;
  --font-sans: var(--font-hanken);
  --font-mono: ui-monospace, "Cascadia Mono", Menlo, monospace;
  --radius-card: 0.75rem;
}
```

Use semantic shadcn variables (`--primary`, `--ring`, `--background`, …) mapped onto these brand
tokens so components pick up the brand automatically. `--primary` = navy, `--ring` = brand-blue.

## Components
- Base library: **shadcn/ui** (Radix primitives) copied into `src/components/ui/`. Add with
  `npx shadcn@latest add <component>`; do not hand-roll dialogs, menus, popovers, tooltips, comboboxes.
- Icons: `lucide-react` only, 16px in dense UI, 20px in nav.
- Compose app-specific components in `src/components/pmt/` (e.g. `StatusBadge`, `PriorityIcon`,
  `UserAvatar`, `WorkItemTypeIcon`, `KpiTile`, `EmptyState`).
- Toasts: `sonner`. Tables: TanStack Table wrapped in `src/components/pmt/data-table.tsx`.

## Semantic color mapping (keep consistent everywhere)
Keys are the backend enum names (see `pmt-domain-model`).

Work item status (TSK-06):
| Status | Badge |
|---|---|
| New | slate |
| Assigned | sky |
| InProgress | brand-blue |
| InReview | violet |
| Testing | amber |
| Completed | emerald |
| ReOpened | orange |
| Closed | slate (muted) |

Priority / severity (Low, Medium, High, Critical): Critical = red-600, High = orange-500,
Medium = amber-500, Low = slate-400 — always icon + label, never color alone.
Project status: Planning = slate, Active = brand-blue, OnHold = amber, Completed = emerald, Archived = slate muted.
Risk (RSK-03): Red (Open + High impact) = red-600, Open = orange-500, Upcoming = amber-500, Closed = slate-400.
Work item type icons: Epic = purple, Feature = indigo, UserStory = emerald, Bug = red, Task = brand-blue, SubTask = sky.

Define these once in `src/lib/ui/semantic-colors.ts` and import — never inline per-component.

## Layout
- App shell: fixed left sidebar (240px, collapsible to 64px, navy background), top bar (56px) with
  global search (⌘K / Ctrl+K), create button, notifications bell, user menu.
- Project pages: header with project key, name, status, then horizontal tabs (Dashboard, Backlog,
  Board, Sprints, Releases, Risks, Issues, CRs, Documents, Settings).
- Content max width none for boards; `max-w-7xl` for forms/settings.
- Spacing on a 4px grid; cards `rounded-[--radius-card] border bg-white p-4`.
- Dense data UI: base font 14px, table row height 40px.

## Accessibility (non-negotiable)
- WCAG 2.2 AA contrast. Brand-periwinkle on white fails for text — use it for fills only.
- Every interactive element keyboard reachable with a visible `ring-brand-blue` focus ring.
- Drag and drop must have a keyboard alternative (see `pmt-board-backlog`).
- Status/priority never conveyed by color alone.
- Respect `prefers-reduced-motion`.

## States
Every data view ships with loading skeleton, empty state (icon + one line + primary action), and error state with retry.
