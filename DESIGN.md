# Design Context — ResearchSathi

## Users
Academic researchers, graduate students, and technical writers exploring scientific literature, mapping citation networks, organizing collections, and drafting IEEEtran LaTeX manuscripts.

## Brand Personality
Calm, scholarly, exact. High-contrast paper-and-ink clarity with crisp Neo-Brutalist hierarchy and zero decorative clutter.

## Aesthetic Direction
- **Unified Neo-Brutalism Palette:**
  - **Primary Canvas:** Warm tan (`#D9C9A5`) paired with a monochrome light DotGrid ambient canvas overlay (`DotGrid`).
  - **Headers, Navigation Rails & Cards:** Warm cream (`#EEE4D1`) framed by thick `#141413` borders (`2.5px`–`3px`) and sharp offset drop shadows (`4px 4px 0px #141413`).
  - **Primary Accent:** Terracotta (`#C4452D`), with `#FFFFFF` reading surfaces for manuscripts, chat bubbles, and graph canvases.
  - **Interactive Contrast & Controls:** `.nb-btn`, `.nb-icon-btn`, and landing action buttons invert cleanly to `#141413` background and `#FFFFFF` ink on hover.
- **Companion Panda Mascot (`Concept B`):**
  - Unified vector SVG mascot (`apps/web/public/assets/mascot/*.svg`, `< 8 KB` each) with tilted mortarboard, terracotta tassel/scarf, solid black inner ears, and reactive animation states (`idle`, `waving`, `thinking`, `reading`, `celebrating`, `loading`, `error`).
  - Rendered via `<Mascot />` across headers, empty states, loading states, and the draggable/minimizable `<FloatingMascotWidget />` anchored cleanly inside the viewport.
- **Typography:** `Plus Jakarta Sans` (`--font-plus-jakarta-sans`) for UI prose and headings; `JetBrains Mono` (`--font-jetbrains-mono`) + `tabular-nums` for metrics, counts, and LaTeX/citation identifiers.
- **Anti-Patterns:** Zero decorative emojis, zero purple/neon gradients, zero fake placeholder stats or fabricated testimonials.

## Design Principles
1. **Balanced Workspace Proportions:** Discovery viewports (`/app`) share equal column widths by default, support live drag resizing (`ResizeHandle`), and collapse/expand the center Cytoscape graph cleanly to a 50/50 split.
2. **Quiet Chrome, Rich Content:** Navigation rails, headers, and graph overlays stack cleanly without overlapping citations, LaTeX source lines, or PDF text layers.
3. **Resilient Real-World Data:** Every panel handles empty states, keyboard navigation (`Escape`, `Tab`, `Enter`), focus outlines (`#C4452D`), and `prefers-reduced-motion`.
4. **Workspace Isolation:** Workspaces in `/projects` and `WorkspaceModal` isolate collections, reading lists, Copilot chat history, and `.tex` manuscripts per user and project ID.
