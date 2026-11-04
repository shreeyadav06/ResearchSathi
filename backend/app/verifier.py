"""
=============================================================================
ResearchSathi - Module 5: Automated Claim & Citation Verifier (NLI)
=============================================================================

PURPOSE:
  Evaluates whether an academic claim written by a researcher in their draft
  is factually supported (Entailment), disputed (Contradiction), or unverified
  (Neutral) by the cited scientific paper literature.

THEORETICAL FOUNDATION:
  Natural Language Inference (NLI) formulated as Premise-Hypothesis pairing:
    - Premise (P)   : Granular text passage extracted from the cited academic paper.
    - Hypothesis (H): The sentence drafted by the researcher containing the citation.
    - Softmax(Classifier(P, H)) -> [P(Entailment), P(Neutral), P(Contradiction)]

MODELS:
  - 'cross-encoder/nli-deberta-v3-base' (or 'cross-encoder/nli-deberta-v3-large')
  - Optimized for NVIDIA RTX 4050 GPU via FP16 tensor acceleration.
"""

import torch
import numpy as np
from typing import List, Dict, Any, Optional
from transformers import AutoTokenizer, AutoModelForSequenceClassification  # noqa: F401
from app import model_runtime as mr

# Standard NLI Label Mapping for Cross-Encoder / DeBERTa
NLI_LABELS = ["CONTRADICTION", "NEUTRAL", "ENTAILED"]
NLI_MODEL_ID = "cross-encoder/nli-deberta-v3-base"


class ClaimVerifier:
    """
    Evaluates draft claims against scientific literature evidence.
    """

    def __init__(self, model_name: str = NLI_MODEL_ID, device: Optional[str] = None, quant: Optional[str] = None):
        """Initializes the NLI cross-encoder (FP16 on CUDA/MPS, dynamic INT8 on CPU)."""
        print(f"[ClaimVerifier] Loading NLI model '{model_name}'...")
        self.label_index = {"CONTRADICTION": 0, "NEUTRAL": 1, "ENTAILED": 2}
        try:
            self.tokenizer, self.model, self.device, self.quant = mr.load_sequence_classifier(
                model_name, name="nli_verifier", device=device, quant=quant
            )
            self.label_index = self._label_index_from_config(self.model.config)
            self.is_ready = True
            print(f"[ClaimVerifier] Cross-encoder ready on {self.device} ({self.quant}).")
        except Exception as e:
            self.device = device or "cpu"
            self.quant = "heuristic"
            print(f"[ClaimVerifier] Remote load failed or offline ({e}). Activating heuristic NLI engine.")
            self.is_ready = False

    @staticmethod
    def _label_index_from_config(config: Any) -> Dict[str, int]:
        """
        Reads the checkpoint's own id2label instead of assuming an order.
        cross-encoder/nli-deberta-v3-* ships {0: contradiction, 1: entailment, 2: neutral}.
        """
        mapping: Dict[str, int] = {}
        for idx, label in (getattr(config, "id2label", None) or {}).items():
            low = str(label).lower()
            if "contradict" in low:
                mapping["CONTRADICTION"] = int(idx)
            elif "entail" in low:
                mapping["ENTAILED"] = int(idx)
            elif "neutral" in low:
                mapping["NEUTRAL"] = int(idx)
        if len(mapping) == 3:
            return mapping
        return {"CONTRADICTION": 0, "NEUTRAL": 1, "ENTAILED": 2}

    def warmup(self) -> None:
        if self.is_ready:
            mr.warmup_classifier(self.tokenizer, self.model, self.device, "nli_verifier")

    def nli_probabilities(self, premises: List[str], hypothesis: str, batch_size: int = 16) -> np.ndarray:
        """Batched NLI forward pass -> array [N, 3] ordered (CONTRADICTION, NEUTRAL, ENTAILED)."""
        rows: List[np.ndarray] = []
        for i in range(0, len(premises), batch_size):
            chunk = premises[i:i + batch_size]
            enc = self.tokenizer(
                chunk, [hypothesis] * len(chunk),
                truncation=True, max_length=512, padding=True, return_tensors="pt"
            )
            enc = {k: v.to(self.device) for k, v in enc.items()}
            with torch.inference_mode():
                logits = self.model(**enc).logits.float()
            probs = torch.softmax(logits, dim=-1).cpu().numpy()
            order = [self.label_index["CONTRADICTION"], self.label_index["NEUTRAL"], self.label_index["ENTAILED"]]
            rows.append(probs[:, order])
        return np.concatenate(rows, axis=0) if rows else np.zeros((0, 3))

    def verify_claim(
        self,
        hypothesis: str,
        premises: List[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """
        Compares a drafted claim (hypothesis) against candidate premises from cited papers.

        :param hypothesis: The sentence written in the draft (e.g. "8-bit quantization reduces latency by 62%.")
        :param premises: List of candidate chunk dicts with 'text', 'page', 'section'
        :return: Dict containing:
            - 'status': 'ENTAILED' | 'CONTRADICTED' | 'NEUTRAL'
            - 'confidence': float (0.0 to 1.0)
            - 'best_premise': text of the most relevant citation chunk
            - 'source_page': int
            - 'source_section': str
            - 'all_scores': dict of probabilities
        """
        if not premises:
            return {
                "status": "NEUTRAL",
                "confidence": 0.50,
                "best_premise": "",
                "source_page": 1,
                "source_section": "UNKNOWN",
                "all_scores": {"ENTAILED": 0.2, "NEUTRAL": 0.6, "CONTRADICTION": 0.2}
            }

        best_score = -1.0
        best_status = "NEUTRAL"
        best_premise_data = premises[0]
        best_probabilities = {"ENTAILED": 0.33, "NEUTRAL": 0.34, "CONTRADICTION": 0.33}

        valid = [p for p in premises if p.get("text", "").strip()]
        model_probs = self.nli_probabilities([p["text"] for p in valid], hypothesis) if (self.is_ready and valid) else None

        for row_idx, p_item in enumerate(valid):
            premise_text = p_item.get("text", "")

            if model_probs is not None:
                p_contradiction, p_neutral, p_entailed = (float(x) for x in model_probs[row_idx])
                top_idx = int(np.argmax(model_probs[row_idx]))
                status = NLI_LABELS[top_idx]
                confidence = float(model_probs[row_idx][top_idx])
            else:
                # Heuristic semantic overlap matching (offline fallback)
                h_words = set(hypothesis.lower().split())
                p_words = set(premise_text.lower().split())
                overlap = len(h_words.intersection(p_words)) / max(1, len(h_words))

                if "not" in hypothesis.lower() and "not" not in premise_text.lower():
                    status = "CONTRADICTED"
                    confidence = 0.86
                elif overlap > 0.40:
                    status = "ENTAILED"
                    confidence = min(0.96, 0.65 + overlap * 0.35)
                else:
                    status = "NEUTRAL"
                    confidence = 0.70

                p_entailed = confidence if status == "ENTAILED" else 0.15
                p_contradiction = confidence if status == "CONTRADICTED" else 0.10
                p_neutral = 1.0 - p_entailed - p_contradiction

            # Keep the premise that offers the highest evidential conviction
            if confidence > best_score:
                best_score = confidence
                best_status = status
                best_premise_data = p_item
                best_probabilities = {
                    "ENTAILED": round(p_entailed, 4),
                    "NEUTRAL": round(p_neutral, 4),
                    "CONTRADICTION": round(p_contradiction, 4)
                }

        return {
            "status": best_status,
            "confidence": round(best_score, 4),
            "best_premise": best_premise_data.get("text", ""),
            "source_page": best_premise_data.get("page", 1),
            "source_section": best_premise_data.get("section", "Section"),
            "all_scores": best_probabilities
        }


# ---------------------------------------------------------------------------
# VERIFICATION SUITE
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    print("--- Testing ClaimVerifier ---")
    verifier = ClaimVerifier()

    test_premises = [
        {
            "text": "When compressing the dense model from 32-bit floating point to 8-bit integer (INT8), cross-lingual retrieval accuracy degraded by less than 0.7% while inference latency decreased by 62.4%.",
            "page": 6,
            "section": "7. ABLATION STUDY"
        }
    ]

    # Test Claim 1: Direct Entailment
    claim_entailed = "Dynamic 8-bit quantization reduces inference latency by over 60% with negligible loss in accuracy."
    res1 = verifier.verify_claim(claim_entailed, test_premises)
    print(f"\n[Claim 1]: \"{claim_entailed}\"")
    print(f"--> Status: {res1['status']} (Confidence: {res1['confidence']:.2%})")
    print(f"--> Evidence: Page {res1['source_page']} ({res1['source_section']})")

    # Test Claim 2: Direct Contradiction
    claim_contradicted = "Quantizing models to 8-bit integers increases latency and degrades retrieval accuracy by 40%."
    res2 = verifier.verify_claim(claim_contradicted, test_premises)
    print(f"\n[Claim 2]: \"{claim_contradicted}\"")
    print(f"--> Status: {res2['status']} (Confidence: {res2['confidence']:.2%})")
