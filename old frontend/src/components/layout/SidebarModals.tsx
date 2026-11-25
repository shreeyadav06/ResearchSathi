import React, { useState } from "react";
import { 
  X, 
  CheckSquare, 
  Square, 
  Plus,
  Sun,
  Moon
} from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

export type SidebarModalType = "tasks" | "history" | "profile" | "settings" | null;

interface SidebarModalsProps {
  activeModal: SidebarModalType;
  onClose: () => void;
}

export const SidebarModals: React.FC<SidebarModalsProps> = ({ activeModal, onClose }) => {
  if (!activeModal) return null;

  return (
    <div 
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        backdropFilter: 'blur(4px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
      onClick={onClose}
    >
      <div 
        className="sidebar-modal-card"
        style={{
          background: 'var(--bg-surface)',
          borderRadius: 16,
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.4)',
          border: '1px solid var(--border-light)',
          color: 'var(--text-primary)',
          width: '100%',
          maxWidth: 580,
          maxHeight: '85vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'modalSlideUp 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {activeModal === "tasks" && <PrismaTasksContent onClose={onClose} />}
        {activeModal === "history" && <SessionHistoryContent onClose={onClose} />}
        {activeModal === "profile" && <UserProfileContent onClose={onClose} />}
        {activeModal === "settings" && <SettingsContent onClose={onClose} />}
      </div>
    </div>
  );
};

// ==========================================
// 1. PRISMA Tasks & Review Checklist Content
// ==========================================
const PrismaTasksContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [tasks, setTasks] = useState([
    { id: 1, text: "Formulate InfoNCE cross-lingual contrastive loss objective", completed: true, category: "Methodology" },
    { id: 2, text: "Benchmark 8-bit dynamic quantization against FP32 baseline", completed: true, category: "Evaluation" },
    { id: 3, text: "Extract and verify ACL Anthology citations for Section 2", completed: true, category: "Evidence" },
    { id: 4, text: "Verify claim entailing cross-lingual transfer degradation on German subset", completed: false, category: "SciFact" },
    { id: 5, text: "Synthesize comparative analysis against SPECTER citation loss", completed: false, category: "Literature" },
    { id: 6, text: "Finalize PRISMA 2020 manuscript inclusion flow diagram", completed: false, category: "PRISMA" },
  ]);

  const [newTaskText, setNewTaskText] = useState("");

  const toggleTask = (id: number) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: !t.completed } : t));
  };

  const addTask = () => {
    if (!newTaskText.trim()) return;
    setTasks(prev => [
      ...prev,
      { id: Date.now(), text: newTaskText.trim(), completed: false, category: "Custom" }
    ]);
    setNewTaskText("");
  };

  const completedCount = tasks.filter(t => t.completed).length;
  const progressPercent = Math.round((completedCount / tasks.length) * 100);

  return (
    <>
      <div style={{ padding: '18px 24px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>
            PRISMA Scientific Tasks & Review Checklist
          </h3>
          <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#64748B' }}>
            Systematic Literature Extraction & Paper Authoring Milestones
          </p>
        </div>
        <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94A3B8' }}>
          <X size={18} />
        </button>
      </div>

      <div style={{ padding: '16px 24px', borderBottom: '1px solid #F1F5F9', background: '#FAFAFA' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 6 }}>
          <span>Checklist Progress</span>
          <span>{completedCount} of {tasks.length} Completed ({progressPercent}%)</span>
        </div>
        <div style={{ width: '100%', height: 6, background: '#E2E8F0', borderRadius: 3, overflow: 'hidden' }}>
          <div style={{ width: `${progressPercent}%`, height: '100%', background: '#E8432A', transition: 'width 0.3s ease' }} />
        </div>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <input
            type="text"
            placeholder="Add new research task..."
            value={newTaskText}
            onChange={(e) => setNewTaskText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addTask()}
            style={{
              flex: 1,
              padding: '8px 12px',
              borderRadius: 6,
              border: '1px solid #CBD5E1',
              fontSize: 13,
              outline: 'none'
            }}
          />
          <button
            onClick={addTask}
            style={{
              background: '#E8432A',
              color: '#FFFFFF',
              border: 'none',
              padding: '8px 14px',
              borderRadius: 6,
              fontSize: 12.5,
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4
            }}
          >
            <Plus size={14} />
            <span>Add</span>
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {tasks.map(task => (
            <div
              key={task.id}
              onClick={() => toggleTask(task.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '10px 14px',
                borderRadius: 8,
                background: task.completed ? '#F8FAFC' : '#FFFFFF',
                border: '1px solid #E2E8F0',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {task.completed ? (
                <CheckSquare size={18} color="#E8432A" />
              ) : (
                <Square size={18} color="#94A3B8" />
              )}
              <div style={{ flex: 1 }}>
                <span style={{
                  fontSize: 13,
                  color: task.completed ? '#94A3B8' : '#1E293B',
                  textDecoration: task.completed ? 'line-through' : 'none'
                }}>
                  {task.text}
                </span>
              </div>
              <span style={{
                fontSize: 10.5,
                fontWeight: 600,
                color: '#64748B',
                background: '#F1F5F9',
                padding: '2px 6px',
                borderRadius: 4
              }}>
                {task.category}
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};

// ==========================================
// 2. Session History & Activity Timeline
// ==========================================
const SessionHistoryContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { sessions, activeSession, switchSession } = useResearch();

  return (
    <>
      <div style={{ padding: '18px 24px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>
            Research Sessions & History
          </h3>
          <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#64748B' }}>
            Past Academic Workspaces, Queries & Literature Indexes
          </p>
        </div>
        <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94A3B8' }}>
          <X size={18} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {sessions.map(s => {
          const isActive = s.id === activeSession.id;
          return (
            <div
              key={s.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 16px',
                borderRadius: 8,
                background: isActive ? '#FFF5F3' : '#FFFFFF',
                border: '1px solid',
                borderColor: isActive ? '#FCD9D4' : '#E2E8F0',
                transition: 'all 0.15s ease'
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: isActive ? '#E8432A' : '#94A3B8'
                  }} />
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: '#0F172A' }}>
                    {s.title}
                  </span>
                  {isActive && (
                    <span style={{ fontSize: 10.5, fontWeight: 700, color: '#E8432A', background: '#FEE2E2', padding: '2px 6px', borderRadius: 4 }}>
                      ACTIVE
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 4 }}>
                  {s.fullTitle}
                </div>
              </div>

              {!isActive && (
                <button
                  onClick={() => {
                    switchSession(s.id);
                    onClose();
                  }}
                  style={{
                    padding: '5px 12px',
                    borderRadius: 6,
                    border: '1px solid #CBD5E1',
                    background: '#FFFFFF',
                    fontSize: 12,
                    fontWeight: 600,
                    color: '#334155',
                    cursor: 'pointer'
                  }}
                >
                  Resume
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
};

// ==========================================
// 3. Researcher Profile Content (Elena R.)
// ==========================================
const UserProfileContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <>
      <div style={{ padding: '18px 24px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0F172A' }}>
            Researcher Profile
          </h3>
          <p style={{ margin: '2px 0 0 0', fontSize: 12, color: '#64748B' }}>
            Active Scholar Credentials & Institutional Affiliation
          </p>
        </div>
        <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94A3B8' }}>
          <X size={18} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
          <div style={{
            width: 60,
            height: 60,
            borderRadius: '50%',
            background: '#0F172A',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 20,
            fontWeight: 700
          }}>
            ER
          </div>
          <div>
            <h4 style={{ margin: '0 0 4px 0', fontSize: 17, fontWeight: 700, color: '#0F172A' }}>
              Dr. Elena Rostova
            </h4>
            <div style={{ fontSize: 12.5, color: '#475569' }}>
              Lead Computational Linguist & NLP Fellow
            </div>
            <div style={{ fontSize: 11.5, color: '#94A3B8', marginTop: 2 }}>
              Dept. of Computational Linguistics — Zurich & Stockholm Labs
            </div>
          </div>
        </div>

        {/* Scholarly Stats Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 20 }}>
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', padding: '12px', borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#E8432A' }}>142</div>
            <div style={{ fontSize: 11, color: '#64748B' }}>Citations Indexed</div>
          </div>
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', padding: '12px', borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#10B981' }}>98.4%</div>
            <div style={{ fontSize: 11, color: '#64748B' }}>Claims Verified</div>
          </div>
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', padding: '12px', borderRadius: 8, textAlign: 'center' }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: '#2563EB' }}>5</div>
            <div style={{ fontSize: 11, color: '#64748B' }}>Languages Active</div>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13, color: '#334155' }}>
          <div>
            <strong>ORCID ID:</strong> <span style={{ fontFamily: 'monospace', color: '#64748B' }}>0000-0002-1825-0097</span>
          </div>
          <div>
            <strong>Primary Focus:</strong> Cross-lingual representation transfer, Dynamic quantization, Contrastive dual-encoders.
          </div>
          <div>
            <strong>Active Project:</strong> Parameter-Efficient Multilingual Scholarly Synthesis
          </div>
        </div>
      </div>
    </>
  );
};

// ==========================================
// 4. System Settings Content
// ==========================================
const SettingsContent: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { theme, toggleTheme } = useResearch();
  const [model, setModel] = useState("arc-1a");
  const [font, setFont] = useState("Newsreader");
  const [gpuEnabled, setGpuEnabled] = useState(true);
  const [autoVerify, setAutoVerify] = useState(true);

  return (
    <>
      <div style={{ padding: '18px 24px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>
            System Settings & Preferences
          </h3>
          <p style={{ margin: '2px 0 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>
            Theme Appearance, NLP Models & Editor Formatting
          </p>
        </div>
        <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94A3B8' }}>
          <X size={18} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Appearance Theme Switcher */}
        <div>
          <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: 6 }}>
            Interface Theme & Appearance
          </label>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              onClick={() => theme !== 'light' && toggleTheme()}
              style={{
                flex: 1,
                padding: '9px 14px',
                borderRadius: 8,
                border: '1px solid',
                borderColor: theme === 'light' ? '#E8432A' : '#CBD5E1',
                background: theme === 'light' ? '#FFF5F3' : 'transparent',
                color: theme === 'light' ? '#E8432A' : 'var(--text-secondary)',
                fontWeight: 600,
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                cursor: 'pointer'
              }}
            >
              <Sun size={14} /> Light Mode
            </button>
            <button
              onClick={() => theme !== 'dark' && toggleTheme()}
              style={{
                flex: 1,
                padding: '9px 14px',
                borderRadius: 8,
                border: '1px solid',
                borderColor: theme === 'dark' ? '#FF5A42' : '#CBD5E1',
                background: theme === 'dark' ? 'rgba(232, 67, 42, 0.15)' : 'transparent',
                color: theme === 'dark' ? '#FF5A42' : 'var(--text-secondary)',
                fontWeight: 600,
                fontSize: 12.5,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                cursor: 'pointer'
              }}
            >
              <Moon size={14} /> Dark Mode
            </button>
          </div>
        </div>
        {/* Model Selection */}
        <div>
          <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: 6 }}>
            Default Generative Literature Engine
          </label>
          <select
            value={model}
            onChange={(e) => setModel(e.target.value)}
            style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid var(--border-light)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 13 }}
          >
            <option value="arc-1a">arc-1a (Qwen2.5-1.5B Scholarly Fine-Tuned)</option>
            <option value="xlm-roberta">XLM-RoBERTa (Cross-Lingual Section Classifier)</option>
            <option value="scifact-deberta">DeBERTa-v3 (SciFact NLI Verifier)</option>
          </select>
        </div>

        {/* Editor Font */}
        <div>
          <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: 6 }}>
            Academic Manuscript Font
          </label>
          <select
            value={font}
            onChange={(e) => setFont(e.target.value)}
            style={{ width: '100%', padding: '8px 12px', borderRadius: 6, border: '1px solid var(--border-light)', background: 'var(--bg-surface)', color: 'var(--text-primary)', fontSize: 13 }}
          >
            <option value="Newsreader">Newsreader (Traditional Academic Serif)</option>
            <option value="Inter">Inter (Clean Modern Sans)</option>
            <option value="Merriweather">Merriweather (High-contrast Serif)</option>
          </select>
        </div>

        {/* Toggles */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 10, borderTop: '1px solid var(--border-light)' }}>
          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>NVIDIA GPU Acceleration</span>
            <input
              type="checkbox"
              checked={gpuEnabled}
              onChange={(e) => setGpuEnabled(e.target.checked)}
            />
          </label>

          <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Auto-Verify Citations on Paste</span>
            <input
              type="checkbox"
              checked={autoVerify}
              onChange={(e) => setAutoVerify(e.target.checked)}
            />
          </label>
        </div>

        <div style={{ marginTop: 10, padding: '12px 16px', background: 'var(--bg-card-subtle)', borderRadius: 8, fontSize: 12, color: 'var(--text-muted)' }}>
          Backend API connected at: <code style={{ color: 'var(--brand-primary)' }}>http://localhost:8000</code>
        </div>
      </div>
    </>
  );
};
