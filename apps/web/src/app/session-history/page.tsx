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
  ExternalLink,
  Code2,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { getStoredUser, getGuestUsageStatus, logoutUser, User } from "@/lib/auth";
import { fetchChatSessionsAPI, deleteChatSessionAPI } from "@/lib/apiAdapter";

export interface SessionItem {
  id: string;
  title: string;
  created_at: string;
  message_count?: number;
  messageCount?: number;
}

const DEFAULT_SESSIONS: SessionItem[] = [];

export default function SessionHistoryPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>(DEFAULT_SESSIONS);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const u = getStoredUser();
    if (u) {
      setUser(u);
    } else {
      const status = getGuestUsageStatus();
      router.push(status.allowed ? "/signup?redirect=/session-history" : "/signup?reason=guest_expired");
      return;
    }

    fetchChatSessionsAPI().then((data) => {
      if (Array.isArray(data)) {
        setSessions(data);
      }
    });
  }, [router]);

  const handleCreateNew = () => {
    const newSession: SessionItem = {
      id: `sess_${Date.now()}`,
      title: "New Scholarly Discussion & Literature Inquiry",
      created_at: "Just now",
      message_count: 0,
      messageCount: 0,
    };
    setSessions([newSession, ...sessions]);
    router.push(`/app?session=${encodeURIComponent(newSession.id)}`);
  };

  const handleDeleteSession = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Delete this research session?")) {
      setSessions((prev) => prev.filter((s) => s.id !== id));
      await deleteChatSessionAPI(id);
    }
  };

  const filteredSessions = sessions.filter((s) =>
    s.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="w-screen h-screen flex flex-col bg-[#D9C9A5] text-[#141413] overflow-hidden font-sans">
      {/* 1. Global Navigation */}
      <Navbar
        user={user}
        onLogout={() => {
          logoutUser();
          router.push("/login");
        }}
      />

      {/* 2. Main Content Body */}
      <main className="flex-1 overflow-y-auto p-6 md:p-10 max-w-5xl mx-auto w-full flex flex-col gap-8">
        {/* Header Strip */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-800 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Audit Trail & Sessions
              </span>
            </div>
            <h1 className="text-2xl font-semibold text-gray-950 tracking-tight">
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
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shadow-sm flex items-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>New Discussion</span>
            </button>
          </div>
        </div>

        {/* Search Input Toolbar */}
        <div className="flex items-center gap-2 bg-white border border-gray-300 rounded-xl px-3 py-2 w-full max-w-md shadow-sm">
          <Search className="w-4 h-4 text-gray-400" aria-hidden="true" />
          <input
            type="text"
            aria-label="Search sessions by title or inquiry"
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
              onClick={() => router.push(`/app?session=${encodeURIComponent(sess.id)}`)}
              className="bg-white border border-gray-200 hover:border-teal-600 rounded-2xl p-5 shadow-sm transition-colors flex items-center justify-between gap-4 cursor-pointer group"
            >
              <div className="flex items-start gap-4 flex-1">
                <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                  <MessageSquare className="w-5 h-5" />
                </div>

                <div className="flex flex-col gap-1">
                  <h2 className="text-base font-bold text-gray-950 group-hover:text-teal-700 transition-colors leading-snug">
                    {sess.title}
                  </h2>
                  <div className="flex items-center gap-3 text-xs text-gray-500">
                    <span className="flex items-center gap-1 font-mono text-[11px]">
                      <Clock className="w-3 h-3 text-gray-400" />
                      {sess.created_at}
                    </span>
                    <span>•</span>
                    <span className="font-semibold text-gray-700">
                      {sess.messageCount ?? sess.message_count ?? 0} messages exchanged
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
                  className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors ml-2"
                  title="Delete session"
                  aria-label={`Delete session ${sess.title}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

