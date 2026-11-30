import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { 
  X, 
  ZoomIn, 
  ZoomOut, 
  List, 
  Quote, 
  FileCode,
  BookOpen,
  Upload,
  Plus,
  ImagePlus,
  Image,
  Check,
  Copy,
  Table as TableIcon,
  Trash2
} from 'lucide-react';
import { useResearch } from '../../context/ResearchContext';
import { ReferencePaperUploadZone } from '../common/ReferencePaperUploadZone';
import {
  isSyntheticAuthor,
  isSyntheticAbstract,
  isSyntheticDoi,
  isSyntheticAffiliation,
  isSyntheticSectionLabel,
  isSyntheticContent
} from '../../utils/documentSanitizer';

export const TabbedPdfViewer: React.FC = () => {
  const { uploadPaper, setCurrentPage } = useResearch();
  const { 
    openTabs, 
    activeTabId, 
    setActiveTab, 
    closeTab, 
    clearAllTabs,
    updateTabViewport,
    isOutlineDrawerOpen,
    toggleOutlineDrawer,
    registerDraftCitation,
    setSelectedPdfText
  } = useWorkspaceStore();

  const activeTab = openTabs.find(t => t.documentId === activeTabId) || openTabs[0];

  // Floating text selection popover state with section figure awareness
  const [selectionPopover, setSelectionPopover] = useState<{
    visible: boolean;
    x: number;
    y: number;
    selectedText: string;
    sectionImage?: string;
    sectionLabel?: string;
  }>({ visible: false, x: 0, y: 0, selectedText: '' });

  const [justInsertedFigure, setJustInsertedFigure] = useState<string | null>(null);
  const [justInsertedTable, setJustInsertedTable] = useState<string | null>(null);
  const [copiedTableId, setCopiedTableId] = useState<string | null>(null);
  const [copiedBibtex, setCopiedBibtex] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const tabStripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = tabStripRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (el.scrollWidth > el.clientWidth) {
        e.preventDefault();
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        el.scrollLeft += delta;
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [openTabs]);

  // File Upload Handler (Parses PDF cleanly on CPU without model requirements)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      await uploadPaper(file);
    } catch (err) {
      console.error('[Upload] Error uploading document:', err);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const renderWithCitations = (text: string) => {
    if (!text) return null;
    return text.split(/(\[\d+\])/g).map((part, idx) => {
      if (/^\[\d+\]$/.test(part)) {
        return (
          <span key={idx} className="citation-tag" title="Scholarly Citation Reference">
            {part}
          </span>
        );
      }
      return part;
    });
  };

  // Monitor text selection across document canvas
  const handleMouseUp = useCallback(() => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) {
      setSelectionPopover(prev => ({ ...prev, visible: false }));
      return;
    }

    const text = selection.toString().trim();
    if (text.length < 5) return;

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const containerRect = containerRef.current?.getBoundingClientRect() || { left: 0, top: 0 };

    // Detect if selection is inside a section with image
    let foundImg: string | undefined;
    let sectionLabel: string | undefined;

    const node = range.commonAncestorContainer;
    const element = (node.nodeType === 1 ? node : node.parentElement) as HTMLElement | null;
    const sectionEl = element?.closest('.paper-section');
    if (sectionEl) {
      const imgEl = sectionEl.querySelector('img');
      if (imgEl) {
        foundImg = imgEl.getAttribute('src') || undefined;
      }
      const labelEl = sectionEl.querySelector('.section-label');
      if (labelEl) {
        sectionLabel = labelEl.textContent?.trim() || undefined;
      }
    }

    // Fallback: if activeTab has pageImages for current page
    if (!foundImg && activeTab?.pageImages && activeTab.currentPage) {
      const imgsForPage = activeTab.pageImages[activeTab.currentPage] || (activeTab.pageImages as any)[String(activeTab.currentPage)];
      if (imgsForPage && imgsForPage.length > 0) {
        foundImg = imgsForPage[0];
      }
    }

    setSelectionPopover({
      visible: true,
      x: rect.left - containerRect.left + rect.width / 2,
      y: rect.top - containerRect.top - 44,
      selectedText: text,
      sectionImage: foundImg,
      sectionLabel: sectionLabel || 'Empirical Analysis'
    });

    setSelectedPdfText({
      text,
      page: activeTab?.currentPage || 1,
      section: sectionLabel || 'SELECTED_TEXT',
      documentId: activeTab?.documentId || 'doc-101'
    });
  }, [activeTab, setSelectedPdfText]);

  // Extract as Evidence action
  const handleExtractEvidence = () => {
    if (!selectionPopover.selectedText || !activeTab) return;
    
    const newCitationId = `cit-${Date.now().toString().slice(-4)}`;
    registerDraftCitation({
      id: newCitationId,
      paperId: activeTab.documentId,
      paperTitle: activeTab.title,
      authors: activeTab.authors,
      year: activeTab.year,
      doi: activeTab.doi,
      targetPage: activeTab.currentPage,
      targetSection: selectionPopover.sectionLabel || 'EMPIRICAL_SECTION',
      snippetText: selectionPopover.selectedText,
      verificationStatus: 'CHECKING',
      verificationConfidence: 0.89,
      intent: 'METHOD'
    });

    setSelectionPopover(prev => ({ ...prev, visible: false }));
    window.getSelection()?.removeAllRanges();
  };

  // Direct Insert to Draft action
  const handleInsertToDraftDirectly = () => {
    if (!selectionPopover.selectedText || !activeTab) return;

    const newCitationId = `cit-${Date.now().toString().slice(-4)}`;
    const citationData = {
      id: newCitationId,
      paperId: activeTab.documentId,
      paperTitle: activeTab.title,
      authors: activeTab.authors,
      year: activeTab.year,
      doi: activeTab.doi,
      targetPage: activeTab.currentPage,
      targetSection: selectionPopover.sectionLabel || 'EMPIRICAL_SECTION',
      snippetText: selectionPopover.selectedText,
      verificationStatus: 'CHECKING' as const,
      verificationConfidence: 0.94,
      intent: 'METHOD' as const
    };

    registerDraftCitation(citationData);
    window.dispatchEvent(new CustomEvent('insert-evidence-to-editor', { detail: citationData }));

    setSelectionPopover(prev => ({ ...prev, visible: false }));
    window.getSelection()?.removeAllRanges();
  };

  // Direct Insert Figure to Draft action
  const handleInsertFigureDirectly = (imgSrc: string, caption?: string, sectionLabel?: string) => {
    if (!activeTab) return;
    const figureData = {
      src: imgSrc,
      caption: caption || `Figure: Extracted visual asset from ${sectionLabel || 'Reference Paper'}`,
      paperTitle: activeTab.title,
      sourceSection: sectionLabel || 'Visual Asset'
    };
    window.dispatchEvent(new CustomEvent('insert-figure-to-editor', { detail: figureData }));
    setJustInsertedFigure(imgSrc);
    setTimeout(() => setJustInsertedFigure(null), 2500);
    setSelectionPopover(prev => ({ ...prev, visible: false }));
  };

  // Direct Insert Table to Draft action
  const handleInsertTableDirectly = (tbl: any, sectionLabel?: string) => {
    if (!activeTab) return;
    const tableHtml = `
      <div class="academic-table-wrapper" style="margin: 16px 0;">
        <p><strong>${tbl.title}</strong></p>
        <table border="1" cellpadding="6" style="border-collapse: collapse; width: 100%; border: 1px solid #CBD5E1;">
          <thead>
            <tr style="background: #F1F5F9;">
              ${tbl.headers.map((h: string) => `<th style="border: 1px solid #CBD5E1; padding: 6px 10px; text-align: left;">${h}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${tbl.rows.map((r: string[]) => `
              <tr>
                ${r.map((cell: string) => `<td style="border: 1px solid #CBD5E1; padding: 6px 10px;">${cell}</td>`).join('')}
              </tr>
            `).join('')}
          </tbody>
        </table>
        <p style="font-size: 11px; color: #64748B; font-style: italic;">Source: ${activeTab.title}${sectionLabel ? ` (${sectionLabel})` : ''}</p>
      </div>
    `;

    window.dispatchEvent(new CustomEvent('insert-table-to-editor', { 
      detail: { 
        html: tableHtml, 
        table: tbl, 
        paperTitle: activeTab.title,
        sourceSection: sectionLabel || 'Table Asset'
      } 
    }));
    setJustInsertedTable(tbl.id);
    setTimeout(() => setJustInsertedTable(null), 2500);
  };

  // Copy table as TSV to clipboard
  const handleCopyTable = (tbl: any) => {
    const headerRow = tbl.headers.join('\t');
    const dataRows = tbl.rows.map((r: string[]) => r.join('\t')).join('\n');
    const fullTsv = `${tbl.title}\n${headerRow}\n${dataRows}`;
    navigator.clipboard.writeText(fullTsv);
    setCopiedTableId(tbl.id);
    setTimeout(() => setCopiedTableId(null), 2000);
  };

  // Insert both text evidence quote AND section figure into draft
  const handleInsertWithFigure = () => {
    if (!selectionPopover.selectedText || !activeTab) return;
    const imgSrc = selectionPopover.sectionImage;
    const secLabel = selectionPopover.sectionLabel;

    handleInsertToDraftDirectly();

    if (imgSrc) {
      setTimeout(() => {
        handleInsertFigureDirectly(
          imgSrc,
          `Figure: Extracted visual asset from ${secLabel || 'Reference'} (${activeTab.title})`,
          secLabel
        );
      }, 80);
    }
  };

  // Generate BibTeX Citation action
  const handleGenerateBibtex = () => {
    if (!activeTab) return;
    const firstAuthor = activeTab.authors.split('&')[0].trim().replace(/[^a-zA-Z]/g, '');
    const bibtex = `@article{${firstAuthor.toLowerCase()}${activeTab.year},\n  title={${activeTab.title}},\n  author={${activeTab.authors}},\n  year={${activeTab.year}},\n  doi={${activeTab.doi}}\n}`;
    navigator.clipboard.writeText(bibtex);
    setCopiedBibtex(true);
    setTimeout(() => setCopiedBibtex(false), 2000);
  };

  // Zoom handlers
  const handleZoomIn = () => {
    if (!activeTab || activeTab.zoomLevel >= 150) return;
    updateTabViewport(activeTab.documentId, { zoomLevel: activeTab.zoomLevel + 10 });
  };

  const handleZoomOut = () => {
    if (!activeTab || activeTab.zoomLevel <= 70) return;
    updateTabViewport(activeTab.documentId, { zoomLevel: activeTab.zoomLevel - 10 });
  };

  const handleJumpToSection = (page: number, secId?: string) => {
    if (!activeTab) return;
    updateTabViewport(activeTab.documentId, { currentPage: page });
    setCurrentPage(page);
    if (secId) {
      const el = document.getElementById(secId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    const pageEl = document.querySelector(`[data-page="${page}"]`);
    if (pageEl) {
      pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (!activeTab) {
    return <ReferencePaperUploadZone />;
  }

  const isLandscape = activeTab.orientation === 'landscape' || (activeTab.aspectRatio != null && activeTab.aspectRatio > 1.1);

  return (
    <div 
      className="tabbed-pdf-viewer" 
      ref={containerRef}
      onMouseUp={handleMouseUp}
      style={{ display: 'flex', flexDirection: 'column', height: '100%', position: 'relative', overflow: 'hidden' }}
    >
      {/* 1. Multi-Document Top Tab Rail */}
      <div 
        className="pdf-multi-tab-bar"
        ref={tabStripRef}
        style={{
          display: 'flex',
          alignItems: 'center',
          background: '#F1F5F9',
          borderBottom: '1px solid #E2E8F0',
          padding: '4px 8px 0 8px',
          gap: 4,
          overflowX: 'auto',
          overflowY: 'hidden',
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
          minHeight: '38px'
        }}
      >
        {openTabs.map(tab => {
          const isActive = tab.documentId === activeTab.documentId;
          return (
            <div
              key={tab.documentId}
              onClick={() => setActiveTab(tab.documentId)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 12px',
                borderRadius: '6px 6px 0 0',
                background: isActive ? '#FFFFFF' : 'transparent',
                border: isActive ? '1px solid #E2E8F0' : '1px solid transparent',
                borderBottom: isActive ? '1px solid #FFFFFF' : 'none',
                cursor: 'pointer',
                fontSize: 12,
                fontWeight: isActive ? 600 : 500,
                color: isActive ? '#0F172A' : '#64748B',
                maxWidth: 220,
                flexShrink: 0,
                transition: 'all 0.15s ease'
              }}
            >
              <BookOpen size={13} color={isActive ? '#E8432A' : '#94A3B8'} />
              <span 
                style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                title={tab.title}
              >
                {tab.title}
              </span>
              {(tab.orientation === 'landscape' || (tab.aspectRatio != null && tab.aspectRatio > 1.1)) && (
                <span className="pdf-tab-orientation-badge" title="Landscape document format">
                  WIDE
                </span>
              )}
              <span 
                className="pdf-tab-lang-badge"
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '1px 5px',
                  borderRadius: 4,
                  background: isActive ? 'rgba(232, 67, 42, 0.1)' : 'rgba(0, 0, 0, 0.05)',
                  color: isActive ? '#E8432A' : '#64748B',
                  letterSpacing: '0.5px',
                  flexShrink: 0
                }}
                title={`Primary Language: ${(tab.languages && tab.languages.length > 0) ? tab.languages[0] : 'EN'}`}
              >
                {(tab.languages && tab.languages.length > 0) ? tab.languages[0] : 'EN'}
              </span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(tab.documentId);
                }}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  padding: 2,
                  display: 'flex',
                  alignItems: 'center',
                  borderRadius: 4,
                  color: '#94A3B8'
                }}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}

        {/* Upload Reference PDF Trigger */}
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          title="Upload Academic Reference Document (PDF)"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '5px 11px',
            borderRadius: 6,
            background: isUploading ? '#F8FAFC' : '#FFFFFF',
            border: '1px dashed #CBD5E1',
            color: '#334155',
            fontSize: 11.5,
            fontWeight: 600,
            cursor: isUploading ? 'not-allowed' : 'pointer',
            whiteSpace: 'nowrap',
            marginLeft: 4,
            transition: 'all 0.15s ease'
          }}
        >
          <Upload size={12} color="#E8432A" />
          <span>{isUploading ? 'Extracting Text...' : '+ Upload Paper'}</span>
        </button>

        {openTabs.length > 0 && (
          <button
            onClick={() => {
              if (window.confirm("Remove all reference papers from workspace?")) {
                clearAllTabs();
              }
            }}
            title="Remove all reference papers"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '5px 9px',
              borderRadius: 6,
              background: '#FFFFFF',
              border: '1px solid #E2E8F0',
              color: '#64748B',
              fontSize: 11.5,
              cursor: 'pointer',
              marginLeft: 4,
              transition: 'all 0.15s ease'
            }}
          >
            <Trash2 size={12} />
            <span>Clear All</span>
          </button>
        )}

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileUpload}
          accept=".pdf"
          style={{ display: 'none' }}
        />
      </div>

      {/* 2. PDF Viewer Sub-Toolbar */}
      <div 
        className="pdf-subtoolbar"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '6px 16px',
          background: 'var(--bg-surface)',
          borderBottom: '1px solid var(--border-light)',
          fontSize: 12
        }}
      >
        {/* Left: Outline Drawer Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            onClick={toggleOutlineDrawer}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: isOutlineDrawerOpen ? '#FFF1EE' : '#F8FAFC',
              border: '1px solid',
              borderColor: isOutlineDrawerOpen ? '#FCD9D4' : '#E2E8F0',
              color: isOutlineDrawerOpen ? '#E8432A' : '#475569',
              padding: '4px 8px',
              borderRadius: 6,
              cursor: 'pointer',
              fontWeight: 500,
              fontSize: 11.5
            }}
          >
            <List size={13} />
            <span>TOC Outline</span>
          </button>

          <span style={{ color: '#94A3B8' }}>|</span>

          <span style={{ fontSize: 11.5, color: '#64748B' }}>
            DOI: <strong>{activeTab.doi}</strong>
          </span>

          {isLandscape && (
            <>
              <span style={{ color: '#94A3B8' }}>|</span>
              <span className="paper-orientation-badge" title="Landscape format (wide visual layout)">
                LANDSCAPE
              </span>
            </>
          )}
        </div>

        {/* Right: Zoom Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button onClick={handleZoomOut} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 3, color: '#64748B' }}>
            <ZoomOut size={15} />
          </button>
          <span style={{ fontSize: 11.5, color: '#475569', width: 34, textAlign: 'center' }}>
            {activeTab.zoomLevel}%
          </span>
          <button onClick={handleZoomIn} style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 3, color: '#64748B' }}>
            <ZoomIn size={15} />
          </button>
        </div>
      </div>

      {/* 3. Main Document Viewport + Collapsible Section Drawer */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden', position: 'relative' }}>
        {/* Section Outline Drawer */}
        {isOutlineDrawerOpen && (
          <aside 
            style={{
              width: 210,
              background: '#FFFFFF',
              borderRight: '1px solid #E2E8F0',
              overflowY: 'auto',
              padding: '12px 10px',
              fontSize: 12,
              zIndex: 5
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', marginBottom: 8, letterSpacing: '0.04em' }}>
              Sections & TOC
            </div>
            {(() => {
              const visibleSections = (activeTab.sections || []).filter(
                sec => sec.label && !isSyntheticSectionLabel(sec.label)
              );
              if (visibleSections.length === 0 && activeTab.totalPages <= 1) {
                return (
                  <div style={{ color: '#94A3B8', fontSize: 11, fontStyle: 'italic', padding: '8px 4px' }}>
                    Single-page document
                  </div>
                );
              }
              if (visibleSections.length === 0 && activeTab.totalPages > 1) {
                return Array.from({ length: activeTab.totalPages }, (_, i) => i + 1).map(p => (
                  <div
                    key={`page-${p}`}
                    onClick={() => handleJumpToSection(p)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '6px 8px',
                      borderRadius: 6,
                      cursor: 'pointer',
                      color: p === activeTab.currentPage ? '#E8432A' : '#334155',
                      background: p === activeTab.currentPage ? '#FFF5F3' : 'transparent',
                      fontWeight: p === activeTab.currentPage ? 600 : 400,
                      marginBottom: 2
                    }}
                  >
                    <span>Page {p}</span>
                    <span style={{ fontSize: 10.5, color: '#94A3B8' }}>p.{p}</span>
                  </div>
                ));
              }
              return visibleSections.map(sec => (
                <div
                  key={sec.id}
                  onClick={() => handleJumpToSection(sec.page, sec.id)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '6px 8px',
                    borderRadius: 6,
                    cursor: 'pointer',
                    color: sec.page === activeTab.currentPage ? '#E8432A' : '#334155',
                    background: sec.page === activeTab.currentPage ? '#FFF5F3' : 'transparent',
                    fontWeight: sec.page === activeTab.currentPage ? 600 : 400,
                    marginBottom: 2
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {sec.label}
                  </span>
                  <span style={{ fontSize: 10.5, color: '#94A3B8' }}>p.{sec.page}</span>
                </div>
              ));
            })()}
          </aside>
        )}

        {/* PDF Document Canvas Page */}
        <div 
          className="pdf-page-scrollable"
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'auto',
            background: 'var(--canvas-bg, #F8FAFC)',
            display: 'flex',
            justifyContent: 'center',
            padding: '24px 20px',
            scrollBehavior: 'smooth'
          }}
        >
          <article 
            className={`academic-paper-card ${isLandscape ? "landscape" : ""}`} 
            style={{ 
              transform: `scale(${activeTab.zoomLevel / 100})`, 
              transformOrigin: "top center",
              margin: '0 auto 48px auto',
              maxWidth: isLandscape ? "1140px" : undefined
            }}
          >
            {/* Paper Top Metadata */}
            <div className="paper-meta-top">
              {activeTab.authors && !isSyntheticAuthor(activeTab.authors) ? (
                <span className="paper-author">{activeTab.authors}</span>
              ) : (
                <div />
              )}
              <div className="paper-meta-badges" style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6 }}>
                {isLandscape && (
                  <span className="paper-orientation-badge" title="Landscape format (wide layout)">
                    LANDSCAPE
                  </span>
                )}
                <span className="paper-lang-badge" title={`Primary Language: ${(activeTab.languages && activeTab.languages.length > 0) ? activeTab.languages[0] : 'EN'}`}>
                  {(activeTab.languages && activeTab.languages.length > 0)
                    ? activeTab.languages[0]
                    : "EN"}
                </span>
              </div>
            </div>

            <h1 className="paper-title">{activeTab.title}</h1>

            {/* Subtitle / DOI / Page info */}
            {(() => {
              const hasRealDoi = activeTab.doi && !isSyntheticDoi(activeTab.doi);
              const hasRealAffiliation = (activeTab as any).affiliation && !isSyntheticAffiliation((activeTab as any).affiliation);
              const parts: string[] = [];
              if (hasRealAffiliation) parts.push((activeTab as any).affiliation);
              if (hasRealDoi) parts.push(`DOI: ${activeTab.doi}`);
              if (parts.length === 0) return null;
              return (
                <div className="paper-affiliation">
                  {parts.join(" | ")}
                </div>
              );
            })()}

            {/* Abstract - only show if genuinely present and non-synthetic */}
            {activeTab.abstract && !isSyntheticAbstract(activeTab.abstract) && (
              <div className="paper-section">
                <h4 className="section-label">ABSTRACT</h4>
                <p className="paper-paragraph">
                  {renderWithCitations(activeTab.abstract)}
                </p>
              </div>
            )}

            {/* Main Document Sections with Distinct Page Dividers */}
            {(() => {
              let lastRenderedPage = 1;
              return activeTab.sections && activeTab.sections.length > 0 ? activeTab.sections.map((sec, sIdx) => {
                  const secImages = (sec as any).images 
                    || (sec.page && activeTab.pageImages && (activeTab.pageImages[sec.page] || (activeTab.pageImages as any)[String(sec.page)]))
                    || [];
                  
                  const hasLabel = sec.label && !isSyntheticSectionLabel(sec.label);
                  const hasContent = sec.content && !isSyntheticContent(sec.content);
                  const hasImages = secImages && secImages.length > 0;
                  const hasTables = (sec as any).tables && (sec as any).tables.length > 0;

                  // Don't render empty section container if it has no content, images, tables, or real label
                  if (!hasLabel && !hasContent && !hasImages && !hasTables) return null;

                  const pageNum = sec.page || 1;
                  const showPageDivider = activeTab.totalPages > 1 && pageNum > 1 && pageNum > lastRenderedPage;
                  if (pageNum > lastRenderedPage) {
                    lastRenderedPage = pageNum;
                  }

                  return (
                    <React.Fragment key={sec.id || `sec-${sIdx}`}>
                      {showPageDivider && (
                        <div 
                          className="academic-page-divider" 
                          id={`tabbed-page-divider-${pageNum}`}
                          data-page={pageNum}
                        >
                          <div className="page-divider-line" />
                          <div className="page-divider-badge">
                            <BookOpen size={12} className="page-divider-icon" />
                            <span>Page {pageNum} of {activeTab.totalPages}</span>
                          </div>
                          <div className="page-divider-line" />
                        </div>
                      )}

                      <div className="paper-section" id={sec.id} data-page={pageNum}>
                    {hasLabel && (
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                        <h4 className="section-label" style={{ margin: 0 }}>{sec.label}</h4>
                        {sec.page && activeTab.totalPages > 1 && (
                          <span style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 500 }}>
                            Page {sec.page}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Render visual assets / pages cleanly without fake captions */}
                    {hasImages && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 14, margin: hasLabel ? "14px 0 18px 0" : "4px 0 16px 0" }}>
                        {secImages.map((imgSrc: string, iIdx: number) => {
                          const isInserted = justInsertedFigure === imgSrc;
                          return (
                            <figure 
                              key={iIdx} 
                              className="manuscript-figure-card"
                              style={{ 
                                margin: 0, 
                                padding: 8, 
                                background: "#FFFFFF", 
                                border: "1px solid #E2E8F0", 
                                borderRadius: 8, 
                                display: "flex", 
                                flexDirection: "column", 
                                alignItems: "center",
                                boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
                                position: "relative"
                              }}
                            >
                              <img 
                                src={imgSrc} 
                                alt={activeTab.title || `Document Page`} 
                                style={{ 
                                  maxWidth: "100%", 
                                  maxHeight: 720, 
                                  objectFit: "contain", 
                                  borderRadius: 4, 
                                  background: "#FFFFFF" 
                                }} 
                              />
                              <div 
                                style={{ 
                                  display: "flex", 
                                  justifyContent: "flex-end", 
                                  alignItems: "center", 
                                  width: "100%", 
                                  marginTop: 6,
                                  paddingTop: 6,
                                  borderTop: "1px solid #F1F5F9",
                                  gap: 10
                                }}
                              >
                                <button
                                  onClick={() => handleInsertFigureDirectly(
                                    imgSrc,
                                    activeTab.title || 'Document Figure',
                                    sec.label || 'Document'
                                  )}
                                  title="Insert into draft"
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 5,
                                    background: isInserted ? "#16A34A" : "#F8FAFC",
                                    color: isInserted ? "#FFFFFF" : "#475569",
                                    border: "1px solid #CBD5E1",
                                    padding: "4px 10px",
                                    borderRadius: 5,
                                    fontSize: 11,
                                    fontWeight: 600,
                                    cursor: "pointer",
                                    transition: "all 0.15s ease"
                                  }}
                                >
                                  {isInserted ? (
                                    <>
                                      <Check size={12} />
                                      <span>Added to Draft</span>
                                    </>
                                  ) : (
                                    <>
                                      <ImagePlus size={12} color="#E8432A" />
                                      <span>Insert to Draft</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            </figure>
                          );
                        })}
                      </div>
                    )}

                    {/* Render genuine structured tables with Insert to Draft and Copy actions */}
                    {sec.tables && sec.tables.length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 16, margin: "16px 0" }}>
                        {sec.tables.map(tbl => {
                          const isInserted = justInsertedTable === tbl.id;
                          const isCopied = copiedTableId === tbl.id;
                          return (
                            <div 
                              key={tbl.id} 
                              className="manuscript-table-card"
                              style={{
                                background: "#FFFFFF",
                                border: "1px solid #CBD5E1",
                                borderRadius: 8,
                                padding: "12px 14px",
                                boxShadow: "0 2px 8px rgba(0,0,0,0.03)"
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 8 }}>
                                <span style={{ fontSize: "12px", fontWeight: 700, color: "#0F172A", letterSpacing: "0.2px" }}>
                                  {tbl.title}
                                </span>
                                <div style={{ display: "flex", gap: 6 }}>
                                  <button
                                    onClick={() => handleCopyTable(tbl)}
                                    title="Copy table to clipboard (TSV / spreadsheet format)"
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 4,
                                      background: "#F8FAFC",
                                      border: "1px solid #CBD5E1",
                                      padding: "4px 8px",
                                      borderRadius: 5,
                                      fontSize: 11,
                                      fontWeight: 500,
                                      color: "#334155",
                                      cursor: "pointer",
                                      transition: "all 0.15s ease"
                                    }}
                                  >
                                    {isCopied ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                                    <span>{isCopied ? "Copied!" : "Copy Table"}</span>
                                  </button>
                                  <button
                                    onClick={() => handleInsertTableDirectly(tbl, sec.label)}
                                    title="Insert formatted table directly into drafted manuscript on the left"
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: 4,
                                      background: isInserted ? "#16A34A" : "#E8432A",
                                      color: "#FFFFFF",
                                      border: "none",
                                      padding: "4px 10px",
                                      borderRadius: 5,
                                      fontSize: 11,
                                      fontWeight: 600,
                                      cursor: "pointer",
                                      transition: "all 0.15s ease"
                                    }}
                                  >
                                    {isInserted ? (
                                      <>
                                        <Check size={11} />
                                        <span>Added to Draft!</span>
                                      </>
                                    ) : (
                                      <>
                                        <TableIcon size={11} />
                                        <span>+ Insert Table to Draft</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </div>
                              <div style={{ overflowX: "auto" }}>
                                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11.5px", textAlign: "left" }}>
                                  <thead>
                                    <tr style={{ background: "#F1F5F9", borderBottom: "2px solid #CBD5E1" }}>
                                      {tbl.headers.map((h: string, hIdx: number) => (
                                        <th key={hIdx} style={{ padding: "6px 8px", fontWeight: 600, color: "#1E293B", borderRight: "1px solid #E2E8F0" }}>
                                          {h}
                                        </th>
                                      ))}
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {tbl.rows.map((row: string[], rIdx: number) => (
                                      <tr key={rIdx} style={{ background: rIdx % 2 === 0 ? "#FFFFFF" : "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                                        {row.map((cell: string, cIdx: number) => (
                                          <td key={cIdx} style={{ padding: "6px 8px", color: "#334155", borderRight: "1px solid #F1F5F9" }}>
                                            {cell}
                                          </td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Authentic text content with clean paragraph flow */}
                    {hasContent && (
                      <div className="paper-paragraphs-wrapper" style={{ marginTop: hasLabel ? 4 : 8 }}>
                        {(sec.content || '').split(/\n{2,}/).map((para: string, pIdx: number) => (
                          <p key={pIdx} className="paper-paragraph" style={{ marginBottom: 12, lineHeight: 1.68 }}>
                            {renderWithCitations(para.trim())}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                </React.Fragment>
              );
            }) : null;
          })()}

            {/* Document Footer Marker */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 40, paddingTop: 16, borderTop: "1px dashed var(--border-light)", fontSize: "12px", color: "var(--text-muted)" }}>
              <span>{activeTab.title}</span>
              {activeTab.totalPages > 1 && (
                <span>Viewing Page {activeTab.currentPage} of {activeTab.totalPages}</span>
              )}
            </div>
          </article>
        </div>
      </div>

      {/* 4. Floating Text Selection Popover */}
      {selectionPopover.visible && (
        <div
          className="selection-action-popover"
          style={{
            position: 'absolute',
            left: selectionPopover.x,
            top: selectionPopover.y,
            transform: 'translateX(-50%)',
            background: '#0F172A',
            color: '#FFFFFF',
            padding: '4px 6px',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
            zIndex: 100,
            fontSize: 11.5,
            fontWeight: 500
          }}
        >
          <button
            onClick={handleExtractEvidence}
            title="Register as evidence citation on the editor shelf"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              background: '#E8432A',
              color: '#FFFFFF',
              border: 'none',
              padding: '5px 8px',
              borderRadius: 5,
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            <Quote size={12} />
            Extract as Evidence
          </button>

          <button
            onClick={handleInsertToDraftDirectly}
            title="Immediately insert quote and citation into editor draft"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              background: '#047857',
              color: '#FFFFFF',
              border: 'none',
              padding: '5px 8px',
              borderRadius: 5,
              cursor: 'pointer',
              fontWeight: 600
            }}
          >
            <Plus size={12} />
            Insert to Draft
          </button>

          {/* If the current section has an extracted figure */}
          {selectionPopover.sectionImage && (
            <button
              onClick={handleInsertWithFigure}
              title="Insert quote citation AND section figure together into editor draft"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                background: '#2563EB',
                color: '#FFFFFF',
                border: 'none',
                padding: '5px 8px',
                borderRadius: 5,
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              <ImagePlus size={12} />
              + Insert with Figure
            </button>
          )}

          {selectionPopover.sectionImage && (
            <button
              onClick={() => handleInsertFigureDirectly(
                selectionPopover.sectionImage!,
                `Figure: Extracted visual asset from ${selectionPopover.sectionLabel || 'Reference'}`,
                selectionPopover.sectionLabel
              )}
              title="Insert only the section figure into editor draft"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                background: '#334155',
                color: '#FFFFFF',
                border: 'none',
                padding: '5px 8px',
                borderRadius: 5,
                cursor: 'pointer',
                fontWeight: 600
              }}
            >
              <Image size={12} />
              Figure
            </button>
          )}

          <button
            onClick={handleGenerateBibtex}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              background: '#1E293B',
              color: '#F8FAFC',
              border: '1px solid #334155',
              padding: '5px 8px',
              borderRadius: 5,
              cursor: 'pointer'
            }}
          >
            <FileCode size={12} />
            {copiedBibtex ? 'BibTeX Copied!' : 'BibTeX'}
          </button>
        </div>
      )}
    </div>
  );
};
