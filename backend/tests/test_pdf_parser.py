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
            
            # Assertions to ensure no issue #1 corruption
            assert not result["title"].startswith("%PDF"), "Title must not be %PDF"
            assert not result["abstract"].startswith("%"), "Abstract must not start with %"
            assert "obj <</Type" not in result["abstract"], "Abstract must not be raw PDF obj"
            print("[PASS] Real PDF extraction passed without formatting corruption!")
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
