import React, { useState, useEffect } from "react";
import { 
  ClipboardCheck, 
  CheckSquare, 
  Square, 
  Plus, 
  Trash2, 
  FileText, 
  CheckCircle2, 
  ListFilter 
} from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

interface PrismaTask {
  id: string;
  text: string;
  completed: boolean;
  category: "Methodology" | "Evaluation" | "Evidence" | "SciFact" | "Literature" | "PRISMA" | "Custom";
  sectionRef?: string;
  createdAt: string;
}

const initialPrismaTasks: PrismaTask[] = [
  { 
    id: "task-1", 
    text: "Formulate InfoNCE cross-lingual contrastive loss objective with temperature scaling", 
    completed: true, 
    category: "Methodology", 
    sectionRef: "sec-alignment",
    createdAt: "2026-10-18" 
  },
  { 
    id: "task-2", 
    text: "Benchmark 8-bit dynamic quantization against FP32 baseline on Germanic and Romance subsets", 
    completed: true, 
    category: "Evaluation", 
    sectionRef: "sec-ablation",
    createdAt: "2026-10-19" 
  },
  { 
    id: "task-3", 
    text: "Extract and verify ACL Anthology citations for Section 2 knowledge alignment", 
    completed: true, 
    category: "Evidence", 
    sectionRef: "sec-intro",
    createdAt: "2026-10-19" 
  },
  { 
    id: "task-4", 
    text: "Verify claim entailing cross-lingual transfer degradation on German subset via SciFact NLI", 
    completed: false, 
    category: "SciFact", 
    sectionRef: "sec-results",
    createdAt: "2026-10-20" 
  },
  { 
    id: "task-5", 
    text: "Synthesize comparative analysis against SPECTER citation triplet loss and SciBERT", 
    completed: false, 
    category: "Literature", 
    sectionRef: "sec-results",
    createdAt: "2026-10-20" 
  },
  { 
    id: "task-6", 
    text: "Finalize PRISMA 2020 systematic review flow diagram & literature inclusion metrics", 
    completed: false, 
    category: "PRISMA", 
    createdAt: "2026-10-21" 
  },
];

export const PrismaTasksView: React.FC = () => {
  const { activeDocument, setActivePage } = useResearch();

  const [tasks, setTasks] = useState<PrismaTask[]>(() => {
    try {
      const saved = localStorage.getItem("researchsathi_prisma_tasks");
      return saved ? JSON.parse(saved) : initialPrismaTasks;
    } catch {
      return initialPrismaTasks;
    }
  });

  const [newTaskText, setNewTaskText] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<PrismaTask["category"]>("Methodology");
  const [filterMode, setFilterMode] = useState<"all" | "pending" | "completed">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  useEffect(() => {
    try {
      localStorage.setItem("researchsathi_prisma_tasks", JSON.stringify(tasks));
    } catch (e) {
      console.warn("Could not save PRISMA tasks to localStorage:", e);
    }
  }, [tasks]);

  const toggleTask = (id: string) => {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, completed: !t.completed } : t));
  };

  const addTask = () => {
    if (!newTaskText.trim()) return;
    const newTask: PrismaTask = {
      id: `task-${Date.now()}`,
      text: newTaskText.trim(),
      completed: false,
      category: selectedCategory,
      createdAt: new Date().toISOString().split("T")[0]
    };
    setTasks(prev => [newTask, ...prev]);
    setNewTaskText("");
  };

  const deleteTask = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setTasks(prev => prev.filter(t => t.id !== id));
  };

  const completedCount = tasks.filter(t => t.completed).length;
  const totalCount = tasks.length;
  const progressPercent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const filteredTasks = tasks.filter(t => {
    if (filterMode === "pending" && t.completed) return false;
    if (filterMode === "completed" && !t.completed) return false;
    if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
    return true;
  });

  return (
    <div 
      className="prisma-tasks-page"
      style={{
        padding: "32px 40px",
        maxWidth: 1040,
        margin: "0 auto",
        width: "100%",
        height: "100%",
        overflowY: "auto",
        background: "#FFFFFF"
      }}
    >
      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24, borderBottom: "1px solid #E2E8F0", paddingBottom: 20 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
            <div style={{ width: 34, height: 34, borderRadius: 8, background: "#FFF1EE", display: "flex", alignItems: "center", justifyContent: "center", color: "#E8432A" }}>
              <ClipboardCheck size={20} strokeWidth={2} />
            </div>
            <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0, color: "#0F172A", letterSpacing: "-0.4px" }}>
              Extracted PRISMA Tasks & Review Checklist
            </h1>
          </div>
          <p style={{ margin: 0, fontSize: 13.5, color: "#64748B" }}>
            Systematic Literature Extraction, Hypothesis Verification & Academic Authoring Milestones
          </p>
        </div>

        {/* Active Paper Context Tag */}
        <div 
          onClick={() => setActivePage("assistant")}
          style={{ 
            display: "flex", 
            alignItems: "center", 
            gap: 8, 
            padding: "8px 14px", 
            borderRadius: 8, 
            background: "#F8FAFC", 
            border: "1px solid #E2E8F0",
            cursor: "pointer",
            transition: "all 0.15s ease"
          }}
          title="Return to Active Document Assistant"
        >
          <FileText size={15} color="#E8432A" />
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 10.5, textTransform: "uppercase", fontWeight: 700, color: "#94A3B8" }}>
              Linked Manuscript
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#0F172A", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {activeDocument.title}
            </div>
          </div>
        </div>
      </div>

      {/* Progress Metric Card */}
      <div 
        style={{ 
          background: "#F8FAFC", 
          border: "1px solid #E2E8F0", 
          borderRadius: 12, 
          padding: "20px 24px", 
          marginBottom: 28,
          boxShadow: "0 2px 8px rgba(0,0,0,0.02)"
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <CheckCircle2 size={18} color="#E8432A" />
            <span style={{ fontSize: 14, fontWeight: 700, color: "#0F172A" }}>
              Systematic Review Milestone Completion
            </span>
          </div>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#E8432A" }}>
            {completedCount} of {totalCount} Tasks ({progressPercent}%)
          </span>
        </div>

        {/* Progress Bar */}
        <div style={{ width: "100%", height: 8, background: "#E2E8F0", borderRadius: 4, overflow: "hidden", marginBottom: 16 }}>
          <div 
            style={{ 
              width: `${progressPercent}%`, 
              height: "100%", 
              background: "linear-gradient(90deg, #E8432A 0%, #F97316 100%)", 
              transition: "width 0.4s ease" 
            }} 
          />
        </div>

        {/* Category Breakdown Chips */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {["Methodology", "Evaluation", "Evidence", "SciFact", "Literature", "PRISMA"].map(cat => {
            const catTasks = tasks.filter(t => t.category === cat);
            const catDone = catTasks.filter(t => t.completed).length;
            if (catTasks.length === 0) return null;
            return (
              <span 
                key={cat} 
                style={{ 
                  fontSize: 11.5, 
                  padding: "4px 10px", 
                  borderRadius: 6, 
                  background: catDone === catTasks.length ? "#ECFDF5" : "#FFFFFF", 
                  color: catDone === catTasks.length ? "#059669" : "#475569", 
                  border: "1px solid",
                  borderColor: catDone === catTasks.length ? "#A7F3D0" : "#E2E8F0",
                  fontWeight: 600
                }}
              >
                {cat}: {catDone}/{catTasks.length}
              </span>
            );
          })}
        </div>
      </div>

      {/* Task Input Strip */}
      <div 
        style={{ 
          display: "flex", 
          gap: 10, 
          marginBottom: 24, 
          background: "#FFFFFF", 
          padding: 12, 
          borderRadius: 10, 
          border: "1px solid #CBD5E1",
          boxShadow: "0 2px 8px rgba(0,0,0,0.03)"
        }}
      >
        <input
          type="text"
          placeholder="Add an empirical milestone or verification task..."
          value={newTaskText}
          onChange={(e) => setNewTaskText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addTask()}
          style={{
            flex: 1,
            padding: "8px 12px",
            border: "none",
            outline: "none",
            fontSize: 13.5,
            color: "#0F172A"
          }}
        />

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value as any)}
          style={{
            padding: "8px 12px",
            borderRadius: 6,
            border: "1px solid #E2E8F0",
            background: "#F8FAFC",
            fontSize: 12.5,
            fontWeight: 600,
            color: "#334155",
            outline: "none",
            cursor: "pointer"
          }}
        >
          <option value="Methodology">Methodology</option>
          <option value="Evaluation">Evaluation</option>
          <option value="Evidence">Evidence</option>
          <option value="SciFact">SciFact</option>
          <option value="Literature">Literature</option>
          <option value="PRISMA">PRISMA</option>
          <option value="Custom">Custom</option>
        </select>

        <button
          onClick={addTask}
          style={{
            background: "#E8432A",
            color: "#FFFFFF",
            border: "none",
            padding: "8px 16px",
            borderRadius: 6,
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 6,
            transition: "background 0.15s ease"
          }}
        >
          <Plus size={15} />
          <span>Add Task</span>
        </button>
      </div>

      {/* Filter Tabs */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 6 }}>
          {(["all", "pending", "completed"] as const).map(mode => (
            <button
              key={mode}
              onClick={() => setFilterMode(mode)}
              style={{
                padding: "6px 14px",
                borderRadius: 6,
                fontSize: 12.5,
                fontWeight: 600,
                border: "1px solid",
                borderColor: filterMode === mode ? "#E8432A" : "#E2E8F0",
                background: filterMode === mode ? "#FFF1EE" : "#FFFFFF",
                color: filterMode === mode ? "#E8432A" : "#64748B",
                cursor: "pointer",
                textTransform: "capitalize"
              }}
            >
              {mode} ({mode === "all" ? tasks.length : mode === "pending" ? tasks.filter(t => !t.completed).length : completedCount})
            </button>
          ))}
        </div>

        {/* Category Filter Dropdown */}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <ListFilter size={14} color="#64748B" />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={{
              padding: "4px 10px",
              borderRadius: 6,
              border: "1px solid #E2E8F0",
              fontSize: 12,
              color: "#475569",
              background: "#FFFFFF",
              outline: "none"
            }}
          >
            <option value="all">All Categories</option>
            <option value="Methodology">Methodology</option>
            <option value="Evaluation">Evaluation</option>
            <option value="Evidence">Evidence</option>
            <option value="SciFact">SciFact</option>
            <option value="Literature">Literature</option>
            <option value="PRISMA">PRISMA</option>
          </select>
        </div>
      </div>

      {/* Task Items List */}
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {filteredTasks.length === 0 ? (
          <div style={{ padding: "48px 24px", textAlign: "center", color: "#94A3B8", background: "#F8FAFC", borderRadius: 10, border: "1px dashed #CBD5E1" }}>
            No tasks found matching current filter.
          </div>
        ) : (
          filteredTasks.map(task => (
            <div
              key={task.id}
              onClick={() => toggleTask(task.id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14,
                padding: "14px 18px",
                borderRadius: 10,
                background: task.completed ? "#F8FAFC" : "#FFFFFF",
                border: "1px solid",
                borderColor: task.completed ? "#E2E8F0" : "#CBD5E1",
                cursor: "pointer",
                transition: "all 0.15s ease",
                boxShadow: task.completed ? "none" : "0 2px 6px rgba(0,0,0,0.02)"
              }}
            >
              {task.completed ? (
                <CheckSquare size={20} color="#E8432A" />
              ) : (
                <Square size={20} color="#94A3B8" />
              )}

              <div style={{ flex: 1 }}>
                <span 
                  style={{
                    fontSize: 14,
                    color: task.completed ? "#94A3B8" : "#1E293B",
                    textDecoration: task.completed ? "line-through" : "none",
                    lineHeight: 1.5,
                    display: "block"
                  }}
                >
                  {task.text}
                </span>
                {task.sectionRef && (
                  <span style={{ fontSize: 11, color: "#64748B", marginTop: 4, display: "inline-block" }}>
                    Linked Section: <code style={{ color: "#E8432A" }}>{task.sectionRef}</code>
                  </span>
                )}
              </div>

              <span 
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: "#475569",
                  background: "#F1F5F9",
                  padding: "4px 8px",
                  borderRadius: 5,
                  whiteSpace: "nowrap"
                }}
              >
                {task.category}
              </span>

              <button
                onClick={(e) => deleteTask(task.id, e)}
                title="Delete Task"
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: 4,
                  color: "#CBD5E1",
                  borderRadius: 4,
                  display: "flex",
                  alignItems: "center"
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
