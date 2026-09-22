/**
 * Multi-Lingual Research Assistant — Application Controller
 * Handles UI state, view transitions, tab switching, accordions,
 * conversational streaming simulation, and toolbar interactions.
 * Strictly no emojis used throughout.
 */

document.addEventListener("DOMContentLoaded", () => {
  // Application State
  const state = {
    activeSessionId: "session-1",
    activeDocumentId: "doc-101",
    activeContentTab: "pdf", // 'pdf' | 'summary' | 'podcast'
    activeView: "pdf", // 'pdf' | 'report'
    currentPage: 1,
    totalPages: 122,
    zoomLevel: 100,
    isProcessingQuery: false
  };

  // DOM Elements
  const elements = {
    sessionTabBar: document.getElementById("sessionTabBar"),
    contentTabs: document.querySelectorAll(".content-tab-btn"),
    documentViewport: document.getElementById("documentViewport"),
    paperCard: document.getElementById("academicPaperCard"),
    reportView: document.getElementById("reportViewport"),
    summaryView: document.getElementById("summaryViewport"),
    reportActionCard: document.getElementById("reportActionCard"),
    reportGenerateBtn: document.getElementById("reportGenerateBtn"),
    downloadReportBtn: document.getElementById("downloadReportBtn"),
    messagesStream: document.getElementById("messagesStream"),
    chatInput: document.getElementById("chatInputField"),
    sendBtn: document.getElementById("sendPromptBtn"),
    suggestedPromptCard: document.getElementById("suggestedPromptCard"),
    pageCounterText: document.getElementById("pageCounterText"),
    pagePrevBtn: document.getElementById("pagePrevBtn"),
    pageNextBtn: document.getElementById("pageNextBtn"),
    zoomInBtn: document.getElementById("zoomInBtn"),
    zoomOutBtn: document.getElementById("zoomOutBtn"),
    sidebarButtons: document.querySelectorAll(".sidebar-icon-btn")
  };

  // --- Initial Setup & Data Loading ---
  function initApp() {
    renderSessionTabs();
    loadDocument(state.activeDocumentId);
    setupEventListeners();
  }

  // Render TopBar Session Tabs
  function renderSessionTabs() {
    if (!elements.sessionTabBar) return;
    elements.sessionTabBar.innerHTML = "";

    window.MockResearchData.sessions.forEach(session => {
      const tab = document.createElement("button");
      tab.className = `tab-item ${session.id === state.activeSessionId ? "active" : ""}`;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", session.id === state.activeSessionId ? "true" : "false");
      
      tab.innerHTML = `
        <span class="tab-status-dot ${session.status === 'active' ? 'active' : 'inactive'}"></span>
        <span class="tab-title" title="${session.fullTitle}">${session.title}</span>
        <span class="tab-close-btn" title="Close Tab" aria-label="Close Tab">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </span>
      `;

      tab.addEventListener("click", (e) => {
        if (e.target.closest(".tab-close-btn")) {
          e.stopPropagation();
          closeSessionTab(session.id);
          return;
        }
        switchSession(session.id);
      });

      elements.sessionTabBar.appendChild(tab);
    });
  }

  // Switch Active Session
  function switchSession(sessionId) {
    state.activeSessionId = sessionId;
    const session = window.MockResearchData.sessions.find(s => s.id === sessionId);
    if (session) {
      state.activeDocumentId = session.documentId;
      loadDocument(session.documentId);
    }
    renderSessionTabs();
  }

  // Close Session Tab
  function closeSessionTab(sessionId) {
    if (window.MockResearchData.sessions.length <= 1) return;
    window.MockResearchData.sessions = window.MockResearchData.sessions.filter(s => s.id !== sessionId);
    if (state.activeSessionId === sessionId) {
      state.activeSessionId = window.MockResearchData.sessions[0].id;
      state.activeDocumentId = window.MockResearchData.sessions[0].documentId;
      loadDocument(state.activeDocumentId);
    }
    renderSessionTabs();
  }

  // Load and Render Document
  async function loadDocument(docId) {
    try {
      const res = await window.ResearchAPI.getDocument(docId);
      if (!res.success) return;
      const doc = res.data;

      // Update Page counter
      state.totalPages = doc.totalPages || 122;
      state.currentPage = doc.currentPage || 1;
      updatePaginationDisplay();

      // Populate Academic Paper Card
      const authorEl = document.getElementById("paperAuthor");
      const titleEl = document.getElementById("paperTitle");
      const affilEl = document.getElementById("paperAffiliation");
      const abstractEl = document.getElementById("paperAbstract");
      const langBadgeEl = document.getElementById("paperLangBadge");
      const sectionsContainer = document.getElementById("paperDynamicSections");

      if (authorEl) authorEl.textContent = doc.author;
      if (titleEl) titleEl.textContent = doc.title;
      if (affilEl) affilEl.textContent = doc.affiliation;
      if (abstractEl) abstractEl.innerHTML = doc.abstract;
      if (langBadgeEl) langBadgeEl.textContent = doc.languages.join(" / ");

      if (sectionsContainer && doc.sections) {
        sectionsContainer.innerHTML = "";
        doc.sections.forEach(sec => {
          const secDiv = document.createElement("div");
          secDiv.className = "paper-section";
          secDiv.id = sec.id;
          secDiv.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <h4 class="section-label" style="margin: 0;">${sec.label}</h4>
              ${sec.page ? `<span style="font-size: 11px; color: var(--text-muted); font-weight: 500;">Page ${sec.page}</span>` : ""}
            </div>
            <p class="paper-paragraph">${sec.content}</p>
          `;
          sectionsContainer.appendChild(secDiv);
        });

        if (doc.references && doc.references.length > 0) {
          const refDiv = document.createElement("div");
          refDiv.className = "paper-section";
          refDiv.style.cssText = "margin-top: 36px; padding-top: 24px; border-top: 1px solid var(--border-light);";
          refDiv.innerHTML = `
            <h4 class="section-label">REFERENCES & SCHOLARLY CITATION INDEX</h4>
            <div style="display: flex; flex-direction: column; gap: 10px; margin-top: 12px;">
              ${doc.references.map(r => `<p style="font-size: 12.5px; color: #444444; line-height: 1.5; text-indent: -24px; padding-left: 24px;">${r}</p>`).join("")}
            </div>
          `;
          sectionsContainer.appendChild(refDiv);
        }
      }
    } catch (err) {
      console.error("Error loading document:", err);
    }
  }

  // Update Page Navigation Counter
  function updatePaginationDisplay() {
    if (elements.pageCounterText) {
      elements.pageCounterText.textContent = `${state.currentPage} From ${state.totalPages}`;
    }
  }

  // View Switcher (PDF Document vs Research Report vs Summary)
  function setContentTab(tabKey) {
    state.activeContentTab = tabKey;
    elements.contentTabs.forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tab === tabKey);
    });

    // Hide all viewports
    if (elements.paperCard) elements.paperCard.style.display = "none";
    if (elements.reportView) elements.reportView.style.display = "none";
    if (elements.summaryView) elements.summaryView.style.display = "none";

    if (tabKey === "pdf") {
      state.activeView = "pdf";
      if (elements.paperCard) elements.paperCard.style.display = "block";
    } else if (tabKey === "summary") {
      state.activeView = "summary";
      if (elements.summaryView) elements.summaryView.style.display = "block";
    }
  }

  // Switch directly to Research Report View (Screen 2)
  function showResearchReportView() {
    state.activeView = "report";
    elements.contentTabs.forEach(btn => btn.classList.remove("active"));
    
    if (elements.paperCard) elements.paperCard.style.display = "none";
    if (elements.summaryView) elements.summaryView.style.display = "none";
    if (elements.reportView) elements.reportView.style.display = "block";

    // Scroll viewport to top
    if (elements.documentViewport) {
      elements.documentViewport.scrollTop = 0;
    }
  }

  // Setup Accordion Toggles
  function initAccordions() {
    const accordionTriggers = document.querySelectorAll(".accordion-trigger");
    accordionTriggers.forEach(trigger => {
      trigger.addEventListener("click", () => {
        const item = trigger.closest(".accordion-item");
        if (item) {
          const isExpanded = item.classList.contains("expanded");
          item.classList.toggle("expanded", !isExpanded);
          trigger.setAttribute("aria-expanded", isExpanded ? "false" : "true");
        }
      });
    });
  }

  // --- Discussion Chat Interactions ---
  async function handleSendMessage(customText = null) {
    if (state.isProcessingQuery) return;
    const query = customText || (elements.chatInput ? elements.chatInput.value.trim() : "");
    if (!query) return;

    if (elements.chatInput) {
      elements.chatInput.value = "";
      elements.chatInput.style.height = "auto";
    }

    // 1. Render User Message Bubble
    appendUserMessage(query);

    // 2. Hide Suggested Prompt Card if visible
    if (elements.suggestedPromptCard) {
      elements.suggestedPromptCard.style.display = "none";
    }

    // 3. Show Typing Indicator
    state.isProcessingQuery = true;
    const typingIndicator = createTypingIndicator();
    elements.messagesStream.appendChild(typingIndicator);
    scrollToBottom();

    // 4. Request Assistant Response
    try {
      const response = await window.ResearchAPI.askQuestion(query, state.activeDocumentId, "arc-1a");
      typingIndicator.remove();
      state.isProcessingQuery = false;

      if (response.success) {
        appendAssistantMessage(response.data);
      }
    } catch (err) {
      typingIndicator.remove();
      state.isProcessingQuery = false;
      console.error("Chat query error:", err);
    }
  }

  function appendUserMessage(text) {
    const row = document.createElement("div");
    row.className = "user-msg-row";
    row.innerHTML = `<div class="user-msg-bubble">${escapeHtml(text)}</div>`;
    elements.messagesStream.appendChild(row);
    scrollToBottom();
  }

  function appendAssistantMessage(data) {
    const row = document.createElement("div");
    row.className = "assistant-msg-row";

    let citationsHtml = "";
    if (data.citations && data.citations.length > 0) {
      citationsHtml = data.citations.map(c => `<span class="citation-tag" title="${c.text}">[${c.id}]</span>`).join(" ");
    }

    row.innerHTML = `
      <div class="assistant-msg-card">
        <p>${escapeHtml(data.text)} ${citationsHtml}</p>
      </div>
      <div class="msg-actions-bar">
        <button class="action-tool-btn copy-msg-btn" title="Copy to clipboard" aria-label="Copy to clipboard">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
        </button>
        <button class="action-tool-btn cite-msg-btn" title="View citation sources" aria-label="View citation sources">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
            <polyline points="15 3 21 3 21 9"></polyline>
            <line x1="10" y1="14" x2="21" y2="3"></line>
          </svg>
        </button>
        <button class="action-tool-btn delete-msg-btn" title="Remove message" aria-label="Remove message">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      </div>
    `;

    // Action button listeners
    const copyBtn = row.querySelector(".copy-msg-btn");
    copyBtn.addEventListener("click", () => {
      navigator.clipboard.writeText(data.text);
      copyBtn.style.color = "var(--brand-primary)";
      setTimeout(() => { copyBtn.style.color = ""; }, 1200);
    });

    const deleteBtn = row.querySelector(".delete-msg-btn");
    deleteBtn.addEventListener("click", () => {
      row.style.opacity = "0";
      row.style.transform = "scale(0.95)";
      setTimeout(() => row.remove(), 180);
    });

    elements.messagesStream.appendChild(row);
    scrollToBottom();
  }

  function createTypingIndicator() {
    const div = document.createElement("div");
    div.className = "typing-indicator";
    div.innerHTML = `
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
      <div class="typing-dot"></div>
    `;
    return div;
  }

  function scrollToBottom() {
    if (elements.messagesStream) {
      elements.messagesStream.scrollTop = elements.messagesStream.scrollHeight;
    }
  }

  function escapeHtml(str) {
    const div = document.createElement("div");
    div.textContent = str;
    return div.innerHTML;
  }

  // --- Attach Event Listeners ---
  function setupEventListeners() {
    // Content Tabs Switch
    elements.contentTabs.forEach(btn => {
      btn.addEventListener("click", () => {
        setContentTab(btn.dataset.tab);
      });
    });

    // Report Action Card click -> Switches to Research Report View
    if (elements.reportActionCard) {
      elements.reportActionCard.addEventListener("click", (e) => {
        if (e.target.closest("#downloadReportBtn")) return; // handled separately
        showResearchReportView();
      });
    }

    // Download Button
    if (elements.downloadReportBtn) {
      elements.downloadReportBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        alert("Downloading compiled Multi-Lingual Research Report package (PDF)...");
      });
    }

    // Chat Input Enter to Send
    if (elements.chatInput) {
      elements.chatInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.shiftKey) {
          e.preventDefault();
          handleSendMessage();
        }
      });

      // Auto-grow textarea height
      elements.chatInput.addEventListener("input", () => {
        elements.chatInput.style.height = "auto";
        elements.chatInput.style.height = Math.min(elements.chatInput.scrollHeight, 80) + "px";
      });
    }

    // Send Button Click
    if (elements.sendBtn) {
      elements.sendBtn.addEventListener("click", () => handleSendMessage());
    }

    // Suggested Prompt Card Click
    if (elements.suggestedPromptCard) {
      elements.suggestedPromptCard.addEventListener("click", () => {
        handleSendMessage("Explain the cross-lingual empirical limitations in non-English subsets.");
      });
    }

    // Pagination Controls
    if (elements.pagePrevBtn) {
      elements.pagePrevBtn.addEventListener("click", () => {
        if (state.currentPage > 1) {
          state.currentPage--;
          updatePaginationDisplay();
        }
      });
    }

    if (elements.pageNextBtn) {
      elements.pageNextBtn.addEventListener("click", () => {
        if (state.currentPage < state.totalPages) {
          state.currentPage++;
          updatePaginationDisplay();
        }
      });
    }

    // Zoom Controls
    if (elements.zoomInBtn) {
      elements.zoomInBtn.addEventListener("click", () => {
        if (state.zoomLevel < 140) {
          state.zoomLevel += 10;
          if (elements.paperCard) elements.paperCard.style.transform = `scale(${state.zoomLevel / 100})`;
          if (elements.paperCard) elements.paperCard.style.transformOrigin = "top center";
        }
      });
    }

    if (elements.zoomOutBtn) {
      elements.zoomOutBtn.addEventListener("click", () => {
        if (state.zoomLevel > 70) {
          state.zoomLevel -= 10;
          if (elements.paperCard) elements.paperCard.style.transform = `scale(${state.zoomLevel / 100})`;
          if (elements.paperCard) elements.paperCard.style.transformOrigin = "top center";
        }
      });
    }

    // Sidebar navigation toggling
    elements.sidebarButtons.forEach(btn => {
      btn.addEventListener("click", () => {
        elements.sidebarButtons.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
      });
    });

    // Initialize accordions in report view
    initAccordions();
  }

  // Run initialization
  initApp();
});
