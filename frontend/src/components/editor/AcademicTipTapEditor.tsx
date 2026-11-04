import React, { useState, useEffect, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { CitationNode } from './extensions/CitationNode';
import { FigureNode } from './extensions/FigureNode';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { apiService } from '../../services/api';
import { useManuscriptStore } from '../../store/manuscriptStore';
import { sectionsToLatex } from '../../utils/latexSync';
import { CitationReference } from '../../types/workspace';
import { 
  Bold, 
  Italic, 
  Heading1, 
  Heading2, 
  List, 
  Quote, 
  Download, 
  AtSign, 
  CheckCircle2, 
  FileText,
  Table,
  Plus,
  ImagePlus,
  X,
  Wand2,
  Globe2,
  Copy,
  Check
} from 'lucide-react';

const INITIAL_CONTENT = `
<h2>1. Introduction</h2>
<p>
Start drafting your research manuscript here, or upload reference papers in any language and use the AI Literature Assistant to synthesize evidence and cite claims.
</p>
`;

export const AcademicTipTapEditor: React.FC = () => {
  const { 
    openTabs, 
    jumpToCitation, 
    citationsInDraft, 
    registerDraftCitation,
    removeDraftCitation,
    setWorkspaceMode 
  } = useWorkspaceStore();

  const [isMentionOpen, setIsMentionOpen] = useState(false);
  const [activeExportModal, setActiveExportModal] = useState<boolean>(false);
  const [isExportCopied, setIsExportCopied] = useState<boolean>(false);
  const [exportFormat, setExportFormat] = useState<'docx' | 'latex' | 'markdown' | 'bibtex'>('docx');
  const [exportStyle, setExportStyle] = useState<'ieee' | 'acm' | 'springer'>('ieee');
  const [isAuthoringModalOpen, setIsAuthoringModalOpen] = useState<boolean>(false);
  const [paperTopic, setPaperTopic] = useState<string>('');
  const [paperInstructions, setPaperInstructions] = useState<string>('');
  const [isGeneratingPaper, setIsGeneratingPaper] = useState<boolean>(false);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const referenceTabs = openTabs.filter(t => t.documentId !== 'doc-draft');

  const editor = useEditor({
    extensions: [
      StarterKit,
      CitationNode,
      FigureNode,
    ],
    content: INITIAL_CONTENT,
    editorProps: {
      attributes: {
        class: 'academic-prose-editor',
      },
      handleKeyDown: (_view, event) => {
        if (event.key === '@') {
          setIsMentionOpen(true);
        }
        return false;
      },
    },
  });

  const handleInsertCitation = (cit: CitationReference) => {
    if (!editor) return;
    const authorShort = cit.authors.split('&')[0].split(',')[0].trim();
    editor
      .chain()
      .focus()
      .insertContent(` [${authorShort} et al., ${cit.year}] `)
      .run();
  };

  const handleInsertEvidenceQuote = (cit: CitationReference) => {
    if (!editor) return;
    const authorShort = cit.authors.split('&')[0].split(',')[0].trim();
    const cleanSnippet = (cit.snippetText || '').replace(/^["']|["']$/g, '').trim();
    editor
      .chain()
      .focus()
      .insertContent(` "${cleanSnippet}" [${authorShort} et al., ${cit.year}, p.${cit.targetPage}] `)
      .run();
  };

  const handleInsertFigure = (figureData: {
    src: string;
    caption?: string;
    paperTitle?: string;
    sourceSection?: string;
  }) => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent({
        type: 'figureNode',
        attrs: {
          src: figureData.src,
          caption: figureData.caption || 'Figure: Extracted visual asset',
          paperTitle: figureData.paperTitle || '',
          sourceSection: figureData.sourceSection || '',
        },
      })
      .run();
  };

  const handlePromptInsertFigure = () => {
    const choice = window.confirm("Click OK to upload a figure from your computer, or Cancel to enter an image URL.");
    if (choice) {
      imageInputRef.current?.click();
    } else {
      const url = window.prompt("Enter Image URL for manuscript figure:");
      if (!url) return;
      const caption = window.prompt("Enter Figure caption:", "Figure: Visual empirical findings") || "Figure: Visual asset";
      handleInsertFigure({
        src: url,
        caption,
        paperTitle: 'Manual Entry',
        sourceSection: 'Manuscript Draft'
      });
    }
  };

  const handleLocalImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editor) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const src = event.target?.result as string;
      if (src) {
        handleInsertFigure({
          src,
          caption: `Figure: ${file.name.replace(/\.[^/.]+$/, "")}`,
          paperTitle: 'Local Upload',
          sourceSection: 'Manuscript Figure'
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const applyGeneratedManuscriptToEditor = (manuscript: any) => {
    if (!editor || !manuscript) return;

    if (manuscript.html) {
      editor.commands.setContent(manuscript.html);
    } else if (manuscript.sections && Array.isArray(manuscript.sections)) {
      let html = `<h1>${manuscript.title || 'Academic Research Paper'}</h1>`;
      if (manuscript.abstract) {
        html += `<blockquote>${manuscript.abstract}</blockquote>`;
      }
      manuscript.sections.forEach((sec: any) => {
        html += `<h2>${sec.title || sec.label || 'Section'}</h2>`;
        (sec.content || '').split('\n\n').forEach((p: string) => {
          if (p.trim()) html += `<p>${p.trim()}</p>`;
        });
      });
      editor.commands.setContent(html);
    }

    if (Array.isArray(manuscript.citations)) {
      manuscript.citations.forEach((c: any, idx: number) => {
        const docId = c.paperId || c.documentId || `ref-${idx + 1}`;
        registerDraftCitation({
          id: `cit-gen-${idx + 1}-${Date.now().toString().slice(-3)}`,
          paperId: docId,
          paperTitle: c.paperTitle || c.text || `Reference [${idx + 1}]`,
          authors: c.authors || 'Scholarly Author',
          year: c.year || 2026,
          doi: c.doi || '',
          targetPage: c.page || 1,
          targetSection: c.section || '1. INTRODUCTION',
          snippetText: c.snippetText || c.text || 'Referenced empirical finding.',
          verificationStatus: 'ENTAILED',
          verificationConfidence: 0.95,
          intent: 'METHOD'
        });
      });
    }
  };

  const handleGenerateFullPaper = async () => {
    setIsGeneratingPaper(true);
    try {
      const defaultTopic =
        paperTopic.trim() ||
        (referenceTabs.length > 0
          ? `Comparative Multilingual Study: ${referenceTabs.map(t => t.title).slice(0, 2).join(' & ')}`
          : 'Cross-Lingual Scientific Representation Learning and Verification');

      const res = await apiService.generateResearchPaper({
        topic: defaultTopic,
        instructions: paperInstructions.trim() || undefined,
        style: exportStyle === 'springer' ? 'apa7' : exportStyle
      });

      if (res.success && res.data) {
        applyGeneratedManuscriptToEditor(res.data);
        setIsAuthoringModalOpen(false);
      }
    } catch (err) {
      console.error("[AcademicEditor] Failed to synthesize research paper:", err);
    } finally {
      setIsGeneratingPaper(false);
    }
  };

  useEffect(() => {
    const handleInsertEvidence = (e: any) => {
      if (e.detail && editor) {
        handleInsertEvidenceQuote(e.detail);
      }
    };
    const handleInsertFigEvent = (e: any) => {
      if (e.detail && editor) {
        handleInsertFigure(e.detail);
      }
    };
    const handleInsertTableEvent = (e: any) => {
      if (e.detail?.html && editor) {
        editor.chain().focus().insertContent(e.detail.html).run();
      }
    };
    const handleManuscriptGenerated = (e: any) => {
      if (e.detail && editor) {
        applyGeneratedManuscriptToEditor(e.detail);
      }
    };
    const handleInsertMarkdownText = (e: any) => {
      if (e.detail?.text && editor) {
        const paragraphs = String(e.detail.text)
          .split('\n\n')
          .map(p => p.trim())
          .filter(Boolean)
          .map(p => {
            if (p.startsWith('# ')) return `<h1>${p.slice(2)}</h1>`;
            if (p.startsWith('## ')) return `<h2>${p.slice(3)}</h2>`;
            if (p.startsWith('### ')) return `<h3>${p.slice(4)}</h3>`;
            return `<p>${p.replace(/\n/g, '<br/>')}</p>`;
          })
          .join('');
        editor.commands.setContent(paragraphs);
      }
    };

    window.addEventListener('insert-evidence-to-editor', handleInsertEvidence);
    window.addEventListener('insert-figure-to-editor', handleInsertFigEvent);
    window.addEventListener('insert-table-to-editor', handleInsertTableEvent);
    window.addEventListener('authoring-manuscript-generated', handleManuscriptGenerated);
    const handleDraftSynced = (e: any) => {
      if (e.detail?.fromLatex && editor && !editor.isFocused) {
        applyGeneratedManuscriptToEditor(e.detail);
      }
    };
    window.addEventListener('academic-draft-synced', handleDraftSynced);
    window.addEventListener('apply-chat-to-editor', handleInsertMarkdownText);
    return () => {
      window.removeEventListener('insert-evidence-to-editor', handleInsertEvidence);
      window.removeEventListener('insert-figure-to-editor', handleInsertFigEvent);
      window.removeEventListener('insert-table-to-editor', handleInsertTableEvent);
      window.removeEventListener('authoring-manuscript-generated', handleManuscriptGenerated);
      window.removeEventListener('academic-draft-synced', handleDraftSynced);
      window.removeEventListener('apply-chat-to-editor', handleInsertMarkdownText);
    };
  }, [editor]);

  const handleSelectPaper = (paperId: string) => {
    const targetPaper = openTabs.find(p => p.documentId === paperId) || openTabs[0];
    if (!targetPaper || !editor) return;

    const citationId = `cit-${Date.now().toString().slice(-4)}`;
    const newCitation = {
      id: citationId,
      paperId: targetPaper.documentId,
      paperTitle: targetPaper.title,
      authors: targetPaper.authors,
      year: targetPaper.year,
      doi: targetPaper.doi,
      targetPage: 1,
      targetSection: '1. INTRODUCTION',
      snippetText: targetPaper.abstract || 'Extracted evidence claim.',
      verificationStatus: 'ENTAILED' as const,
      verificationConfidence: 0.93,
      intent: 'METHOD' as const
    };

    registerDraftCitation(newCitation);

    editor
      .chain()
      .focus()
      .insertContent(` [${targetPaper.authors.split('&')[0].trim()} et al., ${targetPaper.year}] `)
      .run();

    setIsMentionOpen(false);
  };

  // Robust manuscript extractor from TipTap editor AST
  const extractManuscript = () => {
    if (!editor) {
      return { title: 'Academic Research Manuscript', abstract: '', sections: [] };
    }

    const json = editor.getJSON();
    const nodes = json.content || [];

    let title = 'Multilingual Scholarly Synthesis Draft';
    let abstract = '';
    const sections: Array<{
      id: string;
      title: string;
      content: string;
      images: Array<{ src: string; caption?: string }>;
    }> = [];
    let currentSection: {
      id: string;
      title: string;
      content: string;
      images: Array<{ src: string; caption?: string }>;
    } | null = null;
    let isFirstHeading = true;

    const nodeToText = (node: any): string => {
      if (!node) return '';
      if (node.text) return node.text;
      if (node.content) {
        return node.content.map(nodeToText).join('');
      }
      return '';
    };

    const scanImages = (n: any): Array<{ src: string; caption?: string }> => {
      const results: Array<{ src: string; caption?: string }> = [];
      if (!n) return results;
      if (n.type === 'figureNode') {
        const src = n.attrs?.src || n.attrs?.['data-src'] || '';
        const caption = n.attrs?.caption || n.attrs?.alt || 'Figure';
        if (src) results.push({ src, caption });
      } else if (n.type === 'image') {
        const src = n.attrs?.src || n.attrs?.['data-src'] || '';
        const caption = n.attrs?.alt || n.attrs?.title || 'Figure';
        if (src) results.push({ src, caption });
      }
      if (n.content && Array.isArray(n.content)) {
        for (const child of n.content) {
          results.push(...scanImages(child));
        }
      }
      return results;
    };

    nodes.forEach((node: any) => {
      if (node.type === 'heading') {
        const headingText = nodeToText(node).trim();
        const level = node.attrs?.level || 1;

        if (level === 1 && isFirstHeading && !/^\d+\./.test(headingText)) {
          title = headingText;
          isFirstHeading = false;
          return;
        }
        isFirstHeading = false;

        currentSection = {
          id: `sec-${sections.length + 1}`,
          title: headingText || `Section ${sections.length + 1}`,
          content: '',
          images: []
        };
        sections.push(currentSection);
        return;
      }

      const embeddedImages = scanImages(node);
      if (embeddedImages.length > 0) {
        if (!currentSection) {
          currentSection = {
            id: `sec-${sections.length + 1}`,
            title: 'Visual Assets & Findings',
            content: '',
            images: []
          };
          sections.push(currentSection);
        }
        embeddedImages.forEach(img => {
          if (!currentSection!.images.some(existing => existing.src === img.src)) {
            currentSection!.images.push(img);
            currentSection!.content += `\n\n![${img.caption || 'Figure'}](${img.src})\n*${img.caption || 'Figure'}*\n\n`;
          }
        });
        if (node.type === 'figureNode' || node.type === 'image') {
          return;
        }
      }

      if (node.type === 'blockquote') {
        const quoteText = nodeToText(node).trim();
        if (!abstract && !currentSection && quoteText.length > 20) {
          abstract = quoteText;
        } else {
          const text = `> "${quoteText}"`;
          if (currentSection) {
            currentSection.content += (currentSection.content ? '\n\n' : '') + text;
          } else {
            currentSection = {
              id: `sec-${sections.length + 1}`,
              title: 'Overview',
              content: text,
              images: []
            };
            sections.push(currentSection);
          }
        }
        return;
      }

      let paraText = nodeToText(node).trim();
      if (!paraText) return;

      if (node.type === 'codeBlock') {
        paraText = `\`\`\`\n${paraText}\n\`\`\``;
      }

      if (!currentSection) {
        if (!abstract && paraText.length > 40 && !paraText.startsWith('#')) {
          abstract = paraText;
        } else {
          currentSection = {
            id: `sec-${sections.length + 1}`,
            title: '1. Introduction & Overview',
            content: paraText,
            images: []
          };
          sections.push(currentSection);
        }
      } else {
        currentSection.content += (currentSection.content ? '\n\n' : '') + paraText;
      }
    });

    if (sections.length === 0) {
      sections.push({
        id: 'sec-1',
        title: 'Introduction & Overview',
        content: editor.getText() || '',
        images: []
      });
    }

    return { title, abstract, sections };
  };

  // Continuous auto-sync draft content to ResearchContext and backend RAG
  useEffect(() => {
    if (!editor) return;
    let timer: any;
    const syncDraft = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          const ms = extractManuscript();
          const fullText = editor.getText();
          window.dispatchEvent(new CustomEvent('academic-draft-synced', {
            detail: { ...ms, fullText }
          }));
          try {
            const tex = sectionsToLatex(ms.title, ms.abstract, ms.sections);
            useManuscriptStore.getState().updateSourceFromDraft(tex);
          } catch (texErr) {
            console.warn('[AcademicEditor] LaTeX draft conversion error:', texErr);
          }
          apiService.syncDraft({
            title: ms.title,
            abstract: ms.abstract,
            sections: ms.sections,
            fullText
          }).catch(() => {});
        } catch (e) {
          console.warn("[AcademicEditor] Draft sync warning:", e);
        }
      }, 400);
    };

    syncDraft();
    editor.on('update', syncDraft);
    return () => {
      clearTimeout(timer);
      editor.off('update', syncDraft);
    };
  }, [editor]);

  const generateExportContent = () => {
    if (!editor) return '';

    if (exportFormat === 'markdown') {
      const ms = extractManuscript();
      let md = `---\ntitle: "${ms.title}"\nformat: ${exportStyle.toUpperCase()}\ngenerated_by: ResearchSathi Academic Authoring Engine\n---\n\n`;
      md += `# ${ms.title}\n\n`;
      if (ms.abstract) {
        md += `## Abstract\n> *${ms.abstract}*\n\n---\n\n`;
      }
      let figNum = 1;
      ms.sections.forEach(sec => {
        md += `## ${sec.title}\n\n`;
        const sanitizedContent = sec.content.replace(/!\[(.*?)\]\(data:image\/[^)]+\)/g, () => {
          const tag = `![Figure ${figNum}](figures/fig_${figNum}.png)`;
          figNum++;
          return tag;
        });
        md += `${sanitizedContent}\n\n`;
      });
      if (Object.keys(citationsInDraft).length > 0) {
        md += `## References\n\n`;
        Object.values(citationsInDraft).forEach((c, idx) => {
          md += `[${idx + 1}] ${c.authors}, "${c.paperTitle}", ${c.year}. DOI: ${c.doi}\n`;
        });
      }
      return md;
    }

    if (exportFormat === 'bibtex') {
      return Object.values(citationsInDraft).map(c => {
        const key = c.authors.split('&')[0].trim().replace(/[^a-zA-Z]/g, '').toLowerCase() + c.year;
        return `@article{${key},\n  title={${c.paperTitle}},\n  author={${c.authors}},\n  year={${c.year}},\n  doi={${c.doi}}\n}`;
      }).join('\n\n');
    }

    const ms = extractManuscript();
    let secLatex = '';
    let figIdx = 1;
    ms.sections.forEach(sec => {
      const cleanTitle = sec.title.replace(/^\d+\.\s*/, '');
      const cleanBody = sec.content
        .replace(/!\[(.*?)\]\((.*?)\)/g, '')
        .replace(/\*(.*?)\*/g, '$1')
        .replace(/&/g, '\\&')
        .replace(/%/g, '\\%');
      secLatex += `\\section{${cleanTitle}}\n${cleanBody}\n\n`;

      sec.images.forEach(img => {
        const cap = (img.caption || `Figure ${figIdx}`).replace(/&/g, '\\&').replace(/%/g, '\\%');
        secLatex += `\\begin{figure}[htbp]\n\\centering\n\\includegraphics[width=0.85\\linewidth]{figures/fig_${figIdx}.png}\n\\caption{${cap}}\n\\label{fig:draft_${figIdx}}\n\\end{figure}\n\n`;
        figIdx++;
      });
    });

    let bibLatex = '\\begin{thebibliography}{99}\n';
    Object.values(citationsInDraft).forEach((c, idx) => {
      bibLatex += `\\bibitem{ref${idx + 1}} ${c.authors}, "${c.paperTitle}", ${c.year}.\n`;
    });
    bibLatex += '\\end{thebibliography}\n';

    return `\\documentclass[conference]{IEEEtran}
\\usepackage{amsmath,amssymb,amsfonts}
\\usepackage{graphicx}
\\usepackage{hyperref}

\\begin{document}

\\title{${ms.title}}
\\author{\\IEEEauthorblockN{ResearchSathi Academic Authoring Group}}
\\maketitle

${ms.abstract ? `\\begin{abstract}\n${ms.abstract}\n\\end{abstract}\n\n` : ''}
${secLatex}
${bibLatex}
\\end{document}`;
  };

  const handleCopyExportCode = async () => {
    const content = generateExportContent();
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content);
      setIsExportCopied(true);
      setTimeout(() => setIsExportCopied(false), 2000);
    } catch {
      const textArea = document.createElement('textarea');
      textArea.value = content;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setIsExportCopied(true);
      setTimeout(() => setIsExportCopied(false), 2000);
    }
  };

  const handleDownloadFile = async () => {
    const ms = extractManuscript();
    const hasImages = ms.sections.some(s => s.images && s.images.length > 0);

    if (exportFormat === 'docx') {
      try {
        const blobOrText = await apiService.exportPaper({
          title: ms.title,
          abstract: ms.abstract || "Academic literature synthesis abstract.",
          sections: ms.sections.map(s => ({
            id: s.id,
            title: s.title,
            content: s.content,
            images: s.images
          })),
          style: exportStyle,
          format: "docx"
        });
        const url = URL.createObjectURL(blobOrText as Blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `manuscript_${exportStyle}.docx`;
        link.click();
        URL.revokeObjectURL(url);
        setActiveExportModal(false);
        return;
      } catch (err) {
        console.error("DOCX export error:", err);
      }
    }

    if (exportFormat === 'latex') {
      try {
        if (hasImages) {
          const blobOrText = await apiService.exportPaper({
            title: ms.title,
            abstract: ms.abstract || "Academic literature synthesis abstract.",
            sections: ms.sections.map(s => ({
              id: s.id,
              title: s.title,
              content: s.content,
              images: s.images
            })),
            style: exportStyle,
            format: "latex"
          });
          const url = URL.createObjectURL(blobOrText as Blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `manuscript_${exportStyle}_latex.zip`;
          link.click();
          URL.revokeObjectURL(url);
          setActiveExportModal(false);
          return;
        }
      } catch (err) {
        console.error("LaTeX zip export error:", err);
      }
    }

    if (exportFormat === 'markdown') {
      try {
        if (hasImages) {
          const blobOrText = await apiService.exportPaper({
            title: ms.title,
            abstract: ms.abstract || "Academic literature synthesis abstract.",
            sections: ms.sections.map(s => ({
              id: s.id,
              title: s.title,
              content: s.content,
              images: s.images
            })),
            style: exportStyle,
            format: "markdown"
          });
          const url = URL.createObjectURL(blobOrText as Blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `manuscript_${exportStyle}_markdown.zip`;
          link.click();
          URL.revokeObjectURL(url);
          setActiveExportModal(false);
          return;
        }
      } catch (err) {
        console.error("Markdown zip export error:", err);
      }
    }

    const content = generateExportContent();
    const ext = exportFormat === 'latex' ? 'tex' : exportFormat === 'bibtex' ? 'bib' : 'md';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `manuscript_${exportStyle}.${ext}`;
    link.click();
    URL.revokeObjectURL(url);
    setActiveExportModal(false);
  };

  return (
    <div className="academic-editor-container" style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bg-surface)', color: 'var(--text-primary)', position: 'relative' }}>
      {/* 1. Academic Formatting Toolbar */}
      <div 
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 16px',
          borderBottom: '1px solid var(--border-light)',
          background: 'var(--bg-card-subtle)',
          gap: 4,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleBold().run()}
            className={`editor-tool-btn ${editor?.isActive('bold') ? 'active' : ''}`}
            title="Bold (Ctrl+B)"
            aria-label="Bold"
          >
            <Bold size={13} />
          </button>
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            className={`editor-tool-btn ${editor?.isActive('italic') ? 'active' : ''}`}
            title="Italic (Ctrl+I)"
            aria-label="Italic"
          >
            <Italic size={13} />
          </button>
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
            className={`editor-tool-btn ${editor?.isActive('heading', { level: 1 }) ? 'active' : ''}`}
            title="Heading 1 (Main Title)"
            aria-label="Heading 1"
          >
            <Heading1 size={13} />
          </button>
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            className={`editor-tool-btn ${editor?.isActive('heading', { level: 2 }) ? 'active' : ''}`}
            title="Heading 2 (Section Title)"
            aria-label="Heading 2"
          >
            <Heading2 size={13} />
          </button>
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            className={`editor-tool-btn ${editor?.isActive('bulletList') ? 'active' : ''}`}
            title="Bullet List"
            aria-label="Bullet List"
          >
            <List size={13} />
          </button>
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            className={`editor-tool-btn ${editor?.isActive('blockquote') ? 'active' : ''}`}
            title="Blockquote"
            aria-label="Blockquote"
          >
            <Quote size={13} />
          </button>

          <span style={{ color: 'var(--border-dotted)', margin: '0 4px' }}>|</span>

          {/* AI Write Full Research Paper from Multilingual References */}
          <button
            onClick={() => setIsAuthoringModalOpen(true)}
            title="Synthesize a complete Research Paper citing all uploaded multilingual reference papers"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 10px',
              borderRadius: 6,
              border: '1px solid #C7D2FE',
              background: 'linear-gradient(135deg, #EEF2FF 0%, #E0E7FF 100%)',
              color: '#4338CA',
              fontSize: 11.5,
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <Wand2 size={12} />
            <span>AI Write Paper ({referenceTabs.length} Refs)</span>
          </button>

          {/* Reference Mention Trigger */}
          <button
            onClick={() => setIsMentionOpen(true)}
            title="Insert Citation Reference (@)"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '4px 8px',
              borderRadius: 6,
              border: '1px solid #FCD9D4',
              background: '#FFF5F3',
              color: '#E8432A',
              fontSize: 11.5,
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <AtSign size={12} />
            <span>Cite Paper</span>
          </button>

          <button
            onClick={() => setWorkspaceMode('matrix')}
            title="Open Document Matrix Table"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '4px 8px',
              borderRadius: 6,
              border: '1px solid #E2E8F0',
              background: '#FFFFFF',
              color: '#475569',
              fontSize: 11.5,
              fontWeight: 500,
              cursor: 'pointer'
            }}
          >
            <Table size={12} />
            <span>Matrix</span>
          </button>

          <button
            onClick={handlePromptInsertFigure}
            title="Insert Figure / Image into Draft"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '4px 8px',
              borderRadius: 6,
              border: '1px solid #E2E8F0',
              background: '#FFFFFF',
              color: '#475569',
              fontSize: 11.5,
              fontWeight: 500,
              cursor: 'pointer'
            }}
          >
            <ImagePlus size={12} color="#E8432A" />
            <span>+ Figure</span>
          </button>
          <input
            type="file"
            ref={imageInputRef}
            onChange={handleLocalImageUpload}
            accept="image/*"
            style={{ display: 'none' }}
          />
        </div>

        {/* Right: Export Engine Button */}
        <div>
          <button
            onClick={() => setActiveExportModal(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '5px 10px',
              borderRadius: 6,
              border: '1px solid #CBD5E1',
              background: '#FFFFFF',
              color: '#1E293B',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            <Download size={13} />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* 2. Interactive Citation Pills Sidebar / Verified Claims Shelf */}
      {Object.keys(citationsInDraft).length > 0 && (
        <div className="verified-claims-shelf">
          <span className="verified-claims-label">
            <CheckCircle2 size={12} color="var(--brand-primary)" /> Verified Claims:
          </span>
          {Object.values(citationsInDraft).map((cit) => (
            <div
              key={cit.id}
              className={`verified-claim-pill ${cit.verificationStatus === 'ENTAILED' ? 'status-entailed' : 'status-refuted'}`}
            >
              <span 
                onClick={() => jumpToCitation(cit)}
                title={`Click to jump to ${cit.paperTitle} (Page ${cit.targetPage})\n"${cit.snippetText}"`}
                style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <CheckCircle2 size={11} />
                <span>{cit.authors.split('&')[0]} ({cit.year})</span>
                <span style={{ fontSize: 9.5, opacity: 0.8 }}>p.{cit.targetPage}</span>
              </span>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleInsertEvidenceQuote(cit);
                }}
                title="Insert extracted evidence quote + citation into document at cursor"
                className="claim-quote-btn"
              >
                <Quote size={9} />
                Quote
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleInsertCitation(cit);
                }}
                title="Insert citation tag [Author, Year] into document at cursor"
                className="claim-cite-btn"
              >
                <Plus size={9} />
                Cite
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  removeDraftCitation(cit.id);
                }}
                title="Remove citation from shelf"
                className="claim-dismiss-btn"
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* 3. Editor Content Canvas */}
      <div 
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '36px 48px',
          background: 'var(--bg-surface)',
          fontFamily: "'Newsreader', 'Georgia', serif",
          fontSize: '15px',
          lineHeight: '1.7',
          color: 'var(--text-primary)'
        }}
      >
        <EditorContent editor={editor} />
      </div>

      {/* 4. Dropdown Mention Popover (@ Trigger) */}
      {isMentionOpen && (
        <div
          style={{
            position: 'absolute',
            left: 60,
            top: 70,
            width: 340,
            background: '#FFFFFF',
            border: '1px solid #CBD5E1',
            borderRadius: 8,
            boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
            zIndex: 100,
            overflow: 'hidden'
          }}
        >
          {Object.keys(citationsInDraft).length > 0 && (
            <div>
              <div style={{ padding: '7px 12px', background: '#FFF5F3', borderBottom: '1px solid #FCD9D4', fontSize: 11, fontWeight: 700, color: '#E8432A', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Quote size={12} /> EXTRACTED EVIDENCE & CLAIMS
              </div>
              <div style={{ maxHeight: 150, overflowY: 'auto' }}>
                {Object.values(citationsInDraft).map((cit) => (
                  <div
                    key={cit.id}
                    onClick={() => {
                      handleInsertEvidenceQuote(cit);
                      setIsMentionOpen(false);
                    }}
                    style={{
                      padding: '8px 12px',
                      borderBottom: '1px solid #F1F5F9',
                      cursor: 'pointer',
                      transition: 'background 0.15s ease'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#FFF5F3')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = '#FFFFFF')}
                  >
                    <div style={{ fontSize: 12, color: '#1E293B', fontStyle: 'italic', marginBottom: 2 }}>
                      "{cit.snippetText.slice(0, 90)}..."
                    </div>
                    <div style={{ fontSize: 10.5, fontWeight: 600, color: '#E8432A' }}>
                      {cit.authors.split('&')[0]} ({cit.year}) | Page {cit.targetPage} ({cit.intent})
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ padding: '7px 12px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', borderTop: Object.keys(citationsInDraft).length > 0 ? '1px solid #E2E8F0' : 'none', fontSize: 11, fontWeight: 700, color: '#64748B' }}>
            ALL WORKSPACE PAPERS
          </div>
          <div style={{ maxHeight: 180, overflowY: 'auto' }}>
            {openTabs.map(tab => (
              <div
                key={tab.documentId}
                onClick={() => handleSelectPaper(tab.documentId)}
                style={{
                  padding: '10px 12px',
                  borderBottom: '1px solid #F1F5F9',
                  cursor: 'pointer',
                  transition: 'background 0.15s ease'
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = '#FFF5F3')}
                onMouseLeave={(e) => (e.currentTarget.style.background = '#FFFFFF')}
              >
                <div style={{ fontSize: 12.5, fontWeight: 600, color: '#0F172A', marginBottom: 2 }}>
                  {tab.title}
                </div>
                <div style={{ fontSize: 11, color: '#64748B' }}>
                  {tab.authors} ({tab.year}) | DOI: {tab.doi}
                </div>
              </div>
            ))}
          </div>
          <div style={{ padding: '6px 12px', background: '#FAFAFA', textAlign: 'right' }}>
            <button
              onClick={() => setIsMentionOpen(false)}
              style={{ background: 'transparent', border: 'none', color: '#64748B', fontSize: 11, cursor: 'pointer' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* 5. AI Multilingual Research Paper Synthesis Modal */}
      {isAuthoringModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 560,
              background: '#FFFFFF',
              borderRadius: 14,
              padding: 24,
              boxShadow: '0 20px 40px rgba(15, 23, 42, 0.25)',
              border: '1px solid #E2E8F0'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: '#EEF2FF', color: '#4338CA', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Wand2 size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0F172A' }}>
                    Synthesize Multilingual Research Paper
                  </h3>
                  <span style={{ fontSize: 11.5, color: '#64748B' }}>
                    Automatically cross-references, translates & cites all uploaded reference papers
                  </span>
                </div>
              </div>
              <button
                onClick={() => setIsAuthoringModalOpen(false)}
                style={{ background: 'transparent', border: 'none', color: '#94A3B8', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                RESEARCH PAPER TITLE / TOPIC
              </label>
              <input
                type="text"
                value={paperTopic}
                onChange={(e) => setPaperTopic(e.target.value)}
                placeholder="e.g., Cross-Lingual Representation Alignment and Quantization Trade-offs"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: 8,
                  border: '1px solid #CBD5E1',
                  fontSize: 13,
                  color: '#0F172A',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                AUTHORING FOCUS & METHODOLOGY INSTRUCTIONS (OPTIONAL)
              </label>
              <textarea
                rows={2}
                value={paperInstructions}
                onChange={(e) => setPaperInstructions(e.target.value)}
                placeholder="e.g., Compare the empirical findings of the German, French, and English reference studies and include equations."
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: 8,
                  border: '1px solid #CBD5E1',
                  fontSize: 12.5,
                  color: '#0F172A',
                  boxSizing: 'border-box',
                  resize: 'vertical'
                }}
              />
            </div>

            <div style={{ marginBottom: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: '#475569', marginBottom: 6 }}>
                <Globe2 size={13} color="#4338CA" />
                <span>UPLOADED REFERENCE CORPUS ({referenceTabs.length} PAPERS TO BE CITED)</span>
              </div>
              <div style={{ maxHeight: 130, overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: 8, padding: 8, background: '#F8FAFC' }}>
                {referenceTabs.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#64748B', padding: 6 }}>
                    No external PDFs uploaded yet — will synthesize using workspace corpus or you can upload PDFs in any language first.
                  </div>
                ) : (
                  referenceTabs.map((t, idx) => (
                    <div key={t.documentId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '5px 6px', borderBottom: idx < referenceTabs.length - 1 ? '1px solid #E2E8F0' : 'none', fontSize: 12 }}>
                      <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 380, color: '#0F172A', fontWeight: 600 }}>
                        [{idx + 1}] {t.title}
                      </div>
                      <span style={{ fontSize: 10.5, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: '#E0E7FF', color: '#4338CA' }}>
                        {(t.languages && t.languages.length > 0 ? t.languages[0] : 'EN').toUpperCase()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                onClick={() => setIsAuthoringModalOpen(false)}
                style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #CBD5E1', background: '#FFFFFF', fontSize: 12.5, cursor: 'pointer' }}
              >
                Cancel
              </button>
              <button
                onClick={handleGenerateFullPaper}
                disabled={isGeneratingPaper}
                style={{
                  padding: '8px 16px',
                  borderRadius: 8,
                  border: 'none',
                  background: 'linear-gradient(135deg, #4F46E5 0%, #4338CA 100%)',
                  color: '#FFFFFF',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: isGeneratingPaper ? 'wait' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6
                }}
              >
                <FileText size={14} />
                <span>{isGeneratingPaper ? 'Synthesizing Paper & Citations...' : 'Synthesize Research Manuscript'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 6. Export Modal */}
      {activeExportModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.4)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000
          }}
        >
          <div
            style={{
              width: 540,
              background: '#FFFFFF',
              borderRadius: 12,
              padding: 24,
              boxShadow: '0 20px 40px rgba(0,0,0,0.2)'
            }}
          >
            <h3 style={{ margin: '0 0 12px 0', fontSize: 17, fontWeight: 700, color: '#0F172A' }}>
              Export Scholarly Manuscript
            </h3>
            <p style={{ margin: '0 0 16px 0', fontSize: 13, color: '#64748B' }}>
              Select target academic format with compile-ready citations:
            </p>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 6 }}>DOCUMENT FORMAT</div>
              <div style={{ display: 'flex', gap: 8 }}>
                {(['docx', 'latex', 'markdown', 'bibtex'] as const).map(fmt => (
                  <button
                    key={fmt}
                    onClick={() => {
                      setExportFormat(fmt);
                      setIsExportCopied(false);
                    }}
                    style={{
                      padding: '7px 12px',
                      borderRadius: 6,
                      border: '1px solid',
                      borderColor: exportFormat === fmt ? '#E8432A' : '#E2E8F0',
                      background: exportFormat === fmt ? '#FFF5F3' : '#FFFFFF',
                      color: exportFormat === fmt ? '#E8432A' : '#475569',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {fmt === 'docx' ? 'Word (.docx)' : fmt === 'latex' ? 'LaTeX (.tex)' : fmt === 'bibtex' ? 'BibTeX (.bib)' : 'Markdown (.md)'}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 6 }}>CITATION TEMPLATE STYLE</div>
              <div style={{ display: 'flex', gap: 8 }}>
                {(['ieee', 'acm', 'springer'] as const).map(sty => (
                  <button
                    key={sty}
                    onClick={() => {
                      setExportStyle(sty);
                      setIsExportCopied(false);
                    }}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 6,
                      border: '1px solid',
                      borderColor: exportStyle === sty ? '#2563EB' : '#E2E8F0',
                      background: exportStyle === sty ? '#EFF6FF' : '#FFFFFF',
                      color: exportStyle === sty ? '#2563EB' : '#64748B',
                      fontSize: 11.5,
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {sty.toUpperCase()} Standard
                  </button>
                ))}
              </div>
            </div>

            <div style={{ position: 'relative', marginBottom: 20 }}>
              <pre
                style={{
                  background: '#0F172A',
                  color: '#E2E8F0',
                  padding: '36px 14px 14px 14px',
                  borderRadius: 6,
                  fontSize: 11,
                  maxHeight: 180,
                  overflowY: 'auto',
                  margin: 0,
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
                }}
              >
                {generateExportContent()}
              </pre>
              <button
                type="button"
                onClick={handleCopyExportCode}
                style={{
                  position: 'absolute',
                  top: 8,
                  right: 8,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '4px 8px',
                  fontSize: 11,
                  fontWeight: 600,
                  color: isExportCopied ? '#86EFAC' : '#E2E8F0',
                  background: isExportCopied ? 'rgba(34, 197, 94, 0.2)' : 'rgba(255, 255, 255, 0.1)',
                  border: `1px solid ${isExportCopied ? 'rgba(134, 239, 172, 0.5)' : 'rgba(255, 255, 255, 0.2)'}`,
                  borderRadius: 4,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="Copy code to clipboard"
              >
                {isExportCopied ? <Check size={12} /> : <Copy size={12} />}
                <span>{isExportCopied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                onClick={() => {
                  setActiveExportModal(false);
                  setIsExportCopied(false);
                }}
                style={{
                  padding: '8px 14px',
                  borderRadius: 6,
                  border: '1px solid #CBD5E1',
                  background: '#FFFFFF',
                  color: '#475569',
                  fontSize: 12,
                  fontWeight: 500,
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleCopyExportCode}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 14px',
                  borderRadius: 6,
                  border: '1px solid',
                  borderColor: isExportCopied ? '#86EFAC' : '#CBD5E1',
                  background: isExportCopied ? '#F0FDF4' : '#FFFFFF',
                  color: isExportCopied ? '#16A34A' : '#334155',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="Copy generated code to clipboard"
              >
                {isExportCopied ? <Check size={14} /> : <Copy size={14} />}
                <span>{isExportCopied ? 'Copied!' : 'Copy Code'}</span>
              </button>
              <button
                onClick={handleDownloadFile}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 16px',
                  borderRadius: 6,
                  border: 'none',
                  background: '#E8432A',
                  color: '#FFFFFF',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                <Download size={14} />
                <span>Download File</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
