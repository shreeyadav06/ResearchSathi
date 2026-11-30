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
import { Mascot } from "@/components/mascot/Mascot";
import { dispatchMascotState } from "@/components/mascot/mascotEvents";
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
      dispatchMascotState("celebrating", "Workspace created! Opening your discovery desk.", 3500);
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
    <div className="w-screen h-screen flex flex-col bg-[#D9C9A5] text-[#141413] overflow-hidden font-sans">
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
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-[3px] border-[#141413] pb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="px-2.5 py-0.5 border-2 border-[#141413] bg-[#EEE4D1] text-[11px] font-extrabold uppercase tracking-wider text-[#141413] shadow-[2px_2px_0_#141413]">
                Workspace Hub
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[#141413] tracking-tight">
              Your Research Workspaces
            </h1>
            <p className="text-sm text-[#47453F] font-medium mt-1">
              Create and switch separate workspaces with isolated collections, reading lists, and manuscripts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/split-academic-workspace"
              className="nb-btn px-3.5 py-2 text-xs"
            >
              <Code2 className="w-4 h-4 text-[#C4452D]" />
              <span>Overleaf LaTeX Editor</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="nb-btn nb-btn-primary px-4 py-2 text-xs"
            >
              <Plus className="w-4 h-4" />
              <span>New Workspace</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="nb-input flex items-center gap-2 px-3 py-2 w-full max-w-sm">
            <Search className="w-4 h-4 text-[#47453F]" aria-hidden="true" />
            <input
              type="text"
              aria-label="Filter workspaces"
              placeholder="Filter workspaces by title or tags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent outline-none text-xs font-medium text-[#141413] placeholder:text-[#6E6A60] w-full"
            />
          </div>

          <div className="text-xs text-[#141413] font-bold tabular-nums bg-[#EEE4D1] border-2 border-[#141413] px-3 py-1.5 shadow-[2px_2px_0_#141413]">
            Showing {filteredProjects.length} of {projects.length} workspaces
          </div>
        </div>

        {/* Workspaces Grid */}
        {projects.length === 0 ? (
          <div className="nb-card bg-[#EEE4D1] p-10 text-center flex flex-col items-center justify-center gap-3">
            <Mascot state="error" size={96} alt="No workspaces yet" />
            <h2 className="text-lg font-extrabold text-[#141413]">
              Create your first research workspace
            </h2>
            <p className="text-xs text-[#47453F] font-medium max-w-md leading-relaxed">
              No workspaces exist yet for this account. Create one to organize discovery searches, saved collections, reading lists, and LaTeX manuscripts.
            </p>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="nb-btn nb-btn-primary mt-1 px-4 py-2 text-xs"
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
                className="nb-card bg-[#EEE4D1] p-5 flex flex-col justify-between cursor-pointer group hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#141413] transition-all"
              >
                <div>
                  {/* Card Top: Tags & Delete */}
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex flex-wrap gap-1.5">
                      {proj.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 border border-[#141413] bg-[#FFFFFF] text-[#141413] font-bold text-[10.5px]"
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
                      className="p-1.5 border border-[#141413] bg-[#FFFFFF] text-[#141413] hover:bg-[#C4452D] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                      title="Delete workspace"
                      aria-label={`Delete ${proj.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Card Title & Desc */}
                  <h2 className="text-base font-extrabold text-[#141413] group-hover:text-[#C4452D] transition-colors leading-snug mb-2">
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
                  <p className="text-xs text-[#47453F] font-medium line-clamp-2 leading-relaxed">
                    {proj.description}
                  </p>
                </div>

                {/* Card Footer: Papers & Date */}
                <div className="mt-5 pt-3 border-t-2 border-[#141413]/20 flex items-center justify-between text-xs text-[#141413]">
                  <div className="flex items-center gap-1.5 font-bold tabular-nums">
                    <BookOpen className="w-3.5 h-3.5 text-[#C4452D]" aria-hidden="true" />
                    <span>{proj.paperCount} saved items</span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-[#47453F] font-semibold tabular-nums">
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
          <div className="nb-card bg-[#EEE4D1] max-w-md w-full p-6 text-[#141413] flex flex-col gap-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b-2 border-[#141413] pb-3">
              <h2 className="font-extrabold text-base text-[#141413] uppercase tracking-wide">Create Research Workspace</h2>
              <button
                type="button"
                aria-label="Close create workspace modal"
                onClick={() => setIsModalOpen(false)}
                className="nb-icon-btn w-7 h-7"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="flex flex-col gap-3.5 text-xs">
              <div>
                <label htmlFor="ws-title-input" className="font-bold text-[#141413] block mb-1">Workspace Title *</label>
                <input
                  id="ws-title-input"
                  type="text"
                  required
                  placeholder="e.g. Cross-Lingual Knowledge Transfer in NLP"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="nb-input w-full p-2.5 text-xs"
                />
              </div>

              <div>
                <label htmlFor="ws-desc-input" className="font-bold text-[#141413] block mb-1">Description</label>
                <textarea
                  id="ws-desc-input"
                  rows={3}
                  placeholder="Summarize research objectives, methodology, or questions..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="nb-input w-full p-2.5 text-xs resize-none"
                />
              </div>

              <div>
                <label htmlFor="ws-tags-input" className="font-bold text-[#141413] block mb-1">
                  Tags (comma separated)
                </label>
                <input
                  id="ws-tags-input"
                  type="text"
                  placeholder="NLP, Transformers, PRISMA"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  className="nb-input w-full p-2.5 text-xs"
                />
              </div>

              <div className="border-t-2 border-[#141413]/20 pt-3 flex justify-end gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="nb-btn px-3.5 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="nb-btn nb-btn-primary px-4 py-2 text-xs disabled:opacity-50"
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
