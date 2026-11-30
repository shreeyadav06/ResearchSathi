"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Calendar,
  Trash2,
  Plus,
  X,
  Code2,
  Search,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { getStoredUser, getGuestUsageStatus, logoutUser, User } from "@/lib/auth";
import { getCurrentFirebaseUid, subscribeToFirebaseAuthState } from "@/lib/firebase";
import {
  WorkspaceRecord,
  createWorkspaceRecord,
  deleteWorkspaceRecord,
  sanitizeWorkspaceId,
  subscribeWorkspaces,
} from "@/lib/firestoreWorkspaces";

export default function ProjectsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [activeUid, setActiveUid] = useState<string | null>(null);
  const [projects, setProjects] = useState<WorkspaceRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTags, setNewTags] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const syncAuth = () => {
      const u = getStoredUser();
      if (!u) {
        const st = getGuestUsageStatus();
        router.push(!st.allowed ? "/signup?reason=guest_expired" : "/signup?redirect=/projects");
        return;
      }
      setUser(u);
      setActiveUid(getCurrentFirebaseUid() || u.id || null);
    };
    syncAuth();
    const unsub = subscribeToFirebaseAuthState((fbUser) => {
      const u = getStoredUser();
      if (fbUser || u) {
        setActiveUid(fbUser?.uid || u?.id || null);
      }
    });
    return () => unsub();
  }, [router]);

  useEffect(() => {
    const unsub = subscribeWorkspaces(activeUid, (list) => {
      setProjects(list);
    });
    return () => unsub();
  }, [activeUid]);

  const handleOpenWorkspace = (projId: string) => {
    const cleanId = sanitizeWorkspaceId(projId);
    try {
      sessionStorage.setItem("rs_active_project_id", cleanId);
    } catch {}
    router.push(`/app?workspace=${encodeURIComponent(cleanId)}`);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const tagsArray = newTags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    setIsSubmitting(true);
    try {
      const created = await createWorkspaceRecord(activeUid, {
        name: newTitle.trim(),
        description: newDesc.trim() || "Multilingual literature review and synthesis workspace.",
        tags: tagsArray.length > 0 ? tagsArray : ["Research", "NLP"],
      });
      setNewTitle("");
      setNewDesc("");
      setNewTags("");
      setIsModalOpen(false);
      handleOpenWorkspace(created.id);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteProject = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Are you sure you want to delete this research workspace?")) {
      await deleteWorkspaceRecord(activeUid, id);
    }
  };

  const filteredProjects = projects.filter(
    (p) =>
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="w-screen h-screen flex flex-col bg-[#f8fafc] text-gray-900 overflow-hidden font-sans">
      {/* 1. Global Navigation Bar */}
      <Navbar
        user={user}
        hideWorkspaceTools={true}
        onLogout={() => {
          logoutUser();
          router.push("/login");
        }}
      />

      {/* 2. Main Content Body */}
      <main className="flex-1 overflow-y-auto p-6 md:p-10 max-w-6xl mx-auto w-full flex flex-col gap-8">
        {/* Header Strip */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-100 text-teal-800">
                Workspace Hub
              </span>
            </div>
            <h1 className="text-2xl font-semibold text-gray-950 tracking-tight">
              Your Research Workspaces
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Create and switch separate workspaces with isolated collections, reading lists, and manuscripts.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/split-academic-workspace"
              className="px-3.5 py-2 rounded-xl border border-gray-300 hover:border-teal-700 bg-white text-gray-900 font-semibold text-xs shadow-sm flex items-center gap-2 transition-colors"
            >
              <Code2 className="w-4 h-4 text-teal-700" />
              <span>Overleaf LaTeX Editor</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shadow-sm flex items-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>New Workspace</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 bg-white border border-gray-300 rounded-xl px-3 py-2 w-full max-w-sm shadow-sm">
            <Search className="w-4 h-4 text-gray-400" aria-hidden="true" />
            <input
              type="text"
              aria-label="Filter workspaces"
              placeholder="Filter workspaces by title or tags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent outline-none text-xs text-gray-900 w-full"
            />
          </div>

          <div className="text-xs text-gray-500 font-medium tabular-nums">
            Showing {filteredProjects.length} of {projects.length} workspaces
          </div>
        </div>

        {/* Workspaces Grid */}
        {projects.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-300 rounded-2xl p-10 text-center flex flex-col items-center justify-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-teal-50 flex items-center justify-center text-teal-700">
              <Plus className="w-5 h-5" />
            </div>
            <h2 className="text-base font-semibold text-gray-950">
              Create your first research workspace
            </h2>
            <p className="text-xs text-gray-600 max-w-md leading-relaxed">
              No workspaces exist yet for this account. Create one to organize discovery searches, saved collections, reading lists, and LaTeX manuscripts.
            </p>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="mt-1 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shadow-sm flex items-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Workspace</span>
            </button>
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProjects.map((proj) => {
            const formattedDate = proj.updatedAt
              ? new Date(proj.updatedAt).toLocaleDateString()
              : "Recent";
            return (
              <div
                key={proj.id}
                onClick={() => handleOpenWorkspace(proj.id)}
                className="motion-card bg-white border border-gray-200 hover:border-teal-500 rounded-2xl p-5 flex flex-col justify-between cursor-pointer group"
              >
                <div>
                  {/* Card Top: Tags & Delete */}
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex flex-wrap gap-1.5">
                      {proj.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 font-medium text-[10.5px]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        void handleDeleteProject(proj.id, e);
                      }}
                      className="p-1 rounded text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                      title="Delete workspace"
                      aria-label={`Delete ${proj.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Card Title & Desc */}
                  <h2 className="text-base font-bold text-gray-950 group-hover:text-teal-700 transition-colors leading-snug mb-2">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenWorkspace(proj.id);
                      }}
                      className="text-left focus-visible:outline-none focus-visible:underline"
                    >
                      {proj.title}
                    </button>
                  </h2>
                  <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
                    {proj.description}
                  </p>
                </div>

                {/* Card Footer: Papers & Date */}
                <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
                  <div className="flex items-center gap-1.5 font-medium text-gray-700 tabular-nums">
                    <BookOpen className="w-3.5 h-3.5 text-teal-600" aria-hidden="true" />
                    <span>{proj.paperCount} saved items</span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-gray-600 tabular-nums">
                    <Calendar className="w-3 h-3" aria-hidden="true" />
                    <span>{formattedDate}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        )}
      </main>

      {/* Create Workspace Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 text-gray-900 flex flex-col gap-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h2 className="font-bold text-base text-gray-950">Create Research Workspace</h2>
              <button
                type="button"
                aria-label="Close create workspace modal"
                onClick={() => setIsModalOpen(false)}
                className="text-gray-500 hover:text-black p-1 rounded hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="flex flex-col gap-3.5 text-xs">
              <div>
                <label htmlFor="ws-title-input" className="font-semibold text-gray-700 block mb-1">Workspace Title *</label>
                <input
                  id="ws-title-input"
                  type="text"
                  required
                  placeholder="e.g. Cross-Lingual Knowledge Transfer in NLP"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-300 focus:border-black outline-none"
                />
              </div>

              <div>
                <label htmlFor="ws-desc-input" className="font-semibold text-gray-700 block mb-1">Description</label>
                <textarea
                  id="ws-desc-input"
                  rows={3}
                  placeholder="Summarize research objectives, methodology, or questions..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-300 focus:border-black outline-none resize-none"
                />
              </div>

              <div>
                <label htmlFor="ws-tags-input" className="font-semibold text-gray-700 block mb-1">
                  Tags (comma separated)
                </label>
                <input
                  id="ws-tags-input"
                  type="text"
                  placeholder="NLP, Transformers, PRISMA"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-300 focus:border-black outline-none"
                />
              </div>

              <div className="border-t border-gray-200 pt-3 flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-gray-600 hover:bg-gray-100 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-semibold shadow-sm disabled:opacity-50"
                >
                  {isSubmitting ? "Creating..." : "Create & Open"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
