import { Node, mergeAttributes } from '@tiptap/core';

export interface FigureNodeAttributes {
  src: string;
  alt?: string;
  caption?: string;
  paperTitle?: string;
  sourceSection?: string;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    figureNode: {
      insertFigure: (attributes: FigureNodeAttributes) => ReturnType;
    };
  }
}

export const FigureNode = Node.create({
  name: 'figureNode',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: {
        default: '',
        parseHTML: (element: HTMLElement) =>
          element.getAttribute('data-src') || element.querySelector('img')?.getAttribute('src') || '',
        renderHTML: (attributes) => ({
          'data-src': attributes.src,
        }),
      },
      alt: {
        default: 'Academic manuscript figure',
        parseHTML: (element: HTMLElement) =>
          element.querySelector('img')?.getAttribute('alt') || 'Academic manuscript figure',
      },
      caption: {
        default: 'Figure: Extracted visual asset',
        parseHTML: (element: HTMLElement) =>
          element.querySelector('figcaption')?.textContent || element.getAttribute('data-caption') || '',
        renderHTML: (attributes) => ({
          'data-caption': attributes.caption,
        }),
      },
      paperTitle: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-paper') || '',
        renderHTML: (attributes) => ({
          'data-paper': attributes.paperTitle,
        }),
      },
      sourceSection: {
        default: '',
        parseHTML: (element: HTMLElement) => element.getAttribute('data-section') || '',
        renderHTML: (attributes) => ({
          'data-section': attributes.sourceSection,
        }),
      },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'figure[data-academic-figure]',
      },
      {
        tag: 'figure',
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const src = HTMLAttributes['data-src'] || HTMLAttributes.src || '';
    const caption = HTMLAttributes['data-caption'] || HTMLAttributes.caption || 'Figure: Extracted visual asset';
    const paper = HTMLAttributes['data-paper'] || HTMLAttributes.paperTitle || '';

    return [
      'figure',
      mergeAttributes(HTMLAttributes, {
        'data-academic-figure': '',
        class: 'academic-draft-figure',
      }),
      [
        'div',
        { class: 'academic-draft-figure-img-box' },
        ['img', { src, alt: HTMLAttributes.alt || caption, class: 'academic-draft-figure-img' }],
      ],
      [
        'figcaption',
        { class: 'academic-draft-figure-caption' },
        ['span', { class: 'caption-text' }, caption],
        paper ? ['span', { class: 'academic-draft-figure-source-badge' }, `Source: ${paper}`] : '',
      ],
    ];
  },

  addCommands() {
    return {
      insertFigure:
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
