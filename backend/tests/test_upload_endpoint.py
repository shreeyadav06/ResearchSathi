import os
import sys
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from app.main import app

client = TestClient(app)


def _guest_headers():
    res = client.post(
        "/api/auth/guest",
        headers={"X-Device-Id": "upload-test", "User-Agent": "ua-upload-test"},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}", "X-Device-Id": "upload-test", "User-Agent": "ua-upload-test"}


def test_root():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["status"] == "online"
    print("[PASS] Root endpoint passed!")


def test_upload_pdf():
    hdrs = _guest_headers()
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
            files={"file": (filename, pdf_bytes, "application/pdf")},
            headers=hdrs,
        )
        assert response.status_code == 200, f"Upload failed: {response.text}"
        data = response.json()["data"]

        assert not data["title"].startswith("%PDF"), "Title must not be raw PDF header!"
        assert not data["abstract"].startswith("%"), "Abstract must not start with %"
        assert "obj <</Type" not in data["abstract"], "Abstract must not contain PDF catalog syntax!"

        matrix_res = client.get("/api/documents/matrix", headers=hdrs)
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
