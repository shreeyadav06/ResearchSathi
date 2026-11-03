import { auth } from "../lib/firebase";
import {
  ParserHealth,
  ReferenceSummary,
  ReferenceDetail,
  Job,
  Manuscript,
  CompileResult,
  AiEditResponse,
  AiChatResponse
} from "../types/project";

class ProjectApiService {
  private baseUrl = "/api";

  private async getAuthHeaders(): Promise<Record<string, string>> {
    const headers: Record<string, string> = {};
    try {
      if (auth && auth.currentUser) {
        const token = await auth.currentUser.getIdToken();
        if (token) {
          headers["Authorization"] = `Bearer ${token}`;
        }
      }
    } catch (err) {
      console.warn("[ProjectAPI] Auth token error:", err);
    }
    return headers;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const authHeaders = await this.getAuthHeaders();
    const headers = new Headers(options.headers || {});
    for (const [k, v] of Object.entries(authHeaders)) {
      if (!headers.has(k)) {
        headers.set(k, v);
      }
    }

    const res = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers
    });

    if (!res.ok) {
      let errorMsg = `HTTP ${res.status}: ${res.statusText}`;
      try {
        const data = await res.json();
        if (data.detail) errorMsg = data.detail;
      } catch {
        // ignore json parse error
      }
      const err: any = new Error(errorMsg);
      err.status = res.status;
      throw err;
    }

    return await res.json();
  }

  async getParserHealth(): Promise<ParserHealth> {
    return this.request<ParserHealth>("/health/parsers");
  }

  async uploadReferences(
    projectId: string,
    files: File[]
  ): Promise<{ references: ReferenceSummary[]; jobs: Job[] }> {
    const formData = new FormData();
    for (const f of files) {
      formData.append("files", f);
    }

    const authHeaders = await this.getAuthHeaders();
    const res = await fetch(`${this.baseUrl}/projects/${encodeURIComponent(projectId)}/references`, {
      method: "POST",
      headers: authHeaders,
      body: formData
    });

    if (!res.ok) {
      let msg = "Failed to upload references";
      try {
        const data = await res.json();
        if (data.detail) msg = data.detail;
      } catch {}
      throw new Error(msg);
    }

    return await res.json();
  }

  async getJob(jobId: string): Promise<Job> {
    return this.request<Job>(`/jobs/${encodeURIComponent(jobId)}`);
  }

  async pollJob(
    jobId: string,
    onProgress?: (job: Job) => void,
    intervalMs: number = 1000,
    maxAttempts: number = 180
  ): Promise<Job> {
    for (let i = 0; i < maxAttempts; i++) {
      const job = await this.getJob(jobId);
      if (onProgress) onProgress(job);
      if (job.status === "done") {
        return job;
      }
      if (job.status === "error") {
        throw new Error(job.error || "Job processing failed.");
      }
      await new Promise((r) => setTimeout(r, intervalMs));
    }
    throw new Error("Job polling timed out.");
  }

  async getReferences(projectId: string): Promise<ReferenceSummary[]> {
    const data = await this.request<{ references: ReferenceSummary[] }>(
      `/projects/${encodeURIComponent(projectId)}/references`
    );
    return data.references || [];
  }

  async getReferenceDetail(projectId: string, refId: string): Promise<ReferenceDetail> {
    return this.request<ReferenceDetail>(
      `/projects/${encodeURIComponent(projectId)}/references/${encodeURIComponent(refId)}`
    );
  }

  async deleteReference(projectId: string, refId: string): Promise<boolean> {
    const data = await this.request<{ ok: boolean }>(
      `/projects/${encodeURIComponent(projectId)}/references/${encodeURIComponent(refId)}`,
      { method: "DELETE" }
    );
    return data.ok;
  }

  async getManuscript(projectId: string): Promise<Manuscript> {
    return this.request<Manuscript>(
      `/projects/${encodeURIComponent(projectId)}/manuscript`
    );
  }

  async saveManuscript(
    projectId: string,
    source: string,
    bib?: string,
    baseVersion?: number
  ): Promise<Manuscript> {
    return this.request<Manuscript>(
      `/projects/${encodeURIComponent(projectId)}/manuscript`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, bib, baseVersion })
      }
    );
  }

  async compileLatex(
    projectId: string,
    source?: string,
    bib?: string
  ): Promise<CompileResult> {
    return this.request<CompileResult>(
      `/projects/${encodeURIComponent(projectId)}/compile`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, bib })
      }
    );
  }

  async aiEdit(
    projectId: string,
    instruction: string,
    source: string,
    selection?: { from: number; to: number; text: string },
    compileLog?: string
  ): Promise<AiEditResponse> {
    return this.request<AiEditResponse>(
      `/projects/${encodeURIComponent(projectId)}/ai/edit`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction, source, selection, compileLog })
      }
    );
  }

  async generateReport(
    projectId: string,
    topic?: string,
    instructions?: string,
    referenceIds?: string[]
  ): Promise<Job> {
    return this.request<Job>(
      `/projects/${encodeURIComponent(projectId)}/ai/generate-report`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, instructions, referenceIds })
      }
    );
  }

  async aiChat(
    projectId: string,
    message: string,
    source?: string,
    selection?: { from: number; to: number; text: string }
  ): Promise<AiChatResponse> {
    return this.request<AiChatResponse>(
      `/projects/${encodeURIComponent(projectId)}/ai/chat`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, source, selection })
      }
    );
  }
}

export const projectApi = new ProjectApiService();

