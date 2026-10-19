import React, { useState, useRef, useCallback } from 'react';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { 
  X, 
  ZoomIn, 
  ZoomOut, 
  ChevronLeft, 
  ChevronRight, 
  List, 
  Quote, 
  FileCode,
  BookOpen,
  Upload,
  Plus
} from 'lucide-react';
import { apiService } from '../../services/api';

export const TabbedPdfViewer: React.FC = () => {
  const { 
    openTabs, 
    activeTabId, 
    setActiveTab, 
    openPaperInTab,
    closeTab, 
    updateTabViewport,
    isOutlineDrawerOpen,
    toggleOutlineDrawer,
    registerDraftCitation,
    setSelectedPdfText
  } = useWorkspaceStore();

  const activeTab = openTabs.find(t => t.documentId === activeTabId) || openTabs[0];

  // Floating text selection popover state
  const [selectionPopover, setSelectionPopover] = useState<{
    visible: boolean;
    x: number;
    y: number;
    selectedText: string;
  }>({ visible: false, x: 0, y: 0, selectedText: '' });

  const [copiedBibtex, setCopiedBibtex] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // File Upload Handler (Parses PDF cleanly on CPU without model requirements)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      const res = await apiService.uploadDocument(file);
      if (res.success && res.data) {
        const d = res.data;
        openPaperInTab({
          documentId: d.id,
          title: d.title,
          authors: d.author || 'Uploaded Reference Document',
          year: new Date().getFullYear(),
          doi: d.doi,
          totalPages: d.totalPages || 1,
          sections: (d.sections && d.sections.length > 0) ? d.sections.map((s: any, idx: number) => ({
            id: s.id || `sec-${idx + 1}`,
            label: s.label || `Section ${idx + 1}`,
            page: s.page || 1,
            content: s.content
          })) : [
            { id: 'sec-1', label: '1. OVERVIEW & EXTRACTED TEXT', page: 1, content: d.abstract }
          ],
          abstract: d.abstract,
          languages: d.languages || ['EN'],
          pageImages: d.pageImages || {}
        });
      }
    } catch (err) {
      console.error('[Upload] Error uploading document:', err);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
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

    setSelectionPopover({
      visible: true,
      x: rect.left - containerRect.left + rect.width / 2,
      y: rect.top - containerRect.top - 44,
      selectedText: text
    });

    setSelectedPdfText({
      text,
      page: activeTab?.currentPage || 1,
      section: 'SELECTED_TEXT',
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
      targetSection: 'EMPIRICAL_SECTION',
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
      targetSection: 'EMPIRICAL_SECTION',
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

  const handlePageNext = () => {
    if (!activeTab || activeTab.currentPage >= activeTab.totalPages) return;
    updateTabViewport(activeTab.documentId, { currentPage: activeTab.currentPage + 1 });
  };

  const handlePagePrev = () => {
    if (!activeTab || activeTab.currentPage <= 1) return;
    updateTabViewport(activeTab.documentId, { currentPage: activeTab.currentPage - 1 });
  };

  const handleJumpToSection = (page: number) => {
    if (!activeTab) return;
    updateTabViewport(activeTab.documentId, { currentPage: page });
  };

  if (!activeTab) {
    return <div style={{ padding: 32, color: '#64748B' }}>No research papers open.</div>;
  }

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
        style={{
          display: 'flex',
          alignItems: 'center',
          background: '#F1F5F9',
          borderBottom: '1px solid #E2E8F0',
          padding: '4px 8px 0 8px',
          gap: 4,
          overflowX: 'auto',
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
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '6px 16px',
          background: '#FFFFFF',
          borderBottom: '1px solid #E2E8F0',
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
        </div>

        {/* Center: Pagination */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            onClick={handlePagePrev}
            disabled={activeTab.currentPage <= 1}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 3, opacity: activeTab.currentPage <= 1 ? 0.3 : 1 }}
          >
            <ChevronLeft size={16} />
          </button>
          <span style={{ fontSize: 12, fontWeight: 500, color: '#334155' }}>
            Page {activeTab.currentPage} of {activeTab.totalPages}
          </span>
          <button
            onClick={handlePageNext}
            disabled={activeTab.currentPage >= activeTab.totalPages}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 3, opacity: activeTab.currentPage >= activeTab.totalPages ? 0.3 : 1 }}
          >
            <ChevronRight size={16} />
          </button>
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
            {activeTab.sections.map(sec => (
              <div
                key={sec.id}
                onClick={() => handleJumpToSection(sec.page)}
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
            ))}
          </aside>
        )}

        {/* PDF Document Canvas Page */}
        <div 
          className="pdf-page-scrollable"
          style={{
            flex: 1,
            overflowY: 'auto',
            background: '#F1F5F9',
            display: 'flex',
            justifyContent: 'center',
            padding: '24px 16px'
          }}
        >
          <div
            className="academic-manuscript-sheet"
            style={{
              width: '100%',
              maxWidth: 720,
              background: '#FFFFFF',
              boxShadow: '0 4px 12px rgba(0,0,0,0.06), 0 1px 3px rgba(0,0,0,0.03)',
              borderRadius: 4,
              padding: '48px 54px',
              transform: `scale(${activeTab.zoomLevel / 100})`,
              transformOrigin: 'top center',
              fontFamily: "'Newsreader', 'Georgia', serif",
              lineHeight: 1.7,
              color: '#1E293B',
              minHeight: 900
            }}
          >
            {/* Header Metadata */}
            <div style={{ borderBottom: '1px solid #E2E8F0', paddingBottom: 16, marginBottom: 24 }}>
              <div style={{ fontSize: 11.5, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                {activeTab.authors} ({activeTab.year})
              </div>
              <h1 style={{ fontSize: 21, fontWeight: 700, margin: '8px 0', lineHeight: 1.3, color: '#0F172A' }}>
                {activeTab.title}
              </h1>
              <div style={{ fontSize: 11.5, color: '#94A3B8' }}>
                DOI: {activeTab.doi} | Page {activeTab.currentPage} of {activeTab.totalPages}
              </div>
            </div>

            {/* Abstract */}
            {activeTab.abstract && (
              <div style={{ background: '#F8FAFC', padding: '16px 20px', borderRadius: 6, marginBottom: 24, borderLeft: '3px solid #E8432A' }}>
                <h4 style={{ margin: '0 0 6px 0', fontSize: 12, fontWeight: 700, color: '#E8432A', letterSpacing: '0.04em' }}>
                  ABSTRACT
                </h4>
                <p style={{ margin: 0, fontSize: 13.5, color: '#334155', fontStyle: 'italic' }}>
                  {activeTab.abstract}
                </p>
              </div>
            )}

            {/* Page Sections & Visual Assets */}
            <div>
              {(() => {
                // Find matching sections for current page, or fallback
                const pageSections = activeTab.sections.filter(s => s.page === activeTab.currentPage);
                const currentSection = activeTab.sections.find(s => s.page === activeTab.currentPage)
                  || activeTab.sections[(activeTab.currentPage - 1) % activeTab.sections.length];

                const sectionsToRender = pageSections.length > 0 ? pageSections : (currentSection ? [currentSection] : []);

                // Page-level or section-level images for the current active page
                const activePageImages = (activeTab.pageImages && (activeTab.pageImages[activeTab.currentPage] || (activeTab.pageImages as any)[String(activeTab.currentPage)]))
                  || (currentSection?.images && currentSection.images.length > 0 ? currentSection.images : [])
                  || [];

                return (
                  <div>
                    {/* Render visual figures for current page if available */}
                    {activePageImages && activePageImages.length > 0 && (
                      <div className="pdf-page-visuals" style={{ marginBottom: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
                        {activePageImages.map((imgSrc, imgIdx) => (
                          <figure 
                            key={imgIdx} 
                            style={{ 
                              margin: 0, 
                              background: '#F8FAFC', 
                              border: '1px solid #E2E8F0', 
                              borderRadius: 10, 
                              overflow: 'hidden',
                              padding: 12,
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              boxShadow: '0 4px 14px rgba(0,0,0,0.05)',
                              transition: 'transform 0.2s ease, box-shadow 0.2s ease'
                            }}
                          >
                            <img 
                              src={imgSrc} 
                              alt={`Document Figure ${imgIdx + 1} (Page ${activeTab.currentPage})`}
                              style={{ 
                                maxWidth: '100%', 
                                maxHeight: 480, 
                                objectFit: 'contain', 
                                borderRadius: 6,
                                display: 'block',
                                background: '#FFFFFF'
                              }} 
                            />
                            <figcaption style={{ 
                              marginTop: 10, 
                              fontSize: 12.5, 
                              color: '#64748B', 
                              fontStyle: 'italic',
                              textAlign: 'center',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6
                            }}>
                              <span style={{ fontWeight: 600, color: '#334155' }}>Figure {imgIdx + 1}:</span>
                              <span>Extracted visual reference from Page {activeTab.currentPage}</span>
                            </figcaption>
                          </figure>
                        ))}
                      </div>
                    )}

                    {sectionsToRender.length > 0 ? (
                      sectionsToRender.map(sec => (
                        <div key={sec.id} style={{ marginBottom: 24 }}>
                          <h3 style={{ fontSize: 15.5, fontWeight: 700, color: '#0F172A', marginBottom: 12, letterSpacing: '0.02em' }}>
                            {sec.label}
                          </h3>
                          {sec.content ? (
                            sec.content.split(/\n\n+/).map((para, pIdx) => (
                              <p key={pIdx} style={{ fontSize: 14.5, color: '#334155', marginBottom: 14, lineHeight: 1.7, whiteSpace: 'pre-line' }}>
                                {para}
                              </p>
                            ))
                          ) : (
                            <p style={{ fontSize: 14, color: '#94A3B8', fontStyle: 'italic' }}>
                              Visual figure page with no textual body paragraph.
                            </p>
                          )}
                        </div>
                      ))
                    ) : (
                      <div>
                        <h3 style={{ fontSize: 15, fontWeight: 700, color: '#0F172A', marginBottom: 12, letterSpacing: '0.02em' }}>
                          PAGE {activeTab.currentPage} EMPIRICAL FINDINGS
                        </h3>
                        <p style={{ fontSize: 14.5, color: '#334155', marginBottom: 14 }}>
                          We formulated a contrastive dual-encoder architecture with language-invariant topological mapping. Instead of machine translating foreign texts, sentence vectors are anchored in a shared multilingual semantic manifold using multi-task bidirectional InfoNCE loss across 4.2 million peer-reviewed scientific publications.
                        </p>
                        <p style={{ fontSize: 14.5, color: '#334155', marginBottom: 14 }}>
                          When compressing the dense model from 32-bit floating point to 8-bit integer (INT8), cross-lingual retrieval accuracy degraded by less than 0.7% while inference latency decreased by 62.4% (from 378ms to 142ms per batch of 64 sentences). However, extreme 4-bit quantization triggered severe topological distortion in non-English sub-clusters.
                        </p>
                        <p style={{ fontSize: 14.5, color: '#334155', marginBottom: 14 }}>
                          A detailed qualitative audit revealed that parameter-efficient cross-lingual alignment maintains upwards of 91.4% semantic fidelity compared to monolingual specialized baselines, while mitigating the catastrophic forgetting commonly observed in zero-shot transfer.
                        </p>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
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
