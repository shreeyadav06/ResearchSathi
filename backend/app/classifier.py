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
import torch
import numpy as np
from typing import Dict, List, Any, Optional
from datasets import Dataset
from transformers import (
    AutoTokenizer,
    AutoModelForSequenceClassification,
    Trainer,
    TrainingArguments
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


# ---------------------------------------------------------------------------
# 2. INFERENCE CLASSIFIER CLASS
# ---------------------------------------------------------------------------
class SectionClassifier:
    """
    Production-ready wrapper for XLM-RoBERTa inference.
    Loads model weights onto the local GPU, handles multilingual tokenization,
    and converts raw logits into calibrated confidence percentages.
    """

    def __init__(self, model_path: str = MODEL_NAME, device: Optional[str] = None):
        """
        Initializes tokenizer and model on the target hardware device.
        :param model_path: HuggingFace model ID or path to locally fine-tuned directory.
        :param device: 'cuda' or 'cpu'. Defaults to CUDA if available.
        """
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        print(f"[SectionClassifier] Initializing from '{model_path}' on device '{self.device}'...")

        # Load the multilingual BPE tokenizer
        tokenizer = AutoTokenizer.from_pretrained(model_path)
        if tokenizer is None:
            raise RuntimeError(f"Failed to load tokenizer from '{model_path}'")
        self.tokenizer = tokenizer

        # Load the sequence classification model with our 6-class classification head
        self.model = AutoModelForSequenceClassification.from_pretrained(
            model_path,
            num_labels=len(LABELS),
            id2label=ID2LABEL,
            label2id=LABEL2ID
        ).to(self.device)

        # Set evaluation mode to disable dropout layers for deterministic output
        self.model.eval()
        print(f"[SectionClassifier] Model ready on {self.device}.")

    def predict(self, text: str) -> Dict[str, Any]:
        """
        Classifies an input paragraph into one of the 6 academic sections.
        
        :param text: Text string in English, French, German, Chinese, or Spanish.
        :return: Dict containing:
            - 'label': The predicted class name (e.g., 'METHODOLOGY')
            - 'confidence': Top class probability (0.0 to 1.0)
            - 'all_scores': Dictionary mapping every class to its probability
        """
        # Step 1: Tokenize input text (truncates to 512 tokens maximum)
        assert self.tokenizer is not None
        inputs = self.tokenizer(
            text,
            return_tensors="pt",
            truncation=True,
            max_length=512,
            padding=True
        ).to(self.device)

        # Step 2: Forward pass without gradient tracking (saves GPU VRAM & time)
        with torch.no_grad():
            outputs = self.model(**inputs)
            logits = outputs.logits

            # Step 3: Apply Softmax: P(y_i) = exp(z_i) / sum(exp(z_j))
            probabilities = torch.softmax(logits, dim=-1).cpu().numpy()[0]
            predicted_id = int(np.argmax(probabilities))

        return {
            "label": ID2LABEL[predicted_id],
            "confidence": float(probabilities[predicted_id]),
            "all_scores": {
                ID2LABEL[idx]: float(probabilities[idx]) 
                for idx in range(len(LABELS))
            }
        }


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
