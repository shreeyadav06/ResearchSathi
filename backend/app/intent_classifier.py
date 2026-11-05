"""
=============================================================================
ResearchSathi - Module 6: SciCite Citation Intent Classifier
=============================================================================

PURPOSE:
  Classifies inserted citations into standardized scholarly intent categories:
  - 'Background'        : Literature review, historical grounding, problem definition
  - 'Method'            : Usage of an algorithm, architecture, loss function, or dataset
  - 'Result Comparison' : Benchmarking performance against empirical baselines

TAXONOMY:
  Based on the SciCite academic citation intent benchmark (Cohan et al., 2019).
"""

import re
from typing import Dict, Any

SCICITE_INTENTS = ["Background", "Method", "Result Comparison"]


class CitationIntentClassifier:
    """
    Classifies scholarly citation contexts into SciCite categories.
    """

    def __init__(self):
        # Academic cue lexicon for high-precision scholarly intent tagging
        self.method_cues = [
            "we adopt", "we train", "trained using", "following the approach",
            "we use", "we formulate", "loss function", "architecture", "optimizer",
            "hyperparameter", "dataset", "tokenizer", "pipeline", "implemented via",
            "infonce", "adamw", "quantization", "embedding"
        ]

        self.comparison_cues = [
            "outperforms", "exceeds", "compared to", "baseline", "higher than",
            "f1 score", "bleurt", "accuracy", "latency decreased", "degraded by",
            "evaluated against", "in contrast to", "consistent with findings of",
            "superior to", "achieves", "benchmark"
        ]

        self.background_cues = [
            "has emerged as", "introduced by", "prior work", "traditional",
            "first demonstrated", "survey", "review", "fundamental", "known that",
            "widely studied", "concept of", "literature suggests"
        ]

    def classify_intent(self, citation_sentence: str) -> Dict[str, Any]:
        """
        Predicts citation intent and assigns confidence probability.
        
        :param citation_sentence: The sentence in the draft containing the citation.
        :return: Dict with 'intent' (str), 'confidence' (float), and 'all_scores' (dict).
        """
        text_lower = citation_sentence.lower()

        method_score = sum(1 for cue in self.method_cues if cue in text_lower)
        comp_score = sum(1 for cue in self.comparison_cues if cue in text_lower)
        bg_score = sum(1 for cue in self.background_cues if cue in text_lower)

        total = method_score + comp_score + bg_score

        if total == 0:
            # Default scholarly prior: Background is the most common baseline citation
            return {
                "intent": "Background",
                "confidence": 0.65,
                "all_scores": {"Background": 0.65, "Method": 0.20, "Result Comparison": 0.15}
            }

        p_method = (method_score + 0.1) / (total + 0.3)
        p_comp = (comp_score + 0.1) / (total + 0.3)
        p_bg = (bg_score + 0.1) / (total + 0.3)

        scores = {
            "Method": round(p_method, 3),
            "Result Comparison": round(p_comp, 3),
            "Background": round(p_bg, 3)
        }

        top_intent = max(scores, key=lambda k: scores[k])

        return {
            "intent": top_intent,
            "confidence": scores[top_intent],
            "all_scores": scores
        }


if __name__ == "__main__":
    classifier = CitationIntentClassifier()
    sample1 = "We trained the dual-encoder using the InfoNCE contrastive objective [1]."
    sample2 = "Our model outperforms the baseline by 4.8 BLEURT points on the German test split [2]."
    sample3 = "Cross-lingual representation learning has emerged as a cornerstone for scholarly retrieval [3]."

    print(f"Sample 1: {classifier.classify_intent(sample1)}")
    print(f"Sample 2: {classifier.classify_intent(sample2)}")
    print(f"Sample 3: {classifier.classify_intent(sample3)}")
