import { AcademicPaper, ResearchReport, ChatMessage } from "../types";
import { mockDocuments, mockReport } from "./mockData";

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

class ResearchApiService {
  private baseUrl = "/api";
  private useMock = true; // Toggle to false when teammate's backend endpoints are live

  async getDocument(documentId: string): Promise<ApiResponse<AcademicPaper>> {
    if (this.useMock) {
      await this.simulateDelay(120);
      const doc = mockDocuments[documentId];
      if (!doc) throw new Error(`Document ${documentId} not found`);
      return { success: true, data: doc };
    }

    const res = await fetch(`${this.baseUrl}/documents/${documentId}`);
    return await res.json();
  }

  async getReport(documentId: string): Promise<ApiResponse<ResearchReport>> {
    if (this.useMock) {
      await this.simulateDelay(150);
      return { success: true, data: mockReport };
    }

    const res = await fetch(`${this.baseUrl}/reports/${documentId}`);
    return await res.json();
  }

  async askQuestion(query: string, documentId: string, model: string = "arc-1a"): Promise<ApiResponse<ChatMessage>> {
    if (this.useMock) {
      await this.simulateDelay(500);
      const qLower = query.toLowerCase();

      let answer = "Analysis of the multi-lingual scientific corpus indicates that cross-lingual semantic alignment effectively bridges language boundaries for scholarly retrieval [1]. The model extracts cross-lingual relationships with high precision while maintaining citation graph topology.";

      if (qLower.includes("limitation") || qLower.includes("drawback")) {
        answer = "The primary limitations identified in the cross-lingual evaluation include: (1) marked performance degradation in low-resource non-English languages (14.2% F1 loss on morphologically complex datasets), (2) uneven syntactic parsing depth across multi-domain corpora, and (3) alignment drift when quantized below 8-bit precision [1].";
      } else if (qLower.includes("method") || qLower.includes("how")) {
        answer = "The research utilizes a dual-encoder architecture with language-invariant topological mapping. Instead of machine translating foreign texts, sentence vectors are anchored in a shared multilingual semantic manifold using multi-task bidirectional contrastive loss across 4.2M scientific publications [2].";
      } else if (qLower.includes("deutsch") || qLower.includes("german")) {
        answer = "Für deutschsprachige wissenschaftliche Texte erzielte das System eine Zero-Shot-Genauigkeit von 87.2% F1. Die größte Herausforderung stellten zusammengesetzte Fachbegriffe dar, welche durch eine adaptive Sub-Token-Segmentierung erfolgreich aufgelöst wurden [1].";
      }

      const newMsg: ChatMessage = {
        id: `msg-${Date.now()}`,
        sender: "assistant",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: answer,
        model,
        citations: [
          { id: 1, text: "Section 3: Empirical Results, Page 14" },
          { id: 2, text: "Section 2: Knowledge Alignment, Page 9" }
        ]
      };

      return { success: true, data: newMsg };
    }

    const res = await fetch(`${this.baseUrl}/chat/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, documentId, model, language: "auto" })
    });
    return await res.json();
  }

  async generateReport(documentId: string): Promise<ApiResponse<ResearchReport>> {
    if (this.useMock) {
      await this.simulateDelay(600);
      return {
        success: true,
        message: "Research report synthesized successfully.",
        data: mockReport
      };
    }

    const res = await fetch(`${this.baseUrl}/reports/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId })
    });
    return await res.json();
  }

  private simulateDelay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

export const apiService = new ResearchApiService();
