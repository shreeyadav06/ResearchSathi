"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FolderPlus,
  BookOpen,
  Calendar,
  Trash2,
  Plus,
  X,
  ArrowRight,
  Sparkles,
  ExternalLink,
  Code2,
  GitFork,
  Search,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { getStoredUser, User } from "@/lib/auth";

export interface ProjectItem {
  id: string;
  title: string;
  description: string;
  tags: string[];
  paperCount: number;
  updatedAt: string;
}

const DEFAULT_PROJECTS: ProjectItem[] = [
  {
    id: "proj_dl_foundations",
    title: "Deep Learning Foundations & Transformers",
    description: "Multilingual scientific literature review and empirical evaluation of cross-lingual retrieval models.",
    tags: ["Deep Learning", "NLP", "Attention"],
    paperCount: 6,
    updatedAt: "Today at 2:30 PM",
  },
  {
    id: "proj_xlm_roberta",
    title: "XLM-RoBERTa Cross-Lingual Section Classification",
    description: "IMRaD scholarly classification benchmarks across Germanic, Romance, Indic, and CJK dialects.",
    tags: ["XLM-RoBERTa", "Evaluation", "Benchmarks"],
    paperCount: 12,
    updatedAt: "Yesterday at 6:15 PM",
  },
  {
    id: "proj_prisma_synthesis",
    title: "PRISMA Systematic Review on Medical Misinformation",
    description: "Evidence extraction and claim verification pipeline using dense-sparse score fusion.",
    tags: ["PRISMA", "Healthcare", "Fact-Checking"],
    paperCount: 8,
    updatedAt: "3 days ago",
  },
];

export default function ProjectsPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<ProjectItem[]>(DEFAULT_PROJECTS);
  const [searchQuery, setSearchQuery] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTags, setNewTags] = useState("");

  useEffect(() => {
    const u = getStoredUser();
    if (u) setUser(u);
    try {
      const stored = localStorage.getItem("rs_user_projects");
      if (stored) {
        setProjects(JSON.parse(stored));
      }
    } catch {}
  }, []);

  const saveProjects = (next: ProjectItem[]) => {
    setProjects(next);
    try {
      localStorage.setItem("rs_user_projects", JSON.stringify(next));
    } catch {}
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const tagsArray = newTags
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const newProj: ProjectItem = {
      id: `proj_${Date.now()}`,
      title: newTitle.trim(),
      description: newDesc.trim() || "Multilingual literature review and synthesis workspace.",
      tags: tagsArray.length > 0 ? tagsArray : ["Research", "NLP"],
      paperCount: 0,
      updatedAt: "Just now",
    };

    saveProjects([newProj, ...projects]);
    setNewTitle("");
    setNewDesc("");
    setNewTags("");
    setIsModalOpen(false);
  };

  const handleDeleteProject = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Are you sure you want to delete this research workspace?")) {
      saveProjects(projects.filter((p) => p.id !== id));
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
      <Navbar user={user} onLogout={() => router.push("/login")} />

      {/* 2. Main Content Body */}
      <div className="flex-1 overflow-y-auto p-6 md:p-10 max-w-6xl mx-auto w-full flex flex-col gap-8">
        {/* Header Strip */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-100 text-teal-800">
                Workspace Hub
              </span>
            </div>
            <h1 className="text-2xl font-extrabold text-gray-950 tracking-tight">
              Your Research Workspaces
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Manage multi-disciplinary projects, indexed corpora, and manuscript drafts.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/split-academic-workspace"
              className="px-3.5 py-2 rounded-xl border border-gray-300 hover:border-black bg-white text-gray-900 font-semibold text-xs shadow-sm flex items-center gap-2 transition-all"
            >
              <Code2 className="w-4 h-4 text-emerald-600" />
              <span>Overleaf LaTeX Editor</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-semibold text-xs shadow-sm flex items-center gap-2 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 bg-white border border-gray-300 rounded-xl px-3 py-2 w-full max-w-sm shadow-sm">
            <Search className="w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Filter workspaces by title or tags..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-transparent outline-none text-xs text-gray-900 w-full"
            />
          </div>

          <div className="text-xs text-gray-500 font-medium">
            Showing {filteredProjects.length} of {projects.length} workspaces
          </div>
        </div>

        {/* Workspaces Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProjects.map((proj) => (
            <div
              key={proj.id}
              onClick={() => router.push("/app")}
              className="bg-white border border-gray-200 hover:border-teal-500 hover:shadow-md rounded-2xl p-5 flex flex-col justify-between transition-all cursor-pointer group"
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
                    onClick={(e) => handleDeleteProject(proj.id, e)}
                    className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                    title="Delete workspace"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Card Title & Desc */}
                <h3 className="text-base font-bold text-gray-950 group-hover:text-teal-700 transition-colors leading-snug mb-2">
                  {proj.title}
                </h3>
                <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
                  {proj.description}
                </p>
              </div>

              {/* Card Footer: Papers & Date */}
              <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                <div className="flex items-center gap-1.5 font-medium text-gray-700">
                  <BookOpen className="w-3.5 h-3.5 text-teal-600" />
                  <span>{proj.paperCount} papers</span>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-gray-400">
                  <Calendar className="w-3 h-3" />
                  <span>{proj.updatedAt}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Create Project Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 text-gray-900 flex flex-col gap-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-gray-200 pb-3">
              <h3 className="font-bold text-base text-gray-950">Create Research Workspace</h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-black p-1 rounded hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProject} className="flex flex-col gap-3.5 text-xs">
              <div>
                <label className="font-semibold text-gray-700 block mb-1">Workspace Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Cross-Lingual Knowledge Transfer in NLP"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-300 focus:border-black outline-none"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">Description</label>
                <textarea
                  rows={3}
                  placeholder="Summarize research objectives, methodology, or questions..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-300 focus:border-black outline-none resize-none"
                />
              </div>

              <div>
                <label className="font-semibold text-gray-700 block mb-1">
                  Tags (comma separated)
                </label>
                <input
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
                  className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-semibold shadow-sm"
                >
                  Create Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

