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

import os
import re
import threading
import unicodedata
import torch
import numpy as np
from typing import List, Dict, Any, Optional
from sentence_transformers import SentenceTransformer, util
from rank_bm25 import BM25Okapi
from app import model_runtime as mr
from app.core.cache import embedding_cache, compute_sha256
from app.core.config import get_settings

# ---------------------------------------------------------------------------
# 1. CONFIGURATION & MODEL SELECTION
# ---------------------------------------------------------------------------
EMBEDDING_MODEL_NAME = (
    os.getenv("EMBEDDING_MODEL_ID")
    or get_settings().EMBEDDING_MODEL_ID
    or "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
)
FALLBACK_MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
# Optional second-stage relevance cross-encoder (enable with RS_RERANKER=1)
RERANKER_MODEL_NAME = "cross-encoder/ms-marco-MiniLM-L-6-v2"
ENCODE_BATCH_SIZE = 64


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
        text: str,
        paper_title: str = "",
        authors: str = "",
        year: int = 2026,
        doi: str = "",
        language: str = "EN",
        orientation: str = "portrait",
        source_line_id: Optional[str] = None,
        char_start: Optional[int] = None,
        char_end: Optional[int] = None,
        bbox: Optional[List[float]] = None,
        section_source: str = "heading",
        section_confidence: float = 1.0,
    ):
        self.chunk_id = chunk_id
        self.document_id = document_id
        self.section_label = section_label
        self.section_source = section_source
        self.section_confidence = section_confidence
        self.page_number = page_number
        self.text = text
        self.paper_title = paper_title
        self.authors = authors
        self.year = year
        self.doi = doi
        self.language = language
        self.orientation = orientation
        self.source_line_id = source_line_id
        self.char_start = char_start
        self.char_end = char_end
        self.bbox = bbox


class CitationResult:
    """Represents a retrieved scholarly citation matching the frontend Citation type."""
    def __init__(
        self,
        citation_id: int,
        text: str,
        page: int,
        section: str,
        score: float,
        document_id: str = "",
        paper_title: str = "",
        authors: str = "",
        year: int = 2026,
        doi: str = "",
        language: str = "EN",
        orientation: str = "portrait",
        source_line_id: Optional[str] = None,
        char_start: Optional[int] = None,
        char_end: Optional[int] = None,
        bbox: Optional[List[float]] = None,
        nli_status: Optional[str] = None,
        nli_confidence: Optional[float] = None,
        section_source: Optional[str] = None,
        section_confidence: Optional[float] = None,
    ):
        self.id = citation_id
        self.text = text
        self.page = page
        self.section = section
        self.section_source = section_source
        self.section_confidence = section_confidence
        self.score = score
        self.document_id = document_id
        self.paper_title = paper_title
        self.authors = authors
        self.year = year
        self.doi = doi
        self.language = language
        self.orientation = orientation
        self.source_line_id = source_line_id
        self.char_start = char_start
        self.char_end = char_end
        self.bbox = bbox
        self.nli_status = nli_status
        self.nli_confidence = nli_confidence

    def to_dict(self) -> Dict[str, Any]:
        prefix = f"{self.paper_title} — " if self.paper_title else ""
        d = {
            "id": self.id,
            "text": f"{prefix}Section {self.section} (Page {self.page}): {self.text[:90]}...",
            "page": self.page,
            "section": self.section,
            "score": round(self.score, 4),
            "documentId": self.document_id,
            "paperTitle": self.paper_title,
            "authors": self.authors,
            "year": self.year,
            "doi": self.doi,
            "language": self.language,
            "orientation": self.orientation,
            "source_line_id": self.source_line_id,
            "char_start": self.char_start,
            "char_end": self.char_end,
            "bbox": self.bbox
        }
        if self.section_source:
            d["section_source"] = self.section_source
        if self.section_confidence is not None:
            d["section_confidence"] = round(float(self.section_confidence), 4)
        if self.nli_status:
            d["nli_status"] = self.nli_status
        if self.nli_confidence is not None:
            d["nli_confidence"] = round(self.nli_confidence, 4)
        return d


def infer_query_section_intent(query: str) -> Optional[str]:
    """Maps question intent cues to one of the 6 canonical IMRaD section classes."""
    q = (query or "").lower()
    if not q:
        return None
    if re.search(r"\b(limitation|future work|weakness|drawback|shortcoming|threat|caveat|limitaci[oó]n|einschr[aä]nkung)\b|局限", q):
        return "LIMITATIONS"
    if re.search(r"\b(method|methodology|approach|architecture|algorithm|model|dataset|setup|implement|how did they|how was|m[eé]thode|metodolog[ií]a)\b|方法", q):
        return "METHODOLOGY"
    if re.search(r"\b(result|accuracy|f1|score|benchmark|performance|ablation|finding|evaluation|outperform|resultado|r[eé]sultat|ergebnis)\b|结果", q):
        return "RESULTS"
    if re.search(r"\b(discussion|conclusion|conclude|implication|takeaway|interpret|discusi[oó]n|diskussion)\b|结论|讨论", q):
        return "DISCUSSION"
    if re.search(r"\b(abstract|overview|summarize the paper|summary of the paper|resumen)\b|摘要", q):
        return "ABSTRACT"
    if re.search(r"\b(introduction|motivation|background|related work|problem statement|why did)\b|引言", q):
        return "INTRODUCTION"
    return None


def tokenize_for_bm25(text: str) -> List[str]:
    """
    Multilingual BM25 tokenizer:
    - Normalizes text with NFC (preserving math symbols, super/subscripts).
    - Extracts alphanumeric words including accented Latin (e.g. café, español, Über) and Greek letters (e.g. α, β, θ).
    - Extracts CJK characters as unigrams and consecutive overlapping bigrams for fine-grained character-level indexing.
    """
    if not text:
        return []
    text = unicodedata.normalize('NFC', text)
    tokens: List[str] = []
    
    # Extract standard unicode words (Latin accented, Greek, alphanumeric, underscore)
    words = re.findall(r'[a-zA-Z0-9_\u00C0-\u024F\u0370-\u03FF]+', text.lower())
    tokens.extend(words)
    
    # Extract CJK ideographs & Kana (\u4E00-\u9FFF, \u3040-\u30FF)
    cjk_seqs = re.findall(r'[\u4e00-\u9fff\u3040-\u30ff]+', text)
    for seq in cjk_seqs:
        for i in range(len(seq)):
            tokens.append(seq[i])
            if i + 1 < len(seq):
                tokens.append(seq[i:i+2])
                
    return tokens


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

    def __init__(self, model_name: str = EMBEDDING_MODEL_NAME, device: Optional[str] = None, quant: Optional[str] = None):
        print(f"[SemanticRetriever] Loading sentence encoder '{model_name}'...")
        self.model, self.device, self.quant = mr.load_sentence_encoder(
            model_name, name="embedder", device=device, quant=quant, fallback_id=FALLBACK_MODEL_NAME
        )

        # Optional cross-encoder reranker over the fused top-N candidates
        self.reranker = None
        if os.getenv("RS_RERANKER", "0") == "1":
            try:
                self.reranker, _, _ = mr.load_cross_encoder_reranker(RERANKER_MODEL_NAME, name="reranker", device=device, quant=quant)
            except Exception as e:
                print(f"[SemanticRetriever] Reranker unavailable ({e}); continuing with fused scores.")

        # In-memory corpus index (protected by re-entrant lock for atomic snapshots & updates)
        self._lock = threading.RLock()
        self.chunks: List[DocumentChunk] = []
        self.embeddings: Optional[torch.Tensor] = None
        self.bm25_index: Optional[BM25Okapi] = None
        self.tokenized_corpus: List[List[str]] = []
        print(f"[SemanticRetriever] Hybrid encoder ready on {self.device} ({self.quant}).")

    def warmup(self) -> None:
        mr.warmup_encoder(self.model, "embedder")

    def clear(self):
        """Clears all indexed document chunks, embeddings, and BM25 index."""
        with self._lock:
            self.chunks = []
            self.embeddings = None
            self.bm25_index = None
            self.tokenized_corpus = []
        print("[SemanticRetriever] Index cleared.")

    def remove_paper(self, document_id: str) -> int:
        """Removes all chunks and embeddings associated with document_id atomically."""
        with self._lock:
            keep_indices = [i for i, c in enumerate(self.chunks) if c.document_id != document_id]
            removed = len(self.chunks) - len(keep_indices)
            if removed == 0:
                return 0
            if not keep_indices:
                self.chunks = []
                self.embeddings = None
                self.bm25_index = None
                self.tokenized_corpus = []
                return removed

            self.chunks = [self.chunks[i] for i in keep_indices]
            self.tokenized_corpus = (
                [self.tokenized_corpus[i] for i in keep_indices]
                if len(self.tokenized_corpus) == removed + len(keep_indices)
                else [tokenize_for_bm25(c.text) for c in self.chunks]
            )
            if self.embeddings is not None and self.embeddings.shape[0] == removed + len(keep_indices):
                idx_tensor = torch.as_tensor(keep_indices, dtype=torch.long, device=self.embeddings.device)
                self.embeddings = self.embeddings.index_select(0, idx_tensor)
            else:
                self.embeddings = None
            self.bm25_index = BM25Okapi(self.tokenized_corpus) if self.tokenized_corpus else None
            return removed

    def encode_text(self, text: str) -> np.ndarray:
        """Computes dense vector representation for arbitrary text with deterministic caching."""
        key = compute_sha256(text)
        cached = embedding_cache.get(key)
        if cached is not None:
            return np.array(cached, dtype=np.float32)
        emb = self.model.encode(text, convert_to_numpy=True, normalize_embeddings=True, show_progress_bar=False)
        embedding_cache.set(key, emb.tolist())
        return emb

    def index_paper(
        self,
        document_id: str,
        sections: List[Dict[str, Any]],
        paper_metadata: Optional[Dict[str, Any]] = None
    ) -> int:
        """
        Decomposes academic paper sections into search chunks,
        encodes them into dense vectors, and updates the BM25 inverted index.
        Replaces any previously indexed chunks for document_id to prevent duplication.
        """
        meta = paper_metadata or {}
        paper_title = meta.get("title", "")
        authors = meta.get("author", meta.get("authors", "Scholarly Author"))
        year = meta.get("year", 2026)
        doi = meta.get("doi", "")
        langs = meta.get("languages", ["EN"])
        language = " / ".join(langs) if isinstance(langs, list) and langs else str(langs or "EN")
        doc_orientation = meta.get("orientation", "portrait")

        new_chunks: List[DocumentChunk] = []
        for sec in sections:
            label = sec.get("section_class") or sec.get("label") or sec.get("title") or "GENERAL"
            sec_source = str(sec.get("section_source") or "heading")
            sec_conf = float(sec.get("section_confidence") if sec.get("section_confidence") is not None else 1.0)
            page = sec.get("page", 1)
            sec_orientation = sec.get("orientation") or doc_orientation
            content = sec.get("content", "")

            # If translated content exists, index it along with original for cross-lingual alignment
            if sec.get("translated_content") and sec["translated_content"] != content:
                content = content + "\n" + sec["translated_content"]

            paragraphs = [p.strip() for p in content.split("\n") if p.strip()]
            if not paragraphs and content.strip():
                paragraphs = [content.strip()]

            sec_line_id = sec.get("source_line_id")
            sec_char_start = sec.get("char_start")
            sec_char_end = sec.get("char_end")
            sec_bbox = sec.get("bbox")
            running_offset = 0

            for idx, para in enumerate(paragraphs):
                p_start = (sec_char_start or 0) + running_offset
                p_end = p_start + len(para)
                running_offset += len(para) + 1
                chunk = DocumentChunk(
                    chunk_id=f"{document_id}_{label}_{idx}",
                    document_id=document_id,
                    section_label=label,
                    page_number=page,
                    text=para,
                    paper_title=paper_title,
                    authors=authors,
                    year=year,
                    doi=doi,
                    language=sec.get("source_language", language).upper(),
                    orientation=sec_orientation,
                    source_line_id=sec_line_id or f"p{page}-L{idx*4+1}-L{idx*4+4}",
                    char_start=p_start,
                    char_end=p_end,
                    bbox=sec_bbox or [72.0, 72.0, 540.0, 720.0],
                    section_source=sec_source,
                    section_confidence=sec_conf,
                )
                new_chunks.append(chunk)

        # Encode only new chunks outside the lock so concurrent reads aren't blocked and we avoid O(N^2) re-encoding
        new_emb: Optional[torch.Tensor] = None
        if new_chunks:
            new_emb = self.model.encode(
                [c.text for c in new_chunks],
                batch_size=ENCODE_BATCH_SIZE,
                convert_to_tensor=True,
                normalize_embeddings=True,
                show_progress_bar=False,
            )
        new_tokens = [tokenize_for_bm25(c.text) for c in new_chunks]

        with self._lock:
            prev_n = len(self.chunks)
            keep_indices = [i for i, c in enumerate(self.chunks) if c.document_id != document_id]
            retained_chunks = [self.chunks[i] for i in keep_indices]
            retained_tokens = (
                [self.tokenized_corpus[i] for i in keep_indices]
                if len(self.tokenized_corpus) == prev_n
                else [tokenize_for_bm25(c.text) for c in retained_chunks]
            )

            retained_emb: Optional[torch.Tensor] = None
            if retained_chunks and self.embeddings is not None and self.embeddings.shape[0] == prev_n:
                if len(keep_indices) == prev_n:
                    retained_emb = self.embeddings
                else:
                    idx_tensor = torch.as_tensor(keep_indices, dtype=torch.long, device=self.embeddings.device)
                    retained_emb = self.embeddings.index_select(0, idx_tensor)
            elif retained_chunks:
                retained_emb = self.model.encode(
                    [c.text for c in retained_chunks],
                    batch_size=ENCODE_BATCH_SIZE,
                    convert_to_tensor=True,
                    normalize_embeddings=True,
                    show_progress_bar=False,
                )

            self.chunks = retained_chunks + new_chunks
            self.tokenized_corpus = retained_tokens + new_tokens

            if not self.chunks:
                self.embeddings = None
                self.bm25_index = None
                return 0

            if retained_emb is not None and new_emb is not None:
                self.embeddings = torch.cat([retained_emb, new_emb.to(retained_emb.device)], dim=0)
            elif new_emb is not None:
                self.embeddings = new_emb
            else:
                self.embeddings = retained_emb

            self.bm25_index = BM25Okapi(self.tokenized_corpus)

        print(f"[SemanticRetriever] Hybrid index updated incrementally. Total active chunks: {len(self.chunks)}")
        return len(new_chunks)

    def retrieve(
        self,
        query: str,
        top_k: int = 3,
        document_id: Optional[str] = None,
        exclude_document_id: Optional[str] = None,
        section_filter: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Standard semantic retrieval (alias for hybrid_retrieve with balanced alpha)."""
        return self.hybrid_retrieve(
            query=query,
            top_k=top_k,
            document_id=document_id,
            exclude_document_id=exclude_document_id,
            alpha=0.65,
            section_filter=section_filter,
        )

    def get_corpus_stats(self) -> Dict[str, Any]:
        """Returns thread-safe indexed chunk, document, section, and language counts."""
        with self._lock:
            chunks_snap = list(self.chunks)
            has_dense = self.embeddings is not None
            has_bm25 = self.bm25_index is not None
        doc_ids = set()
        sections: Dict[str, int] = {}
        languages: Dict[str, int] = {}
        for ch in chunks_snap:
            if ch.document_id:
                doc_ids.add(ch.document_id)
            sec = str(ch.section_label or "UNCLASSIFIED").upper()
            sections[sec] = sections.get(sec, 0) + 1
            lang = str(ch.language or "EN").upper()
            languages[lang] = languages.get(lang, 0) + 1
        return {
            "total_chunks": len(chunks_snap),
            "unique_documents": len(doc_ids),
            "sections": sections,
            "languages": languages,
            "has_dense_embeddings": has_dense,
            "has_bm25_index": has_bm25,
        }

    def hybrid_retrieve(
        self,
        query: str,
        top_k: int = 3,
        document_id: Optional[str] = None,
        exclude_document_id: Optional[str] = None,
        alpha: float = 0.65,
        document_ids: Optional[List[str]] = None,
        section_filter: Optional[str] = None,
        boost_section_intent: bool = True,
    ) -> List[Dict[str, Any]]:
        """
        Executes section-aware hybrid search:
          FinalScore = alpha * DenseScore + (1 - alpha) * BM25Score + SectionIntentBoost
        Supports optional section_filter (e.g. 'METHODOLOGY') and question-intent boosting.
        """
        if not (query or "").strip():
            return []
        with self._lock:
            chunks_snap = list(self.chunks)
            embeddings_snap = self.embeddings
            bm25_snap = self.bm25_index

        if embeddings_snap is None or len(chunks_snap) == 0:
            return []

        # 1. Compute Dense Cosine Similarity
        query_embedding = self.model.encode(
            query,
            convert_to_tensor=True,
            normalize_embeddings=True,
            show_progress_bar=False,
        )
        cos_scores = util.cos_sim(query_embedding.to(embeddings_snap.device), embeddings_snap)[0].float().cpu().numpy()

        # 2. Compute BM25 Scores
        query_tokens = tokenize_for_bm25(query)
        if bm25_snap and query_tokens:
            bm25_scores = np.array(bm25_snap.get_scores(query_tokens))
            max_bm25 = np.max(bm25_scores) if len(bm25_scores) > 0 else 0
            if max_bm25 > 0:
                bm25_norm = bm25_scores / max_bm25
            else:
                bm25_norm = np.zeros_like(bm25_scores)
        else:
            bm25_norm = np.zeros_like(cos_scores)

        # 3. Combine scores with alpha weighting + optional section-intent boost (+0.12)
        combined_scores = alpha * cos_scores + (1 - alpha) * bm25_norm
        intent_section = infer_query_section_intent(query) if boost_section_intent else None
        if intent_section:
            for c_idx, ch in enumerate(chunks_snap):
                ch_sec = str(ch.section_label or "").upper()
                if intent_section in ch_sec or ch_sec == intent_section:
                    combined_scores[c_idx] += 0.12

        # 4. Rank indices
        candidate_indices = np.argsort(combined_scores)[::-1]
        norm_section_filter = section_filter.strip().upper() if section_filter else None

        results: List[Dict[str, Any]] = []
        rank = 1
        pool_size = max(top_k * 4, 12) if self.reranker is not None else top_k
        for idx in candidate_indices:
            chunk = chunks_snap[idx]

            # Filter out excluded document (e.g., excluding doc-draft when citing reference papers)
            if exclude_document_id and chunk.document_id == exclude_document_id:
                continue

            # Filter by document if requested
            if document_id and chunk.document_id != document_id and document_id != "all":
                continue

            # Restrict to an explicit set of papers (e.g. the active project's references)
            if document_ids is not None and chunk.document_id not in document_ids:
                continue

            # Optional IMRaD section filter
            if norm_section_filter and norm_section_filter != "ALL":
                ch_sec = str(chunk.section_label or "").upper()
                if norm_section_filter not in ch_sec and ch_sec != norm_section_filter:
                    continue

            chunk_src = getattr(chunk, "section_source", "heading")
            chunk_conf = getattr(chunk, "section_confidence", 1.0)
            citation = CitationResult(
                citation_id=rank,
                text=chunk.text,
                page=chunk.page_number,
                section=chunk.section_label,
                score=float(combined_scores[idx]),
                document_id=chunk.document_id,
                paper_title=chunk.paper_title,
                authors=chunk.authors,
                year=chunk.year,
                doi=chunk.doi,
                language=chunk.language,
                orientation=getattr(chunk, "orientation", "portrait"),
                source_line_id=chunk.source_line_id,
                char_start=chunk.char_start,
                char_end=chunk.char_end,
                bbox=chunk.bbox,
                section_source=chunk_src,
                section_confidence=chunk_conf,
            )

            results.append({
                "citation": citation.to_dict(),
                "raw_text": chunk.text,
                "section": chunk.section_label,
                "section_source": chunk_src,
                "section_confidence": chunk_conf,
                "page": chunk.page_number,
                "score": float(combined_scores[idx]),
                "dense_score": float(cos_scores[idx]),
                "bm25_score": float(bm25_norm[idx]),
                "document_id": chunk.document_id,
                "paper_title": chunk.paper_title,
                "authors": chunk.authors,
                "year": chunk.year,
                "doi": chunk.doi,
                "language": chunk.language,
                "orientation": getattr(chunk, "orientation", "portrait"),
                "source_line_id": chunk.source_line_id,
                "char_start": chunk.char_start,
                "char_end": chunk.char_end,
                "bbox": chunk.bbox
            })

            rank += 1
            if len(results) >= pool_size:
                break

        if self.reranker is not None and len(results) > 1:
            try:
                pairs = [(query, str(r.get("raw_text", ""))[:1200]) for r in results]
                scores = self.reranker.predict(pairs, batch_size=ENCODE_BATCH_SIZE, show_progress_bar=False)
                for r, sc in zip(results, scores):
                    r["rerank_score"] = float(sc)
                results.sort(key=lambda r: float(r.get("rerank_score", 0.0)), reverse=True)
            except Exception as e:
                print(f"[SemanticRetriever] Rerank skipped: {e}")

        return results[:top_k]
