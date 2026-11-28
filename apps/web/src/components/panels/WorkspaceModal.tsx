"use client";

import React, { useState } from "react";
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
  Cloud,
  HardDrive,
} from "lucide-react";
import { DEFAULT_WORKSPACE_ID, WorkspaceRecord } from "@/lib/firestoreWorkspaces";

interface WorkspaceModalProps {
  workspaces: WorkspaceRecord[];
  currentWorkspaceId: string;
  firestoreSynced: boolean;
  onSelectWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (input: { name: string; description?: string; tags?: string[] }) => Promise<WorkspaceRecord>;
  onDeleteWorkspace: (workspaceId: string) => Promise<void>;
  onClose: () => void;
}

export function WorkspaceModal({
  workspaces,
  currentWorkspaceId,
  firestoreSynced,
  onSelectWorkspace,
  onCreateWorkspace,
  onDeleteWorkspace,
  onClose,
}: WorkspaceModalProps) {
  const [filterText, setFilterText] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTags, setNewTags] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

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
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Research Workspaces"
    >
      <div className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-5 border-b border-gray-200 bg-gray-50/70 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-gray-950 leading-tight">
                Research Workspaces
              </h3>
              <div className="flex items-center gap-1.5 text-[11px] text-gray-500 mt-0.5">
                {firestoreSynced ? (
                  <>
                    <Cloud className="w-3 h-3 text-teal-600 shrink-0" />
                    <span>Synced to Firestore</span>
                  </>
                ) : (
                  <>
                    <HardDrive className="w-3 h-3 text-gray-400 shrink-0" />
                    <span>Local session (sign in with Google/Email for Firestore sync)</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspaces dialog"
            className="p-1.5 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-black transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="px-5 py-3 border-b border-gray-100 bg-white flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 rounded-xl flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter workspaces..."
              className="w-full bg-transparent outline-none text-xs text-gray-900 placeholder:text-gray-400"
            />
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/projects"
              onClick={onClose}
              className="px-3 py-1.5 rounded-xl border border-gray-200 hover:border-black text-xs font-semibold text-gray-700 hover:text-black transition-colors"
            >
              Workspace Hub
            </Link>
            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="px-3.5 py-1.5 rounded-xl bg-black hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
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
              className="p-4 rounded-2xl bg-teal-50/50 border border-teal-200 flex flex-col gap-3"
            >
              <div className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                Create Separate Workspace
              </div>
              {errorMsg && (
                <div className="text-xs text-red-600 font-medium">{errorMsg}</div>
              )}
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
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
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white text-xs outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Scope, research questions, or collaborators..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white text-xs outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                  Tags (comma separated)
                </label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="NLP, PRISMA, DeBERTa"
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 bg-white text-xs outline-none focus:border-teal-600"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-3 py-1.5 rounded-xl text-xs font-semibold text-gray-600 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !newName.trim()}
                  className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold disabled:opacity-50 transition-colors"
                >
                  {isSubmitting ? "Creating..." : "Create & Open"}
                </button>
              </div>
            </form>
          )}

          {filtered.length === 0 ? (
            <div className="text-center py-8 text-xs text-gray-500">
              No workspaces match &ldquo;{filterText}&rdquo;.
            </div>
          ) : (
            filtered.map((ws) => {
              const isActive = ws.id === currentWorkspaceId;
              const isProtectedDefault = ws.id === DEFAULT_WORKSPACE_ID || ws.isDefault;
              return (
                <div
                  key={ws.id}
                  className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-3 ${
                    isActive
                      ? "bg-teal-50/40 border-teal-500 shadow-sm"
                      : "bg-white border-gray-200 hover:border-gray-300"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-gray-950 truncate">
                        {ws.title}
                      </span>
                      {isActive && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-600 text-white text-[10px] font-bold">
                          <Check className="w-2.5 h-2.5" /> Active
                        </span>
                      )}
                      {isProtectedDefault && (
                        <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-semibold">
                          Default
                        </span>
                      )}
                    </div>
                    {ws.description && (
                      <p className="text-xs text-gray-600 mt-1 line-clamp-2">
                        {ws.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {ws.tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[10px] font-medium"
                        >
                          {tag}
                        </span>
                      ))}
                      <span className="text-[11px] text-gray-400 font-medium ml-auto">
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
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-colors ${
                        isActive
                          ? "bg-teal-700 text-white hover:bg-teal-800"
                          : "bg-gray-900 text-white hover:bg-black"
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
                      className="p-2 rounded-xl border border-gray-200 hover:border-black text-emerald-700 hover:bg-emerald-50 transition-colors"
                      title="Open workspace in LaTeX Suite"
                      aria-label={`Open ${ws.title} in LaTeX Suite`}
                    >
                      <Code2 className="w-3.5 h-3.5" />
                    </Link>

                    {!isProtectedDefault && (
                      <button
                        type="button"
                        onClick={() => {
                          void onDeleteWorkspace(ws.id);
                        }}
                        className="p-2 rounded-xl border border-gray-200 text-gray-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors"
                        title="Delete workspace"
                        aria-label={`Delete ${ws.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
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

