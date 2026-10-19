"""
=============================================================================
ResearchSathi - Module 2: Multilingual Cross-Lingual Semantic & BM25 Retriever
=============================================================================

PURPOSE:
  Indexes academic manuscripts, performs section-aware chunking, generates
  dense multilingual vector embeddings, maintains a BM25 inverted index,
  and executes hybrid search (dense semantic + BM25 keyword) with reciprocal
  re-ranking to produce grounded academic citations ([1], [2]).

WHY PARAPHRASE-MULTILINGUAL-MINILM-L12-V2?
  - Pre-trained on 50+ languages (including English, French, German, Chinese, Spanish).
  - Encodes text into a 384-dimensional dense semantic vector space.
  - Aligns multilingual questions and document chunks so cross-lingual
    retrieval works out-of-the-box.
"""

import re
import torch
import numpy as np
from typing import List, Dict, Any, Optional
from sentence_transformers import SentenceTransformer, util
from rank_bm25 import BM25Okapi

# ---------------------------------------------------------------------------
# 1. CONFIGURATION & MODEL SELECTION
# ---------------------------------------------------------------------------
EMBEDDING_MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
FALLBACK_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"


# ---------------------------------------------------------------------------
# 2. DATA STRUCTURES (Matching Frontend Types)
# ---------------------------------------------------------------------------
class DocumentChunk:
    """Represents a single granular piece of academic text for vector and BM25 indexing."""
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


def tokenize_for_bm25(text: str) -> List[str]:
    """Simple alphanumeric tokenization with lowercasing for BM25 keyword indexing."""
    return [w.lower() for w in re.findall(r'\b[a-zA-Z0-9_-]+\b', text)]


# ---------------------------------------------------------------------------
# 3. HYBRID SEMANTIC & BM25 RETRIEVER ENGINE
# ---------------------------------------------------------------------------
class SemanticRetriever:
    """
    Maintains:
    1. Dense multilingual vector embeddings in GPU/CPU memory.
    2. BM25 Okapi inverted keyword index.
    Executes hybrid retrieval with score re-ranking.
    """

    def __init__(self, model_name: str = EMBEDDING_MODEL_NAME, device: str = None):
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
        self.bm25_index: Optional[BM25Okapi] = None
        self.tokenized_corpus: List[List[str]] = []
        print(f"[SemanticRetriever] Hybrid encoder ready on {self.device}.")

    def encode_text(self, text: str) -> np.ndarray:
        """Computes dense vector representation for arbitrary text (used by Conversation Memory)."""
        emb = self.model.encode(text, convert_to_numpy=True, show_progress_bar=False)
        return emb

    def index_paper(self, document_id: str, sections: List[Dict[str, Any]]) -> int:
        """
        Decomposes academic paper sections into search chunks,
        encodes them into dense vectors, and updates the BM25 inverted index.
        """
        new_chunks = []
        for sec in sections:
            label = sec.get("label", "GENERAL")
            page = sec.get("page", 1)
            content = sec.get("content", "")

            # If translated content exists, index it along with original
            if sec.get("translated_content"):
                content = content + "\n" + sec["translated_content"]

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
        self.embeddings = self.model.encode(
            texts_to_encode,
            convert_to_tensor=True,
            show_progress_bar=False,
            device=self.device
        )

        # Update BM25 inverted index
        self.tokenized_corpus = [tokenize_for_bm25(c.text) for c in self.chunks]
        self.bm25_index = BM25Okapi(self.tokenized_corpus)

        print(f"[SemanticRetriever] Hybrid index updated. Total active chunks: {len(self.chunks)}")
        return len(new_chunks)

    def retrieve(
        self,
        query: str,
        top_k: int = 3,
        document_id: Optional[str] = None
    ) -> List[Dict[str, Any]]:
        """Standard semantic retrieval (alias for hybrid_retrieve with balanced alpha)."""
        return self.hybrid_retrieve(query=query, top_k=top_k, document_id=document_id, alpha=0.65)

    def hybrid_retrieve(
        self,
        query: str,
        top_k: int = 3,
        document_id: Optional[str] = None,
        alpha: float = 0.65
    ) -> List[Dict[str, Any]]:
        """
        Executes hybrid search:
          FinalScore = alpha * DenseScore + (1 - alpha) * BM25Score
        Optionally filters by specific paper document_id or searches across all papers.
        """
        if self.embeddings is None or len(self.chunks) == 0:
            return []

        # 1. Compute Dense Cosine Similarity
        query_embedding = self.model.encode(
            query,
            convert_to_tensor=True,
            device=self.device
        )
        cos_scores = util.cos_sim(query_embedding, self.embeddings)[0].cpu().numpy()

        # 2. Compute BM25 Scores
        query_tokens = tokenize_for_bm25(query)
        if self.bm25_index and query_tokens:
            bm25_scores = np.array(self.bm25_index.get_scores(query_tokens))
            max_bm25 = np.max(bm25_scores) if len(bm25_scores) > 0 else 0
            if max_bm25 > 0:
                bm25_norm = bm25_scores / max_bm25
            else:
                bm25_norm = np.zeros_like(bm25_scores)
        else:
            bm25_norm = np.zeros_like(cos_scores)

        # 3. Combine scores with alpha weighting
        combined_scores = alpha * cos_scores + (1 - alpha) * bm25_norm

        # 4. Rank indices
        candidate_indices = np.argsort(combined_scores)[::-1]

        results = []
        rank = 1
        for idx in candidate_indices:
            chunk = self.chunks[idx]

            # Filter by document if requested
            if document_id and chunk.document_id != document_id and document_id != "all":
                continue

            citation = CitationResult(
                citation_id=rank,
                text=chunk.text,
                page=chunk.page_number,
                section=chunk.section_label,
                score=float(combined_scores[idx])
            )

            results.append({
                "citation": citation.to_dict(),
                "raw_text": chunk.text,
                "section": chunk.section_label,
                "page": chunk.page_number,
                "score": float(combined_scores[idx]),
                "dense_score": float(cos_scores[idx]),
                "bm25_score": float(bm25_norm[idx]),
                "document_id": chunk.document_id
            })

            rank += 1
            if len(results) >= top_k:
                break

        return results
