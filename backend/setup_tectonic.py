"""
ResearchSathi - Standalone TeX Live (Tectonic) Engine Downloader
Run this script once to download the lightweight standalone TeX engine into backend/bin/tectonic.exe
"""
import os
import sys
import urllib.request
import zipfile
import shutil

BIN_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "bin"))
EXE_PATH = os.path.join(BIN_DIR, "tectonic.exe")
ZIP_PATH = os.path.join(BIN_DIR, "tectonic.zip")

URL = "https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%400.15.0/tectonic-0.15.0-x86_64-pc-windows-msvc.zip"

def setup_tectonic():
    if os.path.exists(EXE_PATH):
        print(f"[OK] Tectonic engine already installed at: {EXE_PATH}")
        return

    os.makedirs(BIN_DIR, exist_ok=True)
    print(f"Downloading Tectonic standalone TeX Live engine (~18MB)...")
    print(f"Source: {URL}")

    headers = {"User-Agent": "ResearchSathi-Setup"}
    req = urllib.request.Request(URL, headers=headers)

    with urllib.request.urlopen(req) as response, open(ZIP_PATH, 'wb') as out_file:
        shutil.copyfileobj(response, out_file)

    print("Extracting tectonic.exe...")
    with zipfile.ZipFile(ZIP_PATH, 'r') as zip_ref:
        zip_ref.extractall(BIN_DIR)

    if os.path.exists(ZIP_PATH):
        os.remove(ZIP_PATH)

    if os.path.exists(EXE_PATH):
        print(f"[SUCCESS] Tectonic installed successfully at {EXE_PATH}")
    else:
        print(f"[ERROR] Failed to locate {EXE_PATH} after extraction")

if __name__ == "__main__":
    setup_tectonic()
