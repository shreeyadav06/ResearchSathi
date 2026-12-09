"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ClipboardCheck,
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Code2,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { getStoredUser, logoutUser, User } from "@/lib/auth";

export interface PrismaTask {
  id: string;
  text: string;
  completed: boolean;
  category: "Methodology" | "Evaluation" | "Evidence" | "SciFact" | "Literature" | "PRISMA";
  sectionRef?: string;
  createdAt: string;
}

const PRISMA_CATEGORIES: PrismaTask["category"][] = [
  "Methodology",
  "Evaluation",
  "Evidence",
  "SciFact",
  "Literature",
  "PRISMA",
];

const INITIAL_TASKS: PrismaTask[] = [
  {
    id: "prisma-1",
    text: "Define study eligibility criteria, language scope, and publication window (PRISMA Item 5)",
    completed: false,
    category: "PRISMA",
    sectionRef: "Protocol",
    createdAt: "Starter Template",
  },
  {
    id: "prisma-2",
    text: "Run systematic search queries across arXiv, Semantic Scholar, and OpenAlex (PRISMA Item 6)",
    completed: false,
    category: "Literature",
    sectionRef: "Identification",
    createdAt: "Starter Template",
  },
  {
    id: "prisma-3",
    text: "Deduplicate records and screen abstracts for inclusion/exclusion (PRISMA Item 8)",
    completed: false,
    category: "Methodology",
    sectionRef: "Screening",
    createdAt: "Starter Template",
  },
  {
    id: "prisma-4",
    text: "Verify quantitative findings and cited statistics with NLI claim checks (PRISMA Item 13)",
    completed: false,
    category: "SciFact",
    sectionRef: "Verification",
    createdAt: "Starter Template",
  },
  {
    id: "prisma-5",
    text: "Synthesize structured PRISMA evidence tables and export BibTeX into LaTeX workspace",
    completed: false,
    category: "Evidence",
    sectionRef: "Synthesis",
    createdAt: "Starter Template",
  },
];

export default function PrismaTasksPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [tasks, setTasks] = useState<PrismaTask[]>(INITIAL_TASKS);
  const [newTaskText, setNewTaskText] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<PrismaTask["category"]>("Methodology");
  const [filterMode, setFilterMode] = useState<"all" | "pending" | "completed">("all");

  useEffect(() => {
    const u = getStoredUser();
    if (u) setUser(u);
    try {
      const stored = localStorage.getItem("rs_prisma_tasks");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) setTasks(parsed);
      }
    } catch {
      // Ignore corrupt localStorage checklist payload
    }
  }, []);

  const saveTasks = (next: PrismaTask[]) => {
    setTasks(next);
    try {
      localStorage.setItem("rs_prisma_tasks", JSON.stringify(next));
    } catch {
      // Ignore storage quota failures
    }
  };

  const handleToggleTask = (id: string) => {
    saveTasks(tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)));
  };

  const handleDeleteTask = (id: string) => {
    saveTasks(tasks.filter((t) => t.id !== id));
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;

    const newTask: PrismaTask = {
      id: `task_${Date.now()}`,
      text: newTaskText.trim(),
      completed: false,
      category: selectedCategory,
      createdAt: new Date().toISOString().split("T")[0],
    };

    saveTasks([newTask, ...tasks]);
    setNewTaskText("");
  };

  const completedCount = tasks.filter((t) => t.completed).length;
  const progressPercent = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

  const filteredTasks = tasks.filter((t) => {
    if (filterMode === "pending") return !t.completed;
    if (filterMode === "completed") return t.completed;
    return true;
  });

  return (
    <div className="w-screen h-screen flex flex-col text-[#141413] overflow-hidden font-sans">
      <Navbar user={user} onLogout={() => { logoutUser(); router.push("/login"); }} />

      <main className="flex-1 overflow-y-auto p-6 md:p-10 max-w-5xl mx-auto w-full flex flex-col gap-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 flex items-center gap-1">
                <ClipboardCheck className="w-3.5 h-3.5" />
                PRISMA 2020 Protocol
              </span>
            </div>
            <h1 className="text-2xl font-semibold text-gray-950 tracking-tight">
              Systematic Review &amp; PRISMA Task Checklist
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Track methodology compliance, evidence extraction, and claim verification steps.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/split-academic-workspace"
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shadow-sm flex items-center gap-2 transition-colors"
            >
              <Code2 className="w-4 h-4 text-teal-100" />
              <span>Sync with Overleaf Draft</span>
            </Link>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-medium text-gray-500">Checklist completion</span>
              <div className="text-2xl font-semibold text-gray-950 mt-0.5 tabular-nums">
                {completedCount} of {tasks.length} items completed ({progressPercent}%)
              </div>
            </div>
            <div className="w-12 h-12 rounded-full border-4 border-teal-600 flex items-center justify-center font-semibold text-sm text-teal-700 bg-teal-50 tabular-nums">
              {progressPercent}%
            </div>
          </div>

          <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-teal-700 h-full rounded-full transition-[width] duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <form onSubmit={handleAddTask} className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex flex-col md:flex-row gap-3 items-center">
          <input
            type="text"
            required
            aria-label="New systematic review task"
            placeholder="Add new systematic review or methodology task..."
            value={newTaskText}
            onChange={(e) => setNewTaskText(e.target.value)}
            className="flex-1 p-2.5 bg-gray-50 rounded-xl border border-gray-300 focus:border-teal-700 outline-none text-xs text-gray-900 w-full"
          />

          <select
            aria-label="Task category"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value as PrismaTask["category"])}
            className="p-2.5 bg-gray-50 rounded-xl border border-gray-300 focus:border-teal-700 outline-none text-xs font-medium text-gray-700 shrink-0"
          >
            {PRISMA_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shrink-0 flex items-center gap-1.5 shadow-sm w-full md:w-auto justify-center transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Task</span>
          </button>
        </form>

        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            {(["all", "pending", "completed"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={filterMode === m}
                onClick={() => setFilterMode(m)}
                className={`px-3 py-1 rounded-lg font-medium capitalize transition-colors ${
                  filterMode === m
                    ? "bg-teal-700 text-white shadow-sm"
                    : "bg-white text-gray-600 hover:bg-gray-100 border border-gray-200"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <span className="text-gray-500 font-medium tabular-nums">Showing {filteredTasks.length} tasks</span>
        </div>

        <div className="flex flex-col gap-2.5">
          {filteredTasks.length === 0 ? (
            <div className="bg-white border border-dashed border-gray-300 rounded-xl p-8 text-center text-xs text-gray-500">
              No tasks in this view. Add a new checklist item above or restore the starter template.
            </div>
          ) : (
            filteredTasks.map((task) => (
              <div
                key={task.id}
                className={`p-4 rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                  task.completed
                    ? "bg-gray-50/80 border-gray-200 text-gray-400"
                    : "bg-white border-gray-200 hover:border-teal-500 text-gray-900 shadow-sm"
                }`}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <button
                    type="button"
                    aria-label={task.completed ? `Mark incomplete: ${task.text}` : `Mark complete: ${task.text}`}
                    aria-pressed={task.completed}
                    onClick={() => handleToggleTask(task.id)}
                    className={`p-1 rounded transition-colors shrink-0 ${
                      task.completed ? "text-teal-600" : "text-gray-400 hover:text-black"
                    }`}
                  >
                    {task.completed ? (
                      <CheckSquare className="w-5 h-5" />
                    ) : (
                      <Square className="w-5 h-5" />
                    )}
                  </button>

                  <div className="flex flex-col min-w-0">
                    <span
                      className={`text-xs font-semibold leading-relaxed ${
                        task.completed ? "line-through text-gray-400" : "text-gray-950"
                      }`}
                    >
                      {task.text}
                    </span>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-gray-100 text-gray-600">
                        {task.category}
                      </span>
                      {task.sectionRef && (
                        <span className="text-[10.5px] text-teal-700 font-medium">
                          {task.sectionRef}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteTask(task.id)}
                  className="p-1 rounded text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                  title="Delete task"
                  aria-label={`Delete task ${task.text}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
