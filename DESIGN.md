# Design Context — ResearchSathi

## Users
Academic researchers, graduate students, and technical writers exploring scientific literature, mapping citation networks, organizing collections, and drafting LaTeX manuscripts.

## Brand Personality
Calm, scholarly, exact. High-contrast paper-and-ink clarity with zero decorative clutter.

## Aesthetic Direction
- **Palette:** Pure white (`#ffffff`) and cool slate (`#f8fafc`) surfaces, deep ink (`#09090b` / `#111827`) text, single primary teal accent (`#0d9488` / `#0f766e`) for active selections, seeds, and primary actions.
- **Typography:** `Plus Jakarta Sans` (`--font-plus-jakarta-sans`) for UI prose and headings; `JetBrains Mono` (`--font-jetbrains-mono`) + `tabular-nums` for metrics, counts, and LaTeX/citation identifiers.
- **Anti-Patterns:** Zero emojis, zero purple/neon gradients, zero sketchy inline SVG scenes, zero fake placeholder stats, zero `border + heavy blur` ghost-cards.

## Design Principles
1. **Equal Canvas Rhythm:** Open `/app` columns split viewport width equally by default (3 or 4 columns) with user-controlled drag resizing and instant layout reset.
2. **Quiet Chrome, Rich Content:** Navigation, rails, and headers stay neutral so the Cytoscape citation network and paper prose carry visual weight.
3. **Resilient Real-World Data:** Every panel handles empty states, long titles, keyboard navigation (`Escape`, `Tab`, `Enter`), and `prefers-reduced-motion`.
4. **Workspace Isolation:** Workspaces in `/projects` and `WorkspaceModal` keep collections, reading lists, and manuscripts cleanly separated.

