"""
=============================================================================
ResearchSathi - Module 1: XLM-RoBERTa Multilingual Academic Section Classifier
=============================================================================

PURPOSE:
  Categorizes raw manuscript text paragraphs into standardized scholarly sections:
  - ABSTRACT
  - INTRODUCTION
  - METHODOLOGY
  - RESULTS
  - DISCUSSION
  - LIMITATIONS

WHY XLM-RoBERTa?
  XLM-RoBERTa (Cross-lingual Language Model - RoBERTa) is pre-trained on 2.5TB
  of filtered CommonCrawl data in 100 languages. Its shared multilingual subword
  vocabulary (250,000 Byte-Pair Encoding merges) allows cross-lingual transfer:
  training on English/German/French/Chinese/Spanish text allows the model to map
  scientific jargon across languages into a unified topological space.

HARDWARE ACCELERATION:
  Configured for NVIDIA RTX 4050 Laptop GPU with FP16 (Half-Precision) enabled
  via PyTorch CUDA and Hugging Face Trainer.
"""

import os
import re
import torch
import numpy as np
from pathlib import Path
from typing import Dict, List, Any, Optional, Tuple
from datasets import Dataset
from transformers import (
    AutoTokenizer,
    AutoModelForSequenceClassification,
    Trainer,
    TrainingArguments
)
from app import model_runtime as mr
from app.section_fusion import (
    apply_linear_fusion,
    extract_paper_fusion_features,
    load_fusion_bundle,
    softmax_logits,
)

# ---------------------------------------------------------------------------
# 1. SCHOLARLY TAXONOMY & LABEL DICTIONARIES
# ---------------------------------------------------------------------------
# These 6 sections directly mirror the PRISMA synthesis accordions and document
# structure in the ResearchSathi React frontend.
LABELS: List[str] = [
    "ABSTRACT",
    "INTRODUCTION",
    "METHODOLOGY",
    "RESULTS",
    "DISCUSSION",
    "LIMITATIONS"
]

# ID to Label (used for human-readable inference outputs)
ID2LABEL: Dict[int, str] = {idx: label for idx, label in enumerate(LABELS)}

# Label to ID (used for computing Cross-Entropy loss during fine-tuning)
LABEL2ID: Dict[str, int] = {label: idx for idx, label in enumerate(LABELS)}

# Base Hugging Face checkpoint
MODEL_NAME: str = "xlm-roberta-base"

STOP_HEADING_KEYWORDS = (
    "reference",
    "bibliograph",
    "acknowledg",
    "appendix",
    "ethics",
    "broader impact",
    "reproducib",
    "author contribution",
    "checklist",
    "funding",
    "referencias",
    "literaturverzeichnis",
)

# Priority order matters: LIMITATIONS before DISCUSSION; METHODOLOGY before RESULTS.
HEADING_CLASS_RULES: List[Tuple[str, Tuple[str, ...]]] = [
    ("LIMITATIONS", ("limitation", "limitacion", "einschränkung", "future work", "threats to validity", "caveat", "shortcoming")),
    ("ABSTRACT", ("abstract", "resumen", "résumé", "zusammenfassung", "摘要")),
    ("INTRODUCTION", ("introduction", "introducción", "einleitung", "background", "related work", "preliminar", "motivation", "literature review", "trabajos relacionados", "引言")),
    (
        "METHODOLOGY",
        (
            "experimental setup",
            "methodology",
            "metodología",
            "méthodologie",
            "methodik",
            "methods",
            "method",
            "approach",
            "architecture",
            "proposed model",
            "system model",
            "framework",
            "algorithm",
            "implementation",
            "formulation",
            "dataset",
            "方法",
        ),
    ),
    (
        "RESULTS",
        ("result", "resultado", "résultat", "ergebnis", "experiment", "experimento", "evaluation", "ablation", "benchmark", "empirical", "finding", "结果"),
    ),
    ("DISCUSSION", ("discussion", "discusión", "diskussion", "conclusion", "conclusiones", "schlussfolgerung", "concluding", "analysis", "análisis", "implication", "讨论", "结论")),
]


def map_reliable_heading(raw_label: str) -> Optional[str]:
    """
    Maps a detected PDF heading label to one of the 6 canonical IMRaD classes.
    Returns None for missing headings, 'Page N' continuation blocks, or unmapped/stop headings
    so XLM-RoBERTa can classify those chunks directly from their body text.
    """
    raw_clean = (raw_label or "").strip()
    if not raw_clean or re.match(r"^page\s+\d+$", raw_clean, re.IGNORECASE):
        return None
    if raw_clean.upper() in LABEL2ID:
        return raw_clean.upper()

    norm = re.sub(r"\s+", " ", raw_clean.lower()).strip()
    norm = re.sub(
        r"^(?:section\s+)?(?:\d+(?:\.\d+)*(?:\.\s*|\s+|:\s*|-\s*)|[ivxlcdm]+(?:\.\s*|\s+|:\s*))\s*",
        "",
        norm,
        flags=re.IGNORECASE,
    )
    norm = re.sub(r"[:\s]+$", "", norm).strip()
    if not norm or any(kw in norm for kw in STOP_HEADING_KEYWORDS):
        return None

    for target_cls, keywords in HEADING_CLASS_RULES:
        if any(kw in norm for kw in keywords):
            return target_cls
    return None


# ---------------------------------------------------------------------------
# 2. INFERENCE CLASSIFIER CLASS
# ---------------------------------------------------------------------------
class SectionClassifier:
    """
    Production-ready wrapper for XLM-RoBERTa inference.
    Loads model weights onto CUDA (FP16) or CPU (dynamic INT8) via model_runtime,
    handles multilingual tokenization, and returns calibrated 6-class probabilities.
    """

    def __init__(self, model_path: str = MODEL_NAME, device: Optional[str] = None):
        """
        Initializes tokenizer and model on the target hardware device.
        :param model_path: HuggingFace model ID or path to locally fine-tuned directory.
        :param device: 'cuda' or 'cpu'. Defaults to CUDA if available.
        """
        print(f"[SectionClassifier] Initializing from '{model_path}'...")
        self.model_path = model_path
        self.model_label = "xlm-roberta-base (fine-tuned)" if os.path.isdir(model_path) else model_path
        fusion_path = Path(__file__).resolve().parent.parent / "eval" / "results" / "fusion_calibration.json"
        self.fusion_bundle = load_fusion_bundle(fusion_path) if os.path.isdir(model_path) else None
        # Shared runtime: FP16 on CUDA/MPS, dynamic INT8 on CPU, CUDA -> MPS -> CPU routing
        self.tokenizer, self.model, self.device, self.quant = mr.load_sequence_classifier(
            model_path,
            name="section_classifier",
            device=device,
            num_labels=len(LABELS),
            id2label=ID2LABEL,
            label2id=LABEL2ID,
        )
        print(f"[SectionClassifier] Model ready on {self.device} ({self.quant}).")

    def warmup(self) -> None:
        mr.warmup_classifier(self.tokenizer, self.model, self.device, "section_classifier")

    def predict_batch(
        self,
        texts: List[str],
        batch_size: int = 16,
        max_length: int = 256,
        return_logits: bool = False,
    ) -> List[Dict[str, Any]]:
        """
        Batched language-agnostic classification over EN/FR/DE/ZH/ES passages.
        """
        if not texts:
            return []
        assert self.tokenizer is not None
        results: List[Dict[str, Any]] = []
        self.model.eval()
        model_id2label = {int(k): str(v) for k, v in getattr(self.model.config, "id2label", ID2LABEL).items()}

        with torch.no_grad():
            for start in range(0, len(texts), max(1, batch_size)):
                batch = [t[:2000] if t else "" for t in texts[start : start + max(1, batch_size)]]
                inputs = self.tokenizer(
                    batch,
                    return_tensors="pt",
                    truncation=True,
                    max_length=max_length,
                    padding=True,
                ).to(self.device)
                logits = self.model(**inputs).logits
                raw_logits = logits.float().cpu().numpy()
                probs_batch = torch.softmax(logits.float(), dim=-1).cpu().numpy()
                for idx_in_batch, probs in enumerate(probs_batch):
                    pred_id = int(np.argmax(probs))
                    all_scores = {
                        model_id2label.get(idx, ID2LABEL[idx]): round(float(probs[idx]), 6)
                        for idx in range(len(LABELS))
                    }
                    # Ensure canonical 6-class key order
                    ordered_scores = {lbl: float(all_scores.get(lbl, 0.0)) for lbl in LABELS}
                    pred_label = model_id2label.get(pred_id, ID2LABEL.get(pred_id, "METHODOLOGY"))
                    if pred_label not in LABEL2ID:
                        pred_label = max(ordered_scores, key=ordered_scores.get)
                    item: Dict[str, Any] = {
                        "label": pred_label,
                        "confidence": round(float(ordered_scores.get(pred_label, float(probs[pred_id]))), 6),
                        "all_scores": ordered_scores,
                    }
                    if return_logits:
                        item["logits"] = [float(x) for x in raw_logits[idx_in_batch]]
                    results.append(item)
        return results

    def predict(self, text: str) -> Dict[str, Any]:
        """
        Classifies an input paragraph into one of the 6 academic sections.
        """
        preds = self.predict_batch([text], batch_size=1, max_length=256)
        return preds[0]


def classify_paper_sections(
    sections: List[Dict[str, Any]],
    classifier: Optional[SectionClassifier] = None,
    max_length: int = 256,
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """
    Combines reliable PDF heading detection with batched XLM-RoBERTa inference.
    - If a reliable heading mapping exists, assigns source='heading', confidence=1.0.
    - Otherwise classifies raw text with XLM-RoBERTa (language-agnostic, batched, max_length=128)
      and assigns source='xlmr' with real softmax confidence.
    - Never fabricates labels/scores if classifier is None (assigns source='unclassified').
    """
    section_counts: Dict[str, int] = {lbl: 0 for lbl in LABELS}
    source_counts: Dict[str, int] = {"heading": 0, "xlmr": 0, "unclassified": 0}
    pending_indices: List[int] = []
    pending_texts: List[str] = []

    for idx, sec in enumerate(sections):
        raw_label = str(sec.get("label") or sec.get("title") or "")
        mapped = map_reliable_heading(raw_label)
        if mapped:
            sec["section_class"] = mapped
            sec["section_source"] = "heading"
            sec["section_confidence"] = 1.0
            if not raw_label or re.match(r"^page\s+\d+$", raw_label.strip(), re.IGNORECASE):
                sec["label"] = mapped
            section_counts[mapped] += 1
            source_counts["heading"] += 1
        else:
            content = str(sec.get("content") or "").strip()
            if content and classifier is not None:
                pending_indices.append(idx)
                pending_texts.append(content)
            else:
                sec["section_class"] = "UNCLASSIFIED"
                sec["section_source"] = "unclassified"
                sec["section_confidence"] = 0.0
                source_counts["unclassified"] += 1

    if pending_texts and classifier is not None:
        fusion_bundle = getattr(classifier, "fusion_bundle", None)
        preds = classifier.predict_batch(
            pending_texts,
            batch_size=16,
            max_length=max_length,
            return_logits=bool(fusion_bundle),
        )
        if fusion_bundle and len(preds) >= 2 and all("logits" in p for p in preds):
            total_secs = max(1, len(sections) - 1)
            rel_positions = [idx / total_secs for idx in pending_indices]
            raw_logits = np.asarray([p["logits"] for p in preds], dtype=np.float64)
            cal_probs = softmax_logits(raw_logits, temperature=float(fusion_bundle.get("temperature", 1.0)))
            feats = extract_paper_fusion_features(
                pending_texts,
                cal_probs,
                rel_positions,
                total_chunks=len(sections),
            )
            fused_probs = apply_linear_fusion(feats, fusion_bundle)
            for row_idx, pred in enumerate(preds):
                fp = fused_probs[row_idx]
                best_id = int(np.argmax(fp))
                pred["all_scores"] = {lbl: round(float(fp[i]), 6) for i, lbl in enumerate(LABELS)}
                pred["label"] = LABELS[best_id]
                pred["confidence"] = round(float(fp[best_id]), 6)

        for sec_idx, pred in zip(pending_indices, preds):
            sec = sections[sec_idx]
            lbl = pred["label"]
            conf = round(float(pred["confidence"]), 4)
            sec["section_class"] = lbl
            sec["section_source"] = "xlmr"
            sec["section_confidence"] = conf
            sec["section_scores"] = pred["all_scores"]
            raw_lbl = str(sec.get("label") or "").strip()
            if not raw_lbl or re.match(r"^page\s+\d+$", raw_lbl, re.IGNORECASE):
                sec["label"] = lbl
            if lbl in section_counts:
                section_counts[lbl] += 1
            source_counts["xlmr"] += 1

    stats = {
        "section_counts": section_counts,
        "source_counts": source_counts,
        "classifier_model": getattr(classifier, "model_label", None) if classifier else None,
    }
    return sections, stats


# ---------------------------------------------------------------------------
# 3. MULTILINGUAL TRAINING CORPUS (EN, FR, DE, ZH, ES)
# ---------------------------------------------------------------------------
def get_multilingual_dataset() -> Dataset:
    """
    Returns a balanced multilingual dataset containing academic excerpts across:
    - English (EN)
    - French (FR)
    - German (DE)
    - Simplified Chinese (ZH)
    - Spanish (ES)

    TO CUSTOMIZE OR EXPAND:
      Add additional dicts with {"text": "...", "label": LABEL2ID["SECTION_NAME"]}.
    """
    samples = [
        # --- ABSTRACT ---
        {"text": "In this paper, we propose a novel contrastive learning framework for cross-lingual academic retrieval.", "label": LABEL2ID["ABSTRACT"]},
        {"text": "Dans cet article, nous présentons une étude comparative des modèles de langue multilingues pour la recherche académique.", "label": LABEL2ID["ABSTRACT"]},
        {"text": "In dieser Arbeit präsentieren wir eine empirische Untersuchung der Methoden zur Sprachübertragung in wissenschaftlichen Texten.", "label": LABEL2ID["ABSTRACT"]},
        {"text": "在本文中，我们提出了一种用于多语言学术文献检索的深度对比学习模型架构与理论框架。", "label": LABEL2ID["ABSTRACT"]},
        {"text": "En este artículo proponemos un enfoque novedoso para el procesamiento y resumen de literatura científica multilingüe.", "label": LABEL2ID["ABSTRACT"]},

        # --- INTRODUCTION ---
        {"text": "Recent advances in deep learning have transformed the landscape of scholarly search and discovery across disciplines.", "label": LABEL2ID["INTRODUCTION"]},
        {"text": "Le traitement automatique des langues a connu une progression fulgurante au cours de la dernière décennie dans le domaine scientifique.", "label": LABEL2ID["INTRODUCTION"]},
        {"text": "Die rasante Entwicklung neuronaler Netze stellt Forscher weltweit vor neue Herausforderungen bei der Literaturerschließung.", "label": LABEL2ID["INTRODUCTION"]},
        {"text": "近年来，深度学习和跨语言表示学习的发展彻底改变了学术文献检索与知识图谱构建的范式。", "label": LABEL2ID["INTRODUCTION"]},
        {"text": "El crecimiento exponencial de publicaciones biomédicas dificulta la revisión manual exhaustiva por parte de los investigadores.", "label": LABEL2ID["INTRODUCTION"]},

        # --- METHODOLOGY ---
        {"text": "We trained the transformer backbone using AdamW optimizer with a learning rate of 2e-5 and bidirectional InfoNCE loss.", "label": LABEL2ID["METHODOLOGY"]},
        {"text": "Nous avons extrait les plongements lexicaux en utilisant une couche de projection linéaire à 1024 dimensions avec normalisation.", "label": LABEL2ID["METHODOLOGY"]},
        {"text": "Das neuronale Netzwerk wurde mit 4.2 Millionen wissenschaftlichen Artikeln, BPE-Tokenisierung und Cross-Entropy trainiert.", "label": LABEL2ID["METHODOLOGY"]},
        {"text": "我们使用AdamW优化器和双向对比损失函数在多语言学术语料库上微调转换器网络，批大小设为64。", "label": LABEL2ID["METHODOLOGY"]},
        {"text": "El modelo fue entrenado utilizando una función de pérdida contrastiva bidireccional sobre conjuntos paralelos de PubMed.", "label": LABEL2ID["METHODOLOGY"]},

        # --- RESULTS ---
        {"text": "Across 14 evaluation tasks, our cross-lingual encoder outperformed baseline models by 4.8 BLEURT points and 6.2% F1 score.", "label": LABEL2ID["RESULTS"]},
        {"text": "Les résultats empiriques démontrent que notre approche dépasse les performances de BM25 de 21% sur le corpus multilingue.", "label": LABEL2ID["RESULTS"]},
        {"text": "Die experimentellen Ergebnisse zeigen eine signifikante Steigerung der F1-Genauigkeit um 8.4 Prozent gegenüber dem monolingualen Standard.", "label": LABEL2ID["RESULTS"]},
        {"text": "实验结果表明，该模型在跨语言零样本迁移任务上的F1得分达到了89.4%，显著优于传统基线模型。", "label": LABEL2ID["RESULTS"]},
        {"text": "Los resultados experimentales confirman que la transferencia zero-shot alcanza una precisión del 89.2% en dominios técnicos.", "label": LABEL2ID["RESULTS"]},

        # --- DISCUSSION ---
        {"text": "These findings suggest that shared topological latent representations effectively bridge linguistic boundaries in scholarly corpora.", "label": LABEL2ID["DISCUSSION"]},
        {"text": "Ces résultats soulignent l'importance d'un alignement sémantique indépendant de la structure syntaxique de la langue source.", "label": LABEL2ID["DISCUSSION"]},
        {"text": "Unsere Beobachtungen deuten darauf hin, dass die Repräsentationslücke zwischen germanischen und romanischen Sprachen minimal ist.", "label": LABEL2ID["DISCUSSION"]},
        {"text": "讨论表明，通过在统一的几何流形中约束不同语系的向量表征，可以有效消除不同语言间的词汇鸿沟。", "label": LABEL2ID["DISCUSSION"]},
        {"text": "Los análisis cualitativos indican que la invariancia lingüística en el espacio latente facilita el razonamiento cruzado.", "label": LABEL2ID["DISCUSSION"]},

        # --- LIMITATIONS ---
        {"text": "A notable limitation of this study is the high GPU memory consumption required during 4-bit quantization on specialized terms.", "label": LABEL2ID["LIMITATIONS"]},
        {"text": "Une limite importante de ce travail réside dans la dérive sémantique observée sur les acronymes médicaux non répertoriés.", "label": LABEL2ID["LIMITATIONS"]},
        {"text": "Eine wesentliche Einschränkung unserer Methode liegt im Mangel an Trainingsdaten für seltene und ressourcenarme Fachsprachen.", "label": LABEL2ID["LIMITATIONS"]},
        {"text": "本研究的主要局限在于高维向量量化过程中在专业医学术语和复杂公式上出现的语义漂移现象。", "label": LABEL2ID["LIMITATIONS"]},
        {"text": "La principal limitación de este estudio es el tamaño reducido del corpus de evaluación en dominios altamente especializados.", "label": LABEL2ID["LIMITATIONS"]}
    ]
    return Dataset.from_list(samples)


# ---------------------------------------------------------------------------
# 4. FINE-TUNING PIPELINE (ACCELERATED FOR NVIDIA GPU)
# ---------------------------------------------------------------------------
def train_classifier(output_dir: str = "./saved_classifier", epochs: int = 5) -> None:
    """
    Fine-tunes XLM-RoBERTa on the multilingual dataset using PyTorch + Hugging Face Trainer.
    Saves the fine-tuned model and tokenizer to `output_dir`.

    :param output_dir: Directory where the fine-tuned model checkpoint is saved.
    :param epochs: Number of complete passes over the training data.
    """
    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"\n=======================================================")
    print(f"[Fine-Tuning] Initiating training on device: {device}")
    if device == "cuda":
        print(f"[Fine-Tuning] GPU: {torch.cuda.get_device_name(0)}")
        print(f"[Fine-Tuning] Enabling FP16 mixed-precision for Tensor Cores")
    print(f"=======================================================\n")

    # Load fresh tokenizer and base model
    tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
    if tokenizer is None:
        raise RuntimeError(f"Failed to load tokenizer from '{MODEL_NAME}'")

    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_NAME,
        num_labels=len(LABELS),
        id2label=ID2LABEL,
        label2id=LABEL2ID
    ).to(device)

    # Fetch training dataset
    raw_dataset = get_multilingual_dataset()

    # Tokenization preprocessing function
    def preprocess_function(examples: Dict[str, Any]) -> Dict[str, Any]:
        assert tokenizer is not None
        return tokenizer(
            examples["text"],
            padding="max_length",
            truncation=True,
            max_length=128
        )

    tokenized_dataset = raw_dataset.map(preprocess_function, batched=True)
    if not isinstance(tokenized_dataset, Dataset):
        raise TypeError("Expected Dataset from map operation")

    # Hugging Face TrainingArguments (optimized for 6GB VRAM GPUs)
    training_args = TrainingArguments(
        output_dir=output_dir,
        num_train_epochs=epochs,
        per_device_train_batch_size=4,
        learning_rate=3e-5,
        weight_decay=0.01,
        fp16=(device == "cuda"),        # Hardware acceleration via FP16
        logging_steps=2,
        save_strategy="no",
        seed=42
    )

    # Instantiate Trainer
    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=tokenized_dataset
    )

    # Execute backpropagation loop
    trainer.train()
    print("\n[Fine-Tuning] Training epochs complete!")

    # Persist fine-tuned weights and tokenizer
    os.makedirs(output_dir, exist_ok=True)
    model.save_pretrained(output_dir)
    tokenizer.save_pretrained(output_dir)
    print(f"[Fine-Tuning] Fine-tuned model checkpoint successfully saved to '{output_dir}'.\n")


# ---------------------------------------------------------------------------
# 5. VERIFICATION & TEST SUITE
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    saved_model_path = "./saved_classifier"

    # 1. Train model if not yet fine-tuned
    if not os.path.exists(saved_model_path):
        print(f"Fine-tuned checkpoint not found at '{saved_model_path}'. Starting training...")
        train_classifier(output_dir=saved_model_path, epochs=5)
    else:
        print(f"Loading existing fine-tuned weights from '{saved_model_path}'...")

    # 2. Initialize classifier with our fine-tuned weights
    classifier = SectionClassifier(model_path=saved_model_path)

    print("\n" + "=" * 60)
    print("MULTILINGUAL SECTION CLASSIFIER EVALUATION")
    print("=" * 60)

    # Test cases in German, Simplified Chinese, French, Spanish, English
    test_suite = [
        ("DE", "METHODOLOGY", "Wir trainierten das Modell mit AdamW, BPE-Tokenisierung und einer bidirektionalen Contrastive Loss Funktion."),
        ("ZH", "ABSTRACT",    "在本文中，我们设计并实现了一种支持跨语言学术文献分析的新型神经模型架构。"),
        ("FR", "RESULTS",     "Les résultats expérimentaux montrent une amélioration significative de 8.4% sur le corpus multilingue."),
        ("ES", "INTRODUCTION","El crecimiento exponencial de publicaciones biomédicas dificulta la revisión manual exhaustiva."),
        ("EN", "LIMITATIONS", "A primary limitation is the lack of specialized biomedical domain corpora in low-resource settings.")
    ]

    for lang, expected, sentence in test_suite:
        pred = classifier.predict(sentence)
        is_match = "PASS" if pred["label"] == expected else "FAIL"
        print(f"[{lang}] [{is_match}] Expected: {expected:12s} | Predicted: {pred['label']:12s} ({pred['confidence']:.1%})")
        print(f"     Text: \"{sentence}\"")
        print("-" * 60)
