"""
=============================================================================
ResearchSathi - Module 2: Multilingual Cross-Lingual Semantic Retriever
=============================================================================

PURPOSE:
  Indexes academic manuscripts, performs section-aware chunking, generates
  dense multilingual vector embeddings, and executes top-k semantic search
  to provide grounded citations ([1], [2]) for the research assistant.

WHY PARAPHRASE-MULTILINGUAL-MINILM-L12-V2?
  - Pre-trained on 50+ languages (including English, French, German, Chinese, Spanish).
  - Encodes text into a 384-dimensional dense semantic vector space.
  - Aligns multilingual questions and document chunks so that, for example,
    a query in French ("Quels sont les résultats empiriques?") accurately retrieves
    relevant paragraphs whether written in English, German, or Chinese!

HARDWARE ACCELERATION:
  Loads embeddings onto the NVIDIA RTX 4050 GPU for ultra-low latency vector encoding.
"""

import torch
import numpy as np
from typing import List, Dict, Any, Optional
from sentence_transformers import SentenceTransformer, util

# ---------------------------------------------------------------------------
# 1. CONFIGURATION & MODEL SELECTION
# ---------------------------------------------------------------------------
# Multilingual embedding model supporting EN, FR, DE, ZH, ES and 45+ other languages.
EMBEDDING_MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
FALLBACK_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"


# ---------------------------------------------------------------------------
# 2. DATA STRUCTURES (Matching Frontend Types)
# ---------------------------------------------------------------------------
class DocumentChunk:
    """Represents a single granular piece of academic text for vector indexing."""
    def __init__(
        self,
        chunk_id: str,
        document_id: str,
        section_label: str,
        page_number: int,
        text: str
    ):
        self.chunk_id = chunk_id
        self.document_id = document_id
        self.section_label = section_label
        self.page_number = page_number
        self.text = text


class CitationResult:
    """Represents a retrieved scholarly citation matching the frontend Citation type."""
    def __init__(self, citation_id: int, text: str, page: int, section: str, score: float):
        self.id = citation_id
        self.text = text
        self.page = page
        self.section = section
        self.score = score

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "text": f"Section {self.section} (Page {self.page}): {self.text[:90]}...",
            "page": self.page,
            "section": self.section,
            "score": round(self.score, 4)
        }


# ---------------------------------------------------------------------------
# 3. MULTILINGUAL RETRIEVER ENGINE
# ---------------------------------------------------------------------------
class SemanticRetriever:
    """
    Maintains a vector index of academic paper chunks in GPU memory.
    Executes cross-lingual semantic search using Cosine Similarity.
    """

    def __init__(self, model_name: str = EMBEDDING_MODEL_NAME, device: str = None):
        """Initializes the multilingual dense sentence encoder on CUDA/CPU."""
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        print(f"[SemanticRetriever] Loading sentence encoder '{model_name}' on {self.device}...")
        
        try:
            self.model = SentenceTransformer(model_name, device=self.device)
        except Exception as e:
            print(f"[SemanticRetriever] Primary model load failed ({e}), falling back to '{FALLBACK_MODEL_NAME}'...")
            self.model = SentenceTransformer(FALLBACK_MODEL_NAME, device=self.device)

        # In-memory corpus index
        self.chunks: List[DocumentChunk] = []
        self.embeddings: Optional[torch.Tensor] = None
        print(f"[SemanticRetriever] Encoder ready on {self.device}.")

    def index_paper(self, document_id: str, sections: List[Dict[str, Any]]) -> int:
        """
        Takes raw academic paper sections, decomposes them into search chunks,
        and encodes them into normalized dense embeddings on GPU.

        :param document_id: Unique paper ID (e.g. 'doc-101')
        :param sections: List of section dicts with 'label', 'page', 'content'
        :return: Count of newly indexed chunks
        """
        new_chunks = []
        for sec in sections:
            label = sec.get("label", "GENERAL")
            page = sec.get("page", 1)
            content = sec.get("content", "")

            # Split large sections by paragraph or sentences to preserve granular citations
            paragraphs = [p.strip() for p in content.split("\n") if p.strip()]
            if not paragraphs:
                paragraphs = [content]

            for idx, para in enumerate(paragraphs):
                chunk = DocumentChunk(
                    chunk_id=f"{document_id}_{label}_{idx}",
                    document_id=document_id,
                    section_label=label,
                    page_number=page,
                    text=para
                )
                new_chunks.append(chunk)

        self.chunks.extend(new_chunks)

        # Encode all chunk texts into dense vectors [N, 384]
        texts_to_encode = [c.text for c in self.chunks]
        print(f"[SemanticRetriever] Encoding {len(texts_to_encode)} chunks on {self.device}...")
        
        self.embeddings = self.model.encode(
            texts_to_encode,
            convert_to_tensor=True,
            show_progress_bar=False,
            device=self.device
        )
        print(f"[SemanticRetriever] Index updated. Total active chunks: {len(self.chunks)}")
        return len(new_chunks)

    def retrieve(self, query: str, top_k: int = 3) -> List[Dict[str, Any]]:
        """
        Performs cross-lingual semantic retrieval for a user question.

        Algorithm:
          1. Encode query into 384-dimensional vector `q`.
          2. Compute Cosine Similarity between `q` and every chunk embedding `C_i`:
             CosineSimilarity(q, C_i) = (q · C_i) / (||q|| * ||C_i||)
          3. Rank chunks in descending order and select top_k.
          4. Format as citation objects [1], [2] with page numbers.

        :param query: Natural language user question in any supported language.
        :param top_k: Number of most relevant citation chunks to retrieve.
        :return: List of top matching chunks with similarity scores.
        """
        if self.embeddings is None or len(self.chunks) == 0:
            return []

        # 1. Encode user query into embedding vector
        query_embedding = self.model.encode(
            query,
            convert_to_tensor=True,
            device=self.device
        )

        # 2. Compute Cosine Similarity scores
        cos_scores = util.cos_sim(query_embedding, self.embeddings)[0]

        # 3. Get top-k indices
        top_results = torch.topk(cos_scores, k=min(top_k, len(self.chunks)))

        results = []
        for rank, (score, idx) in enumerate(zip(top_results.values, top_results.indices)):
            chunk = self.chunks[idx.item()]
            citation = CitationResult(
                citation_id=rank + 1,
                text=chunk.text,
                page=chunk.page_number,
                section=chunk.section_label,
                score=score.item()
            )
            results.append({
                "citation": citation.to_dict(),
                "raw_text": chunk.text,
                "section": chunk.section_label,
                "page": chunk.page_number,
                "score": float(score.item())
            })

        return results


# ---------------------------------------------------------------------------
# 4. VERIFICATION SCRIPT
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    print("--- Initializing SemanticRetriever Test ---")
    retriever = SemanticRetriever()

    # Sample paper matching doc-101 in frontend mockData
    sample_paper_sections = [
        {
            "label": "1. INTRODUCTION",
            "page": 1,
            "content": "Traditional translation pipelines introduce semantic drift and lexical distortion, particularly when handling specialized academic jargon and mathematical formulation."
        },
        {
            "label": "2. METHODOLOGY & ALIGNMENT",
            "page": 2,
            "content": "We evaluated cross-lingual token alignment across 4.2 million peer-reviewed conference proceedings. Sentence embeddings are calibrated using multi-task bidirectional contrastive loss with InfoNCE formulation."
        },
        {
            "label": "5. RESULTS & TRANSFERABILITY",
            "page": 4,
            "content": "Across 14 evaluation tasks including multi-lingual document summarization, the multilingual encoder exceeded monolingual baselines by 4.8 BLEURT points. Zero-shot transfer to German literature yielded an F1 score of 87.2%."
        },
        {
            "label": "7. ABLATION & QUANTIZATION",
            "page": 6,
            "content": "When compressing the dense model from 32-bit floating point to 8-bit integer (INT8), cross-lingual retrieval accuracy degraded by less than 0.7% while inference latency decreased by 62.4%."
        }
    ]

    retriever.index_paper("doc-101", sample_paper_sections)

    # Cross-lingual test query in French: "Quel est l'impact de la quantification 8-bit sur la latence?"
    # (Translation: What is the impact of 8-bit quantization on latency?)
    query_fr = "Quel est l'impact de la quantification 8-bit sur la latence?"
    print(f"\n[Cross-Lingual Test Query in French]: '{query_fr}'")
    hits = retriever.retrieve(query_fr, top_k=2)

    for h in hits:
        cit = h["citation"]
        print(f"[{cit['id']}] Score: {cit['score']:.4f} | Section: {cit['section']} (Page {cit['page']})")
        print(f"    Excerpt: {h['raw_text']}")
