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
    return ['span', mergeAttributes(HTMLAttributes, { 'data-citation-node': '' })];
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
