import { Node, mergeAttributes } from '@tiptap/core';

export interface CitationNodeAttributes {
  citationId: string;
  paperId: string;
  paperTitle: string;
  authors: string;
  year: number;
  targetPage: number;
  targetSection: string;
  verificationStatus: 'ENTAILED' | 'CONTRADICTED' | 'NEUTRAL' | 'CHECKING';
  confidence: number;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    citationNode: {
      insertCitation: (attributes: CitationNodeAttributes) => ReturnType;
    };
  }
}

export const CitationNode = Node.create({
  name: 'citationNode',
  group: 'inline',
  inline: true,
  selectable: true,
  atom: true,

  addAttributes() {
    return {
      citationId: { default: 'cit-101' },
      paperId: { default: 'doc-101' },
      paperTitle: { default: 'Scholarly Paper' },
      authors: { default: 'Author et al.' },
      year: { default: 2026 },
      targetPage: { default: 1 },
      targetSection: { default: 'SECTION' },
      verificationStatus: { default: 'ENTAILED' },
      confidence: { default: 0.92 }
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-citation-node]',
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const authorShort = (HTMLAttributes.authors || 'Reference').split('&')[0].trim();
    const label = ` [${authorShort} et al., ${HTMLAttributes.year || '2026'}] `;
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-citation-node': '',
        'class': `academic-citation-pill ${HTMLAttributes.verificationStatus || 'ENTAILED'}`,
        'style': 'display: inline-flex; align-items: center; gap: 4px; padding: 1px 7px; border-radius: 8px; background: #FFF5F3; color: #E8432A; font-weight: 600; font-size: 12px; cursor: pointer; border: 1px solid #FCD9D4; user-select: none; margin: 0 2px;',
        'title': `${HTMLAttributes.paperTitle || ''} (Page ${HTMLAttributes.targetPage || 1}) - NLI: ${HTMLAttributes.verificationStatus || 'ENTAILED'}`
      }),
      label
    ];
  },

  addCommands() {
    return {
      insertCitation:
        (attributes) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: attributes,
          });
        },
    };
  },
});
