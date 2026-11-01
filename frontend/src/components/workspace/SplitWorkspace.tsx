import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useWorkspaceStore } from '../../store/workspaceStore';
import { TabbedPdfViewer } from '../pdf/TabbedPdfViewer';
import { AcademicTipTapEditor } from '../editor/AcademicTipTapEditor';
import { DocumentMatrix } from '../matrix/DocumentMatrix';

export const SplitWorkspace: React.FC = () => {
  const { 
    editorPanelRatio, 
    setEditorPanelRatio,
    workspaceMode 
  } = useWorkspaceStore();

  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const rafIdRef = useRef<number | null>(null);

  const startDragging = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const stopDragging = useCallback(() => {
    setIsDragging(false);
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;
      if (rafIdRef.current !== null) return; // Batch to display refresh rate (60fps)

      const clientX = e.clientX;
      rafIdRef.current = requestAnimationFrame(() => {
        if (containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          const currentX = clientX - rect.left;
          const newRatio = (currentX / rect.width) * 100;
          setEditorPanelRatio(newRatio);
        }
        rafIdRef.current = null;
      });
    },
    [isDragging, setEditorPanelRatio]
  );

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', stopDragging);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    } else {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', stopDragging);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', stopDragging);
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [isDragging, handleMouseMove, stopDragging]);

  if (workspaceMode === 'matrix') {
    return <DocumentMatrix />;
  }

  return (
    <div 
      className="split-workspace-container" 
      ref={containerRef}
      style={{
        display: 'flex',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        position: 'relative',
        background: '#FFFFFF'
      }}
    >
      {/* 1. Left Panel: Academic TipTap Editor */}
      {workspaceMode !== 'reader-only' && (
        <div
          className="editor-panel-wrapper"
          data-lenis-prevent
          style={{
            width: workspaceMode === 'editor-only' ? '100%' : `${editorPanelRatio}%`,
            height: '100%',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            borderRight: workspaceMode === 'split' ? '1px solid #E2E8F0' : 'none'
          }}
        >
          <AcademicTipTapEditor />
        </div>
      )}

      {/* 2. Drag-to-Resize Center Gutter */}
      {workspaceMode === 'split' && (
        <div
          className={`split-gutter ${isDragging ? 'dragging' : ''}`}
          onMouseDown={startDragging}
          onDoubleClick={() => setEditorPanelRatio(50)}
          title="Drag to resize (Double-click to reset 50/50)"
          style={{
            width: '8px',
            cursor: 'col-resize',
            backgroundColor: isDragging ? '#E8432A' : '#F1F5F9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10,
            transition: 'background-color 0.15s ease'
          }}
        >
          <div
            style={{
              width: '3px',
              height: '24px',
              borderRadius: '2px',
              backgroundColor: isDragging ? '#FFFFFF' : '#CBD5E1'
            }}
          />
        </div>
      )}

      {/* 3. Right Panel: Multi-Tab PDF Research Reader */}
      {workspaceMode !== 'editor-only' && (
        <div
          className="pdf-panel-wrapper"
          data-lenis-prevent
          style={{
            width: workspaceMode === 'reader-only' ? '100%' : `${100 - editorPanelRatio}%`,
            height: '100%',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            background: '#F8FAFC'
          }}
        >
          <TabbedPdfViewer />
        </div>
      )}
    </div>
  );
};
