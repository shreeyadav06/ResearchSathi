# Design Context — ResearchSathi

Design guidelines and visual tokens governing the **ResearchSathi** Neo-Brutalist web interface (`apps/web/`) and public documentation graphics.

## Users & Brand Personality

Academic researchers, graduate students, and technical writers exploring scientific literature, mapping citation networks, organizing collections, and drafting IEEEtran LaTeX manuscripts.

- **Tone:** Calm, scholarly, exact — high-contrast paper-and-ink clarity with crisp Neo-Brutalist hierarchy and zero decorative clutter.
- **Anti-Patterns:** Zero decorative emojis in app UI chrome, zero purple/neon gradients, zero fake placeholder stats or fabricated testimonials.

## Color Tokens & Typography

| Token Role | Hex / Font | Usage |
| :--- | :--- | :--- |
| **Primary Canvas** | `#D9C9A5` | Warm tan workspace backdrop with monochrome `DotGrid` overlay |
| **Surface / Cards** | `#EEE4D1` | Headers, navigation rails, modals with `2.5px`–`3px` `#141413` borders and `4px 4px 0px #141413` shadow |
| **Primary Accent** | `#C4452D` | Terracotta primary buttons, focus outlines, mortarboard tassel, active indicators |
| **Ink & Reading Surface** | `#141413` / `#FFFFFF` | High-contrast ink typography (`#FFFFFF` surfaces for manuscripts, chats, graph canvases) |
| **UI & Mono Fonts** | `Plus Jakarta Sans` / `JetBrains Mono` | Sans for headings/prose; monospace + `tabular-nums` for counts, metrics, and LaTeX keys |

## Companion Panda Mascot (`Concept B`)

- **Vector Assets:** `apps/web/public/assets/mascot/*.svg` (`< 8 KB` each) featuring tilted mortarboard, terracotta tassel/scarf, solid black inner ears, and reactive states (`idle`, `waving`, `thinking`, `reading`, `celebrating`, `loading`, `error`).
- **UI Components:** `<Mascot />` and draggable/minimizable `<FloatingMascotWidget />` anchored inside viewport bounds.

## Design Principles

1. **Balanced Workspace Proportions:** Discovery viewports (`/app`) share balanced column widths, support drag resizing (`ResizeHandle`), and collapse the center Cytoscape graph cleanly to a 50/50 split.
2. **Quiet Chrome, Rich Content:** Navigation rails, headers, and graph overlays stack cleanly without overlapping citations, LaTeX source lines, or PDF text layers.
3. **Resilient Real-World Data:** Every panel handles empty states, keyboard navigation (`Escape`, `Tab`, `Enter`), focus outlines (`#C4452D`), and `prefers-reduced-motion`.
4. **Workspace Isolation:** Workspaces in `/projects` and `WorkspaceModal` isolate collections, reading lists, Copilot chat history, and `.tex` manuscripts per user and project ID.
