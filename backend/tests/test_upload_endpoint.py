import os
import sys
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from app.main import app

client = TestClient(app)

def test_root():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["status"] == "online"
    print("[PASS] Root endpoint passed!")

def test_upload_pdf():
    # Test uploading a real PDF if available
    candidates = [
        os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "Histogram Assignment.pdf")),
        "Histogram Assignment.pdf",
        r"C:\Users\shree\Downloads\Agile_LabRecord_1RUA24CSE0433.pdf",
    ]
    pdf_path = next((p for p in candidates if os.path.exists(p)), None)
    if pdf_path:
        with open(pdf_path, "rb") as f:
            pdf_bytes = f.read()
        
        filename = os.path.basename(pdf_path)
        response = client.post(
            "/api/documents/upload",
            files={"file": (filename, pdf_bytes, "application/pdf")}
        )
        assert response.status_code == 200, f"Upload failed: {response.text}"
        data = response.json()["data"]
        
        print("Uploaded doc ID:", data["id"])
        print("Uploaded doc Title:", data["title"])
        print("Uploaded doc Abstract:", data["abstract"][:80])
        print("Uploaded doc Sections:", len(data["sections"]))
        
        # Verify formatting issue #1 is completely resolved:
        assert not data["title"].startswith("%PDF"), "Title must not be raw PDF header!"
        assert not data["abstract"].startswith("%"), "Abstract must not be raw binary comment!"
        assert "obj <</Type" not in data["abstract"], "Abstract must not contain PDF catalog syntax!"
        
        # Verify document appears in matrix
        matrix_res = client.get("/api/documents/matrix")
        assert matrix_res.status_code == 200
        matrix_ids = [m["id"] for m in matrix_res.json()["data"]]
        assert data["id"] in matrix_ids, "Uploaded paper should appear in matrix!"
        
        print("[PASS] PDF upload API test passed completely!")
    else:
        print("[SKIP] External PDF not found for API test.")

if __name__ == "__main__":
    test_root()
    test_upload_pdf()
    print("\nALL API TESTS PASSED!")
