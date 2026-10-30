import React, { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import {
  FolderPlus,
  BookOpen,
  Calendar,
  LogOut,
  Trash2,
  Plus,
  X,
  ArrowLeft,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  ResearchProject,
  subscribeProjects,
  createProject,
  deleteProject,
} from "../services/firestore";
import "./Projects.css";

export const ProjectSelector: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ResearchProject[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newTags, setNewTags] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (user?.uid) {
      const unsub = subscribeProjects(user.uid, (list) => {
        setProjects(list);
      });
      return () => unsub();
    }
  }, [user]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !user?.uid) return;
    setCreating(true);

    try {
      const tagsArray = newTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

      const projectId = await createProject(user.uid, {
        title: newTitle.trim(),
        description: newDesc.trim() || "Multilingual literature review and synthesis.",
        tags: tagsArray.length > 0 ? tagsArray : ["Research", "NLP"],
      });

      setModalOpen(false);
      setNewTitle("");
      setNewDesc("");
      setNewTags("");
      navigate(`/workspace/${projectId}`);
    } catch (err) {
      console.error("Create project failed:", err);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, pid: string) => {
    e.stopPropagation();
    if (!user?.uid) return;
    if (window.confirm("Are you sure you want to delete this research project?")) {
      await deleteProject(user.uid, pid);
    }
  };

  return (
    <div className="rs-projects-page">
      {/* Top Header */}
      <header className="rs-projects-header">
        <div className="rs-projects-header-inner">
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <button
              onClick={() => navigate("/")}
              className="rs-back-btn"
              title="Back to Landing Page"
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>

            <Link to="/" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", color: "inherit" }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: "linear-gradient(135deg, var(--brand-primary) 0%, #FF7560 100%)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                  fontWeight: 700,
                  fontSize: 16,
                }}
              >
                RS
              </div>
              <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.01em" }}>
                ResearchSathi
              </span>
            </Link>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div className="rs-user-badge">
              {user?.photoURL ? (
                <img src={user.photoURL} alt="Avatar" className="rs-user-avatar" />
              ) : (
                <div className="rs-user-avatar-placeholder">
                  {user?.displayName ? user.displayName.charAt(0).toUpperCase() : "S"}
                </div>
              )}
              <span style={{ fontSize: 13, fontWeight: 600 }}>{user?.displayName || "Scholar"}</span>
            </div>

            <button
              onClick={() => logout()}
              className="rs-btn rs-btn-ghost"
              style={{ padding: "8px 12px", minHeight: 38, color: "#EF4444" }}
              title="Sign Out"
            >
              <LogOut size={15} style={{ marginRight: 4 }} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Grid */}
      <main className="rs-projects-content">
        <div className="rs-projects-title-bar">
          <div>
            <h1 className="rs-projects-heading">Your Research Workspaces</h1>
            <p className="rs-projects-subheading">
              Select an existing literature synthesis workspace or launch a new investigation.
            </p>
          </div>

          <button
            onClick={() => setModalOpen(true)}
            className="rs-btn rs-btn-primary"
            style={{ width: "fit-content" }}
          >
            <Plus size={18} /> New Research Project
          </button>
        </div>

        <div className="rs-projects-grid">
          {/* Card: New Project Trigger */}
          <div
            className="rs-project-card rs-project-card-new"
            onClick={() => setModalOpen(true)}
            role="button"
            tabIndex={0}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: "50%",
                background: "var(--brand-primary-subtle)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <FolderPlus size={24} />
            </div>
            <span style={{ fontWeight: 600, fontSize: 15 }}>Create New Project</span>
            <span style={{ fontSize: 12, opacity: 0.8 }}>Set up arXiv queries, matrix tables & drafts</span>
          </div>

          {/* Existing Project Cards */}
          {projects.map((proj) => (
            <div
              key={proj.id}
              className="rs-project-card"
              onClick={() => navigate(`/workspace/${proj.id}`)}
              role="button"
              tabIndex={0}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <h3 style={{ fontSize: 17, fontWeight: 600, margin: 0, lineHeight: 1.3 }}>
                    {proj.title}
                  </h3>
                  <button
                    onClick={(e) => handleDelete(e, proj.id)}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "var(--text-muted)",
                      cursor: "pointer",
                      padding: 4,
                    }}
                    title="Delete Project"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <p
                  style={{
                    fontSize: 13,
                    lineHeight: 1.5,
                    color: "var(--text-secondary)",
                    margin: "10px 0 0",
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {proj.description}
                </p>

                {proj.tags && proj.tags.length > 0 && (
                  <div className="rs-project-tags">
                    {proj.tags.map((tag, idx) => (
                      <span key={idx} className="rs-project-tag">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="rs-project-meta">
                <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <BookOpen size={14} />
                  {proj.paperCount || 0} papers
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  <Calendar size={14} />
                  {new Date(proj.updatedAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* New Project Creation Modal */}
      {modalOpen && (
        <div className="rs-modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="rs-modal-content" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <h2 style={{ fontSize: 20, fontWeight: 700, margin: 0, fontFamily: "var(--font-serif)" }}>
                Start New Research Project
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text-muted)" }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div className="rs-auth-field">
                <label>Project Title *</label>
                <input
                  type="text"
                  placeholder="e.g. Multilingual Transformers in Biomedical NLP"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="rs-auth-field">
                <label>Research Abstract / Scope</label>
                <input
                  type="text"
                  placeholder="e.g. Evaluating zero-shot cross-lingual transfer on low-resource corpora"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                />
              </div>

              <div className="rs-auth-field">
                <label>Discipline Tags (comma separated)</label>
                <input
                  type="text"
                  placeholder="NLP, Cross-Lingual, DeBERTa, Transformers"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 12 }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rs-btn rs-btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rs-btn rs-btn-primary"
                >
                  {creating ? "Creating..." : "Initialize Workspace"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
