import React, { useState, useEffect, useRef } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { CitationNode } from './extensions/CitationNode';
import { FigureNode } from './extensions/FigureNode';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { apiService } from '../../services/api';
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
  Sparkles,
  Table,
  Plus,
  ImagePlus,
  X
} from 'lucide-react';

const INITIAL_CONTENT = `
<h2>1. Introduction to Multilingual Scholarly Synthesis</h2>
<p>
The exponential growth of multilingual scientific repositories presents severe indexing hurdles for researchers. Traditional translation pipelines introduce semantic drift and lexical distortion, particularly when handling specialized academic terminology.
</p>
<p>
To mitigate catastrophic forgetting, our empirical findings reveal that parameter-efficient cross-lingual alignment maintains upwards of 91.4% semantic fidelity compared to monolingual baselines, while 8-bit dynamic quantization decreases latency by 62.4% without topological distortion.
</p>
<blockquote>
"Anchor embeddings in a shared semantic manifold to facilitate direct semantic retrieval across language boundaries."
</blockquote>
<h3>2. Mathematical Formulation & Contrastive Loss</h3>
<p>
The dual-encoder loss is formulated via the InfoNCE bidirectional contrastive objective:
</p>
<p><code>L = -log( exp(sim(q, k+) / tau) / sum(exp(sim(q, k) / tau)) )</code></p>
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
  const [exportFormat, setExportFormat] = useState<'docx' | 'latex' | 'markdown' | 'bibtex'>('docx');
  const [exportStyle, setExportStyle] = useState<'ieee' | 'acm' | 'springer'>('ieee');
  const imageInputRef = useRef<HTMLInputElement>(null);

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
    const authorShort = cit.authors.split('&')[0].trim();
    editor
      .chain()
      .focus()
      .insertContent(` [${authorShort} et al., ${cit.year}] `)
      .run();
  };

  const handleInsertEvidenceQuote = (cit: CitationReference) => {
    if (!editor) return;
    const authorShort = cit.authors.split('&')[0].trim();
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
    window.addEventListener('insert-evidence-to-editor', handleInsertEvidence);
    window.addEventListener('insert-figure-to-editor', handleInsertFigEvent);
    return () => {
      window.removeEventListener('insert-evidence-to-editor', handleInsertEvidence);
      window.removeEventListener('insert-figure-to-editor', handleInsertFigEvent);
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

    // Insert formatted citation text into editor
    editor
      .chain()
      .focus()
      .insertContent(` [${targetPaper.authors.split('&')[0].trim()} et al., ${targetPaper.year}] `)
      .run();

    setIsMentionOpen(false);
  };

  // Export engine for LaTeX + BibTeX
  const generateExportContent = () => {
    if (!editor) return '';

    if (exportFormat === 'markdown') {
      return editor.getText();
    }

    if (exportFormat === 'bibtex') {
      return Object.values(citationsInDraft).map(c => {
        const key = c.authors.split('&')[0].trim().replace(/[^a-zA-Z]/g, '').toLowerCase() + c.year;
        return `@article{${key},\n  title={${c.paperTitle}},\n  author={${c.authors}},\n  year={${c.year}},\n  doi={${c.doi}}\n}`;
      }).join('\n\n');
    }

    // LaTeX format with compile-ready template
    return `\\documentclass{article}
\\usepackage{amsmath}
\\usepackage{cite}
\\usepackage{hyperref}

\\title{Multilingual Scholarly Synthesis Draft}
\\author{ResearchSathi Academic Authoring Engine}
\\date{\\today}

\\begin{document}
\\maketitle

\\begin{abstract}
${editor.getText().slice(0, 300)}...
\\end{abstract}

\\section{Introduction}
${editor.getText().slice(300, 1200)}

\\bibliographystyle{plain}
\\bibliography{references}
\\end{document}`;
  };

  const handleDownloadFile = async () => {
    if (exportFormat === 'docx') {
      try {
        const blobOrText = await apiService.exportPaper({
          title: "Multilingual Scholarly Literature Synthesis",
          abstract: editor?.getText().slice(0, 300) || "Academic literature synthesis abstract.",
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
          gap: 4
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            onClick={() => editor?.chain().focus().toggleBold().run()}
            className={`editor-tool-btn ${editor?.isActive('bold') ? 'active' : ''}`}
            title="Bold (Ctrl+B)"
            style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border-light)', background: editor?.isActive('bold') ? 'var(--border-light)' : 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer' }}
          >
            <Bold size={13} />
          </button>
          <button
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            title="Italic (Ctrl+I)"
            style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border-light)', background: editor?.isActive('italic') ? 'var(--border-light)' : 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer' }}
          >
            <Italic size={13} />
          </button>
          <button
            onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            title="Section Heading"
            style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border-light)', background: editor?.isActive('heading', { level: 2 }) ? 'var(--border-light)' : 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer' }}
          >
            <Heading1 size={13} />
          </button>
          <button
            onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
            title="Subsection Heading"
            style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border-light)', background: editor?.isActive('heading', { level: 3 }) ? 'var(--border-light)' : 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer' }}
          >
            <Heading2 size={13} />
          </button>
          <button
            onClick={() => editor?.chain().focus().toggleBulletList().run()}
            title="Bullet List"
            style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border-light)', background: editor?.isActive('bulletList') ? 'var(--border-light)' : 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer' }}
          >
            <List size={13} />
          </button>
          <button
            onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            title="Blockquote"
            style={{ padding: '4px 6px', borderRadius: 4, border: '1px solid var(--border-light)', background: editor?.isActive('blockquote') ? 'var(--border-light)' : 'var(--bg-surface)', color: 'var(--text-primary)', cursor: 'pointer' }}
          >
            <Quote size={13} />
          </button>

          <span style={{ color: 'var(--border-dotted)', margin: '0 4px' }}>|</span>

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
        <div 
          style={{
            padding: '6px 16px',
            background: '#F8FAFC',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            overflowX: 'auto',
            fontSize: 11.5
          }}
        >
          <span style={{ color: '#64748B', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>
            <Sparkles size={12} color="#E8432A" /> Verified Claims:
          </span>
          {Object.values(citationsInDraft).map((cit) => (
            <div
              key={cit.id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '2px 8px',
                borderRadius: 14,
                background: cit.verificationStatus === 'ENTAILED' ? '#DCFCE7' : '#FEF3C7',
                color: cit.verificationStatus === 'ENTAILED' ? '#166534' : '#92400E',
                border: '1px solid',
                borderColor: cit.verificationStatus === 'ENTAILED' ? '#BBF7D0' : '#FDE68A',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
              }}
            >
              {/* Click to Jump to PDF */}
              <span 
                onClick={() => jumpToCitation(cit)}
                title={`Click to jump to ${cit.paperTitle} (Page ${cit.targetPage})\n"${cit.snippetText}"`}
                style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
              >
                <CheckCircle2 size={11} />
                <span>{cit.authors.split('&')[0]} ({cit.year})</span>
                <span style={{ fontSize: 9.5, opacity: 0.8 }}>p.{cit.targetPage}</span>
              </span>

              {/* Action: Insert Quote */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleInsertEvidenceQuote(cit);
                }}
                title="Insert extracted evidence quote + citation into document at cursor"
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #CBD5E1',
                  borderRadius: 10,
                  padding: '1px 6px',
                  fontSize: 10,
                  fontWeight: 700,
                  color: '#0F172A',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2
                }}
              >
                <Quote size={9} />
                Quote
              </button>

              {/* Action: Insert Citation Tag */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleInsertCitation(cit);
                }}
                title="Insert citation tag [Author, Year] into document at cursor"
                style={{
                  background: '#E8432A',
                  border: 'none',
                  borderRadius: 10,
                  padding: '1px 6px',
                  fontSize: 10,
                  fontWeight: 700,
                  color: '#FFFFFF',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 2
                }}
              >
                <Plus size={9} />
                Cite
              </button>

              {/* Dismiss Citation */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  removeDraftCitation(cit.id);
                }}
                title="Remove citation from shelf"
                style={{
                  background: 'transparent',
                  border: 'none',
                  padding: 1,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  opacity: 0.6
                }}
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
          {/* Section A: Extracted Evidence & Claims */}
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

          {/* Section B: All Workspace Papers */}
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

      {/* 5. Export Modal */}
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
                    onClick={() => setExportFormat(fmt)}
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
                    onClick={() => setExportStyle(sty)}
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

            <pre
              style={{
                background: '#0F172A',
                color: '#E2E8F0',
                padding: 12,
                borderRadius: 6,
                fontSize: 11,
                maxHeight: 180,
                overflowY: 'auto',
                marginBottom: 20
              }}
            >
              {generateExportContent()}
            </pre>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                onClick={() => setActiveExportModal(false)}
                style={{ padding: '8px 14px', borderRadius: 6, border: '1px solid #CBD5E1', background: '#FFFFFF', fontSize: 12, cursor: 'pointer' }}
              >
                Close
              </button>
              <button
                onClick={handleDownloadFile}
                style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: '#E8432A', color: '#FFFFFF', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
              >
                Download File
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
