# Design Context — ResearchSathi

## Users
Academic researchers, graduate students, and technical writers exploring scientific literature, mapping citation networks, organizing collections, and drafting LaTeX manuscripts.

## Brand Personality
Calm, scholarly, exact. High-contrast paper-and-ink clarity with zero decorative clutter.

## Aesthetic Direction
- **Multi-Theme Switcher:** Live CSS variable toggling across three distinct UI themes (`neo-brutalism` default, `minimalist`, and `dark-glass`) without requiring a page reload.
  - **Neo-Brutalism (Default):** Earthy canvas `#DCC9A9`, elevated sand `#EFE5D1`, sage accent `#4E6851`, terracotta highlight `#B83A2D`, hard `2.5px` `#141413` borders, and crisp offset shadows (`4px 4px 0px #141413`).
  - **Minimalist:** Clean white `#ffffff` and cool slate `#f8fafc` surfaces, deep ink `#09090b`, teal accent `#0f766e`, and soft hairline borders.
  - **Dark Glass:** High-contrast dark slate `#090d16`, frosted translucent panels (`backdrop-filter: blur(14px)`), crisp `#f8fafc` text, cyan `#38bdf8` and orange `#f97316` accents.
- **Typography:** `Plus Jakarta Sans` (`--font-plus-jakarta-sans`) for UI prose and headings; `JetBrains Mono` (`--font-jetbrains-mono`) + `tabular-nums` for metrics, counts, and LaTeX/citation identifiers.
- **Anti-Patterns:** Zero emojis, zero purple/neon slop gradients, zero fake placeholder stats or fabricated testimonials.

## Design Principles
1. **Equal Canvas Rhythm:** Open `/app` columns split viewport width equally by default (3 or 4 columns) with user-controlled drag resizing and instant layout reset.
2. **Quiet Chrome, Rich Content:** Navigation, rails, and headers stay neutral so the Cytoscape citation network and paper prose carry visual weight.
3. **Resilient Real-World Data:** Every panel handles empty states, long titles, keyboard navigation (`Escape`, `Tab`, `Enter`), and `prefers-reduced-motion`.
4. **Workspace Isolation:** Workspaces in `/projects` and `WorkspaceModal` keep collections, reading lists, and manuscripts cleanly separated.

