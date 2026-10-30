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
from transformers import AutoTokenizer, AutoModelForSequenceClassification

# Standard NLI Label Mapping for Cross-Encoder / DeBERTa
NLI_LABELS = ["CONTRADICTION", "NEUTRAL", "ENTAILED"]
NLI_MODEL_ID = "cross-encoder/nli-deberta-v3-base"


class ClaimVerifier:
    """
    Evaluates draft claims against scientific literature evidence.
    """

    def __init__(self, model_name: str = NLI_MODEL_ID, device: Optional[str] = None):
        """Initializes the NLI cross-encoder on CUDA/CPU."""
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        print(f"[ClaimVerifier] Loading NLI model '{model_name}' on {self.device}...")

        try:
            self.tokenizer = AutoTokenizer.from_pretrained(model_name)
            self.model = AutoModelForSequenceClassification.from_pretrained(
                model_name,
                torch_dtype=torch.float16 if self.device == "cuda" else torch.float32
            ).to(self.device)
            self.model.eval()
            self.is_ready = True
            print(f"[ClaimVerifier] Cross-encoder ready on {self.device}.")
        except Exception as e:
            print(f"[ClaimVerifier] Remote load failed or offline ({e}). Activating heuristic NLI engine.")
            self.is_ready = False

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

        for p_item in premises:
            premise_text = p_item.get("text", "")
            if not premise_text.strip():
                continue

            if self.is_ready:
                # Pair premise and hypothesis into cross-encoder
                inputs = self.tokenizer(
                    premise_text,
                    hypothesis,
                    truncation=True,
                    max_length=512,
                    return_tensors="pt"
                ).to(self.device)

                with torch.no_grad():
                    logits = self.model(**inputs).logits
                    probs = torch.softmax(logits, dim=-1).cpu().numpy()[0]

                # DeBERTa NLI index order: 0: Contradiction, 1: Neutral, 2: Entailment
                p_contradiction = float(probs[0])
                p_neutral = float(probs[1])
                p_entailed = float(probs[2]) if len(probs) > 2 else float(1.0 - probs[0] - probs[1])

                top_idx = int(np.argmax(probs))
                status = NLI_LABELS[min(top_idx, len(NLI_LABELS) - 1)]
                confidence = float(probs[top_idx])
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
