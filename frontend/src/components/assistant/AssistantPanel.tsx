import React from "react";
import { Maximize2 } from "lucide-react";
import { ReportActionCard } from "./ReportActionCard";
import { DiscussionFeed } from "./DiscussionFeed";
import { ChatInputDock } from "./ChatInputDock";

export const AssistantPanel: React.FC = () => {
  return (
    <aside className="assistant-panel" aria-label="Research Assistant Panel">
      {/* Top Report Action Card */}
      <ReportActionCard />

      {/* Discussion Container */}
      <section className="discussion-container" aria-label="Agent Discussion">
        <div className="discussion-header">
          <span className="discussion-title">Discussion</span>
          <button className="icon-btn-subtle" title="Maximize Discussion" aria-label="Maximize Discussion">
            <Maximize2 size={15} strokeWidth={1.8} />
          </button>
        </div>

        {/* Scrollable Message Feed */}
        <DiscussionFeed />

        {/* Frosted Glass Chat Input Dock */}
        <ChatInputDock />
      </section>
    </aside>
  );
};
