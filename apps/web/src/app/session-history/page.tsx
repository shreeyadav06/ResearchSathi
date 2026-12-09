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
  MessageSquare,
  AlertCircle,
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

export default function SessionHistoryPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    const u = getStoredUser();
    if (u) {
      setUser(u);
    } else {
      const status = getGuestUsageStatus();
      router.push(status.allowed ? "/signup?redirect=/session-history" : "/signup?reason=guest_expired");
      return;
    }

    let active = true;
    setIsLoading(true);
    fetchChatSessionsAPI()
      .then((data) => {
        if (!active) return;
        if (Array.isArray(data)) {
          setSessions(data);
        }
      })
      .catch(() => {
        if (active) setErrorMessage("Unable to load saved sessions from backend.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  const handleCreateNew = () => {
    const newSession: SessionItem = {
      id: `sess_${Date.now()}`,
      title: "New Scholarly Discussion & Literature Inquiry",
      created_at: "Just now",
      message_count: 0,
      messageCount: 0,
    };
    setSessions((prev) => [newSession, ...prev]);
    router.push(`/app?session=${encodeURIComponent(newSession.id)}`);
  };

  const handleConfirmDelete = async (id: string) => {
    const snapshot = sessions;
    setConfirmDeleteId(null);
    setErrorMessage(null);
    setSessions((prev) => prev.filter((s) => s.id !== id));
    const ok = await deleteChatSessionAPI(id);
    if (!ok) {
      setSessions(snapshot);
      setErrorMessage("Failed to delete session on the server; restored list.");
    }
  };

  const filteredSessions = sessions.filter((s) =>
    s.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="w-screen h-screen flex flex-col text-[#141413] overflow-hidden font-sans">
      <Navbar
        user={user}
        onLogout={() => {
          logoutUser();
          router.push("/login");
        }}
      />

      <main className="flex-1 overflow-y-auto p-6 md:p-10 max-w-5xl mx-auto w-full flex flex-col gap-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-800 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Audit Trail &amp; Sessions
              </span>
            </div>
            <h1 className="text-2xl font-semibold text-gray-950 tracking-tight">
              Research Discussions &amp; Session History
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Resume prior scholarly Q&amp;A discussions, evidence inquiries, and literature analyses.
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

        {errorMessage && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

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

        <div className="flex flex-col gap-3">
          {isLoading ? (
            <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-xs text-gray-500">
              Loading saved discussion sessions...
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="bg-white border border-dashed border-gray-300 rounded-2xl p-10 text-center flex flex-col items-center gap-3">
              <p className="text-sm font-semibold text-gray-900">
                {searchQuery.trim() ? "No matching sessions found." : "No saved research sessions yet."}
              </p>
              <button
                type="button"
                onClick={handleCreateNew}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Start a Discussion
              </button>
            </div>
          ) : (
            filteredSessions.map((sess) => {
              const isConfirming = confirmDeleteId === sess.id;
              return (
                <div
                  key={sess.id}
                  className="bg-white border border-gray-200 hover:border-teal-600 rounded-2xl p-5 shadow-sm transition-colors flex items-center justify-between gap-4 group"
                >
                  <Link
                    href={`/app?session=${encodeURIComponent(sess.id)}`}
                    className="flex items-start gap-4 flex-1 min-w-0"
                  >
                    <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0 mt-0.5 group-hover:scale-105 transition-transform">
                      <MessageSquare className="w-5 h-5" />
                    </div>

                    <div className="flex flex-col gap-1 min-w-0">
                      <h2 className="text-base font-bold text-gray-950 group-hover:text-teal-700 transition-colors leading-snug truncate">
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
                  </Link>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/app?session=${encodeURIComponent(sess.id)}`}
                      className="text-xs font-bold text-teal-700 hover:underline flex items-center gap-1 px-2 py-1"
                    >
                      Resume <ArrowRight className="w-3.5 h-3.5" />
                    </Link>

                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleConfirmDelete(sess.id)}
                          className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded-lg border border-gray-300 text-gray-700 text-[11px] font-medium"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(sess.id)}
                        className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors ml-1"
                        title="Delete session"
                        aria-label={`Delete session ${sess.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
}
