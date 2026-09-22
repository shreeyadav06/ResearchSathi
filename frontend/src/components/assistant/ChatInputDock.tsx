import React, { useState, useRef, useEffect } from "react";
import { Paperclip, Mic, ChevronDown, ArrowUp } from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

export const ChatInputDock: React.FC = () => {
  const [text, setText] = useState("");
  const { sendMessage, isProcessingQuery } = useResearch();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSend = () => {
    if (!text.trim() || isProcessingQuery) return;
    sendMessage(text);
    setText("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 80)}px`;
    }
  }, [text]);

  return (
    <div className="chat-input-dock">
      <textarea
        ref={textareaRef}
        className="chat-input-field"
        placeholder="Ask anything..."
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        aria-label="Research Query Input"
      />

      <div className="chat-controls-row">
        <div className="chat-controls-left">
          <button className="input-media-btn" title="Attach Document or Citation" aria-label="Attach File">
            <Paperclip size={15} strokeWidth={1.8} />
          </button>

          <button className="input-media-btn" title="Dictate Voice Query" aria-label="Voice Query">
            <Mic size={15} strokeWidth={1.8} />
          </button>

          <div className="model-selector-badge" title="Active Model Checkpoint">
            <span className="model-dot" />
            <span>arc-1a</span>
            <ChevronDown size={12} strokeWidth={2} />
          </div>
        </div>

        <button 
          className="send-prompt-btn" 
          onClick={handleSend}
          disabled={!text.trim() || isProcessingQuery}
          title="Send Question" 
          aria-label="Send Query"
        >
          <ArrowUp size={14} strokeWidth={2.4} />
        </button>
      </div>
    </div>
  );
};
