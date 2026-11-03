"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Clock,
  Search,
  Plus,
  Trash2,
  ArrowRight,
  FileText,
  MessageSquare,
  Sparkles,
  ExternalLink,
  Code2,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { getStoredUser, User } from "@/lib/auth";
import { fetchChatSessionsAPI } from "@/lib/apiAdapter";

export interface SessionItem {
  id: string;
  title: string;
  created_at: string;
  message_count: number;
}

const DEFAULT_SESSIONS: SessionItem[] = [
  {
    id: "sess-1",
    title: "Cross-Lingual Benchmark Discussion & Zero-Shot Transfer",
    created_at: "Today at 1:15 PM",
    message_count: 8,
  },
  {
    id: "sess-2",
    title: "XLM-RoBERTa Section Classification Error Analysis",
    created_at: "Yesterday at 4:20 PM",
    message_count: 14,
  },
  {
    id: "sess-3",
    title: "PRISMA Methodology Synthesis & Evidence Grounding",
    created_at: "3 days ago",
    message_count: 6,
  },
  {
    id: "sess-4",
    title: "Deep Residual Learning for Image Recognition Citation Network",
    created_at: "Oct 29, 2026",
    message_count: 22,
  },
];

export default function SessionHistoryPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>(DEFAULT_SESSIONS);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const u = getStoredUser();
    if (u) setUser(u);

    // Fetch persistent sessions from API adapter or localStorage
    fetchChatSessionsAPI().then((data) => {
      if (data && data.length > 0) {
        setSessions(data);
      }
    });
  }, []);

  const handleCreateNew = () => {
    const newSession: SessionItem = {
      id: `sess_${Date.now()}`,
      title: "New Scholarly Discussion & Literature Inquiry",
      created_at: "Just now",
      message_count: 0,
    };
    setSessions([newSession, ...sessions]);
    router.push("/app");
  };

  const handleDeleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Delete this research session?")) {
      setSessions(sessions.filter((s) => s.id !== id));
    }
  };

  const filteredSessions = sessions.filter((s) =>
    s.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="w-screen h-screen flex flex-col bg-[#f8fafc] text-gray-900 overflow-hidden font-sans">
      {/* 1. Global Navigation */}
      <Navbar user={user} onLogout={() => router.push("/login")} />

      {/* 2. Main Content Body */}
      <div className="flex-1 overflow-y-auto p-6 md:p-10 max-w-5xl mx-auto w-full flex flex-col gap-8">
        {/* Header Strip */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-800 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Audit Trail & Sessions
              </span>
            </div>
            <h1 className="text-2xl font-extrabold text-gray-950 tracking-tight">
              Research Discussions & Session History
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Resume prior scholarly Q&A discussions, evidence inquiries, and literature analyses.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleCreateNew}
              className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-semibold text-xs shadow-sm flex items-center gap-2 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>New Discussion</span>
            </button>
          </div>
        </div>

        {/* Search Input Toolbar */}
        <div className="flex items-center gap-2 bg-white border border-gray-300 rounded-xl px-3 py-2 w-full max-w-md shadow-sm">
          <Search className="w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search sessions by title or inquiry..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="bg-transparent outline-none text-xs text-gray-900 w-full"
          />
        </div>

        {/* Sessions List */}
        <div className="flex flex-col gap-3">
          {filteredSessions.map((sess) => (
            <div
              key={sess.id}
              onClick={() => router.push("/app")}
              className="bg-white border border-gray-200 hover:border-teal-500 rounded-2xl p-5 shadow-sm transition-all flex items-center justify-between gap-4 cursor-pointer group"
            >
              <div className="flex items-start gap-4 flex-1">
                <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                  <MessageSquare className="w-5 h-5" />
                </div>

                <div className="flex flex-col gap-1">
                  <h3 className="text-base font-bold text-gray-950 group-hover:text-teal-700 transition-colors leading-snug">
                    {sess.title}
                  </h3>
                  <div className="flex items-center gap-3 text-xs text-gray-500">
                    <span className="flex items-center gap-1 font-mono text-[11px]">
                      <Clock className="w-3 h-3 text-gray-400" />
                      {sess.created_at}
                    </span>
                    <span>•</span>
                    <span className="font-semibold text-gray-700">
                      {sess.message_count} messages exchanged
                    </span>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-bold text-teal-700 group-hover:translate-x-1 transition-transform flex items-center gap-1">
                  Resume <ArrowRight className="w-3.5 h-3.5" />
                </span>

                <button
                  type="button"
                  onClick={(e) => handleDeleteSession(sess.id, e)}
                  className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors ml-2"
                  title="Delete session"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

