"""Exercise the sample archive without uploading files or requiring Drive credentials."""
import hashlib
import io
import sys
import tempfile
import zipfile
from pathlib import Path
from xml.etree import ElementTree

from fastapi.testclient import TestClient
from app import config
from app.api import drive
from app.connectors.drive import PDF, DOC, TEXT
from app.main import app


class Sample:
    identity = "local-nimbus"
    session = io.BytesIO()
    changed = False

    def __init__(self, path):
        self.archive = zipfile.ZipFile(path)

    def files(self):
        self.content = {}
        for path in self.archive.namelist():
            if "/drive_upload/" not in path or path.endswith("/"):
                continue
            key = path.split("/drive_upload/")[1]
            folder, name = key.rsplit("/", 1)
            if folder in ("Archive", "Restricted"):
                continue
            if self.changed:
                if name == "Leave_Policy.docx":
                    continue
                if name == "Refund_Policy.pdf":
                    path = "nimbus_sample_data/sync_changes/Refund_Policy.pdf"
                if name == "IT_Security_SOP.txt":
                    name = "SOP-SEC-014.txt"
            data = self.archive.read(path)
            mime = {".pdf": PDF, ".txt": TEXT, ".docx": DOC}.get(Path(name).suffix, "image/png")
            if mime == DOC:
                with zipfile.ZipFile(io.BytesIO(data)) as doc:
                    root = ElementTree.fromstring(doc.read("word/document.xml"))
                    data = "\n".join("".join(p.itertext()) for p in root.findall("./{*}body//{*}p")).encode()
                name = Path(name).stem
            self.content[key] = data
            yield dict(id=key, name=name, folder=folder, mimeType=mime,
                       version=hashlib.sha256(data).hexdigest())

    def read(self, item):
        return self.content[item["id"]]


def run(path):
    sample = Sample(path)
    questions = [s[2:] for s in sample.archive.read("nimbus_sample_data/README.txt").decode().splitlines()
                 if s.startswith("- ")]
    drive.connect = lambda: sample
    with tempfile.TemporaryDirectory() as directory, TestClient(app) as client:
        config.DATA_DIR = directory
        for phase in ("initial", "repeat", "updated"):
            sample.changed = phase == "updated"
            response = client.post("/sync-drive")
            print(phase, response.json())
            response.raise_for_status()
            if phase == "repeat":
                assert response.json()["embedded_chunks"] == 0
                continue
            for query in questions:
                reply = client.post("/ask", json={"query": query})
                reply.raise_for_status()
                result = reply.json()
                print(query, result["sources"], result["answer"][:440])
                assert "365 days" not in result["answer"]
                if query == questions[0]:
                    assert ("10 days" if sample.changed else "14 days") in result["answer"]


if __name__ == "__main__":
    run(sys.argv[1])
