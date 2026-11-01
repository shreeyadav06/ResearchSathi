import os
import sys
from pypdf import PdfWriter
import io

# Add parent directory to path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.pdf_parser import clean_scholarly_text, extract_metadata_and_text

def test_clean_scholarly_text():
    # Test 1: Binary remnants & replacement characters
    dirty_text = "%PDF-1.5\n% 1 0 obj <</Type /Catalog>>\nSome academic text with \ufffd\ufffd and ligatures: \ufb01ndings."
    cleaned = clean_scholarly_text(dirty_text)
    assert "%PDF" not in cleaned, "Should strip %PDF header"
    assert "/Type /Catalog" not in cleaned, "Should strip catalog object"
    assert "\ufffd" not in cleaned, "Should strip replacement char"
    assert "findings" in cleaned, "Should expand ligatures"
    print("[PASS] test_clean_scholarly_text passed!")

def test_hyphen_restoration():
    hyphen_text = "Parameter-efficient cross-\nlingual transfer improves multi-\ntask learning."
    cleaned = clean_scholarly_text(hyphen_text)
    assert "cross-lingual" in cleaned or "crosslingual" in cleaned
    assert "multi-task" in cleaned or "multitask" in cleaned
    print("[PASS] test_hyphen_restoration passed!")

def test_real_pdf_if_available():
    candidate_paths = [
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "Histogram Assignment.pdf")),
        "Histogram Assignment.pdf",
        r"C:\Users\shree\Downloads\Agile_LabRecord_1RUA24CSE0433.pdf",
    ]
    for p in candidate_paths:
        if os.path.exists(p):
            print(f"Testing real PDF: {p}")
            with open(p, "rb") as f:
                data = f.read()
            result = extract_metadata_and_text(data, filename=os.path.basename(p))
            print("Extracted Title:", result["title"])
            print("Extracted Authors:", result["authors"])
            print("Extracted DOI:", result["doi"])
            print("Extracted Total Pages:", result["totalPages"])
            print("Extracted Abstract (first 100 chars):", result["abstract"][:100])
            print(f"Extracted Sections count: {len(result['sections'])}")
            print("Extracted pageImages count:", len(result.get("pageImages", {})))
            
            # Assertions to ensure no corruption
            assert not result["title"].startswith("%PDF"), "Title must not be %PDF"
            assert not result["abstract"].startswith("%"), "Abstract must not start with %"
            assert "obj <</Type" not in result["abstract"], "Abstract must not be raw PDF obj"
            assert "pageImages" in result, "Result must contain pageImages"

            if "Histogram" in os.path.basename(p):
                assert result["totalPages"] == 3
                assert len(result["pageImages"]) == 3
                assert all(len(imgs) >= 1 for imgs in result["pageImages"].values()), "Each page in Histogram Assignment must have an extracted image!"
                assert result["title"] == "Histogram Assignment"

            print("[PASS] Real PDF extraction passed with images and clean formatting!")
            return

    print("[INFO] No external PDF found; building synthetic PDF test.")
    # Build a synthetic PDF in memory with PdfWriter
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    pdf_stream = io.BytesIO()
    writer.write(pdf_stream)
    pdf_bytes = pdf_stream.getvalue()

    result = extract_metadata_and_text(pdf_bytes, filename="Lab6_1RUA24CSE0433_NLP.pdf")
    assert not result["title"].startswith("%PDF")
    assert not result["abstract"].startswith("%")
    print("[PASS] Synthetic PDF test passed!")

if __name__ == "__main__":
    test_clean_scholarly_text()
    test_hyphen_restoration()
    test_real_pdf_if_available()
    print("\nALL PDF PARSER TESTS PASSED!")

def test_landscape_and_rotated_pdf_detection():
    # Build a synthetic landscape and rotated PDF
    writer = PdfWriter()
    p_landscape = writer.add_blank_page(width=842, height=595)  # Landscape
    p_rotated = writer.add_blank_page(width=595, height=842)  # Portrait rotated 90 deg -> visual landscape
    p_rotated.rotate(90)
    pdf_stream = io.BytesIO()
    writer.write(pdf_stream)
    pdf_bytes = pdf_stream.getvalue()

    result = extract_metadata_and_text(pdf_bytes, filename="landscape_deck.pdf")
    assert result["orientation"] == "landscape", f"Expected landscape, got {result['orientation']}"
    assert result["aspectRatio"] > 1.0, f"Expected aspect ratio > 1.0, got {result['aspectRatio']}"
    assert result["pageOrientations"][1] == "landscape"
    assert result["pageOrientations"][2] == "landscape"
    print("[PASS] test_landscape_and_rotated_pdf_detection passed!")



def test_spanish_and_multilingual_language_detection():
    from app.translator import detect_language

    # Real Spanish scientific paper with English abstract and journal headers
    spanish_paper = """
    IEEE Latin America Transactions, Vol. 22, No. 3.
    Detección de Patrones Clínicos mediante Redes Convolucionales Profundas
    Carlos Gómez, Universidad de Buenos Aires

    Resumen— En este artículo presentamos un estudio exhaustivo sobre la aplicación de
    modelos neuronales convolucionales para el diagnóstico automatizado en imágenes médicas.
    Los resultados experimentales demuestran una mejora sustancial en la sensibilidad clínica
    y un menor tiempo de inferencia respecto a las arquitecturas tradicionales.
    Palabras clave: Redes neuronales, aprendizaje automático, procesamiento de señales.

    Abstract— In this paper, we present an exhaustive study on the application of convolutional
    neural network models for automated medical diagnosis. Experimental results demonstrate
    substantial improvements in sensitivity and reduced inference latency.
    Index Terms: Neural networks, machine learning, signal processing.

    1. INTRODUCCIÓN
    El desarrollo de sistemas de salud asistidos por computadora ha experimentado un avance
    significativo en los últimos años debido a la disponibilidad de grandes volúmenes de datos.
    """
    assert detect_language(spanish_paper) == "es", "Spanish paper with English abstract must be recognized as 'es'"

    # English paper citing Spanish authors
    english_paper = """
    Cross-Lingual Representation Alignment via Contrastive Objectives
    Jane Doe, Stanford University

    Abstract— We introduce a parameter-efficient fine-tuning methodology for bilingual embeddings.
    Our approach leverages InfoNCE loss to align representation manifolds across diverse linguistic typologies.
    Experiments show superior zero-shot transfer on downstream classification benchmarks.

    References:
    [1] Gómez, C. y Rodríguez, M. (2023). Estudio preliminar de redes convolucionales.
    """
    assert detect_language(english_paper) == "en", "English paper citing Spanish authors must be recognized as 'en'"

    # German academic paper
    german_paper = """
    Zusammenfassung— In dieser Untersuchung analysieren wir die Leistungsfähigkeit tiefer
    neuronaler Netze für die Verarbeitung natürlicher Sprache im biomedizinischen Bereich.
    """
    assert detect_language(german_paper) == "de", "German text must be recognized as 'de'"

    # French academic paper
    french_paper = """
    Résumé— Dans cet article, nous présentons une étude comparative des modèles de langue
    multilingues appliqués à l'extraction d'information dans les publications scientifiques.
    """
    assert detect_language(french_paper) == "fr", "French text must be recognized as 'fr'"
