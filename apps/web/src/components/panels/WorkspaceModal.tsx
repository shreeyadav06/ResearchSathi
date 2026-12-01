"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  X,
  Plus,
  Search,
  FolderKanban,
  Trash2,
  ArrowRight,
  Check,
  Code2,
} from "lucide-react";
import { WorkspaceRecord } from "@/lib/firestoreWorkspaces";

interface WorkspaceModalProps {
  workspaces: WorkspaceRecord[];
  currentWorkspaceId: string;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (input: { name: string; description?: string; tags?: string[] }) => Promise<WorkspaceRecord>;
  onDeleteWorkspace: (workspaceId: string) => Promise<void>;
  onClose: () => void;
}

export function WorkspaceModal({
  workspaces,
  currentWorkspaceId,
  onSelectWorkspace,
  onCreateWorkspace,
  onDeleteWorkspace,
  onClose,
}: WorkspaceModalProps) {
  const [filterText, setFilterText] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(workspaces.length === 0);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTags, setNewTags] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const filtered = workspaces.filter((ws) => {
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase();
    return (
      ws.title.toLowerCase().includes(q) ||
      ws.description.toLowerCase().includes(q) ||
      ws.tags.some((t) => t.toLowerCase().includes(q))
    );
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim();
    if (!cleanName) {
      setErrorMsg("Enter a workspace name.");
      return;
    }
    setIsSubmitting(true);
    setErrorMsg("");
    try {
      const tags = newTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const created = await onCreateWorkspace({
        name: cleanName,
        description: newDesc.trim() || undefined,
        tags,
      });
      setNewName("");
      setNewDesc("");
      setNewTags("");
      setShowCreateForm(false);
      onSelectWorkspace(created.id);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not create workspace.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Research Workspaces"
    >
      <div className="w-full max-w-xl nb-card bg-[#EEE4D1] border-[3px] border-[#141413] shadow-[6px_6px_0_#141413] overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-5 border-b-[2.5px] border-[#141413] bg-[#EEE4D1] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-[6px] bg-[#C4452D] border-2 border-[#141413] shadow-[2px_2px_0_#141413] flex items-center justify-center text-[#FFFFFF] shrink-0">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-[#141413] leading-tight">
                Research Workspaces
              </h3>
              <p className="text-[11px] font-semibold text-[#4A443A] mt-0.5">
                Create or switch isolated research workspaces
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspaces dialog"
            className="nb-icon-btn p-1.5 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-5 py-3 border-b-[2.5px] border-[#141413] bg-[#D9C9A5] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="nb-input flex items-center gap-2 px-3 py-1.5 flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-[#141413] shrink-0" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter workspaces..."
              className="w-full bg-transparent outline-none text-xs font-semibold text-[#141413] placeholder:text-[#4A443A]"
            />
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/projects"
              onClick={onClose}
              className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] px-3 py-1.5 text-xs"
            >
              Workspace Hub
            </Link>
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="nb-btn nb-btn-primary px-3.5 py-1.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showCreateForm ? "Cancel" : "New Workspace"}</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-3">
          {showCreateForm && (
            <form
              onSubmit={handleCreate}
              className="p-4 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413] flex flex-col gap-3"
            >
              <div className="text-xs font-extrabold text-[#141413] uppercase tracking-wider">
                Create Separate Workspace
              </div>
              {errorMsg && (
                <div className="text-xs text-[#C4452D] font-bold">{errorMsg}</div>
              )}
              <div>
                <label className="block text-[11px] font-bold text-[#141413] mb-1">
                  Workspace Name *
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  maxLength={80}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. ACL 2026 Draft, BioNLP Survey"
                  className="nb-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#141413] mb-1">
                  Description
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Scope, research questions, or collaborators..."
                  className="nb-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-[#141413] mb-1">
                  Tags (comma separated)
                </label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="NLP, PRISMA, DeBERTa"
                  className="nb-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="nb-btn nb-btn-surface px-3 py-1.5 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !newName.trim()}
                  className="nb-btn nb-btn-primary px-4 py-1.5 text-xs"
                >
                  {isSubmitting ? "Creating..." : "Create & Open"}
                </button>
              </div>
            </form>
          )}

          {filtered.length === 0 ? (
            <div className="text-center py-8 text-xs font-semibold text-[#4A443A]">
              {workspaces.length === 0
                ? "No workspaces yet. Create your first workspace above to start discovering and saving papers."
                : <>No workspaces match &ldquo;{filterText}&rdquo;.</>}
            </div>
          ) : (
            filtered.map((ws) => {
              const isActive = ws.id === currentWorkspaceId;
              return (
                <div
                  key={ws.id}
                  className={`p-4 rounded-[6px] border-2 border-[#141413] shadow-[3px_3px_0_#141413] flex items-start justify-between gap-3 ${
                    isActive
                      ? "bg-[#FFFFFF]"
                      : "bg-[#FFFFFF] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0_#141413] transition-transform"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[#141413] truncate">
                        {ws.title}
                      </span>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#C4452D] text-[#FFFFFF] border border-[#141413] text-[10px] font-extrabold">
                          <Check className="w-2.5 h-2.5" /> Active
                        </span>
                      )}
                    </div>
                    {ws.description && (
                      <p className="text-xs font-medium text-[#4A443A] mt-1 line-clamp-2">
                        {ws.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {ws.tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-[4px] bg-[#EEE4D1] border border-[#141413] text-[#141413] text-[10px] font-bold"
                        >
                          {tag}
                        </span>
                      ))}
                      <span className="text-[11px] text-[#4A443A] font-bold ml-auto tabular-nums">
                        {ws.paperCount} saved items
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectWorkspace(ws.id);
                        onClose();
                      }}
                      className={`nb-btn px-3 py-1.5 text-xs ${
                        isActive ? "nb-btn-primary" : "nb-btn-dark"
                      }`}
                    >
                      <span>{isActive ? "Opened" : "Open"}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>

                    <Link
                      href="/split-academic-workspace"
                      onClick={() => {
                        onSelectWorkspace(ws.id);
                        onClose();
                      }}
                      className="nb-icon-btn p-2"
                      title="Open workspace in LaTeX Suite"
                      aria-label={`Open ${ws.title} in LaTeX Suite`}
                    >
                      <Code2 className="w-3.5 h-3.5" />
                    </Link>

                    <button
                      type="button"
                      onClick={() => {
                        void onDeleteWorkspace(ws.id);
                      }}
                      className="nb-icon-btn p-2 hover:bg-[#C4452D] hover:text-[#FFFFFF]"
                      title="Delete workspace"
                      aria-label={`Delete ${ws.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

