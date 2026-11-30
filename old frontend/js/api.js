/**
 * Multi-Lingual Research Assistant — API Service Layer
 * 
 * Clean, decoupled service contract designed for seamless backend integration.
 * Your teammate can replace the internal MockResearchData references with real
 * fetch/axios calls to their Python/FastAPI/Node backend without altering the UI.
 * 
 * Endpoints Specification for Backend Teammate:
 * - GET  /api/documents/:id         -> Fetch academic paper text & metadata
 * - GET  /api/reports/:id           -> Fetch structured research synthesis report
 * - POST /api/chat/query            -> Ask query to multi-lingual agent (returns stream/JSON)
 * - POST /api/reports/generate      -> Trigger asynchronous synthesis generation
 * - GET  /api/documents/:id/export  -> Export compiled research package (PDF/JSON)
 * 
 * No emojis used throughout.
 */

class ResearchApiService {
  constructor() {
    this.baseUrl = "/api";
    this.useMock = true; // Toggle to false when teammate's backend is running
  }

  /**
   * Fetch active document by ID
   * @param {string} documentId 
   * @returns {Promise<Object>} Academic paper object
   */
  async getDocument(documentId) {
    if (this.useMock) {
      await this._simulateDelay(120);
      const doc = window.MockResearchData.documents[documentId];
      if (!doc) throw new Error(`Document ${documentId} not found`);
      return { success: true, data: doc };
    }

    const response = await fetch(`${this.baseUrl}/documents/${documentId}`);
    return await response.json();
  }

  /**
   * Fetch structured synthesis report
   * @param {string} documentId 
   * @returns {Promise<Object>} Synthesis report object
   */
  async getReport(documentId) {
    if (this.useMock) {
      await this._simulateDelay(150);
      return { success: true, data: window.MockResearchData.report };
    }

    const response = await fetch(`${this.baseUrl}/reports/${documentId}`);
    return await response.json();
  }

  /**
   * Submit query to the multi-lingual research assistant agent
   * Supports cross-lingual queries across foreign research papers
   * @param {string} query User prompt text
   * @param {string} documentId Active document reference
   * @param {string} model Model checkpoint (e.g. "arc-1a", "arc-pro")
   * @returns {Promise<Object>} Assistant response with citations
   */
  async askQuestion(query, documentId, model = "arc-1a") {
    if (this.useMock) {
      await this._simulateDelay(550); // Realistic AI thinking delay
      const qLower = query.toLowerCase();
      
      const matched = window.MockResearchData.agentResponses.find(r => 
        r.match && r.match.some(m => qLower.includes(m))
      );

      const responseText = matched 
        ? matched.response 
        : window.MockResearchData.agentResponses.find(r => r.default).response;

      return {
        success: true,
        data: {
          id: "msg-" + Date.now(),
          sender: "assistant",
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          text: responseText,
          model: model,
          citations: [
            { id: 1, text: "Section 1: Cross-Lingual Methodology" },
            { id: 2, text: "Section 3: Empirical Findings" }
          ]
        }
      };
    }

    const response = await fetch(`${this.baseUrl}/chat/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, documentId, model, language: "auto" })
    });
    return await response.json();
  }

  /**
   * Trigger generation of a fresh research synthesis report
   * @param {string} documentId 
   * @returns {Promise<Object>} Updated report status
   */
  async generateReport(documentId) {
    if (this.useMock) {
      await this._simulateDelay(800);
      return {
        success: true,
        message: "Research report synthesized successfully across multilingual corpora.",
        data: window.MockResearchData.report
      };
    }

    const response = await fetch(`${this.baseUrl}/reports/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId })
    });
    return await response.json();
  }

  /**
   * Helper utility to simulate asynchronous network latency in mock mode
   * @private
   */
  _simulateDelay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// Instantiate global API service
window.ResearchAPI = new ResearchApiService();
