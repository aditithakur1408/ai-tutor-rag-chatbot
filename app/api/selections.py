"""Short-lived document selections for the single-user local tutor."""
import json
import os
import secrets
import time
from threading import Lock

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.connectors.drive import InvalidDocument, PDF, TEXT, LIMIT
from app.processing.documents import chunks
from app.embedding.batch import BATCH_SIZE, embed

router = APIRouter()
_cache = {}
_lock = Lock()


class Scope(BaseModel):
    selection: str | None = Field(default=None, pattern=r"^[a-f0-9]{48}$")
    doc_ids: list[str] | None = Field(default=None, min_length=1, max_length=100)


@router.get("/drive-picker-config")
def picker_config():
    # Only public browser configuration belongs here.
    return {"clientId": os.getenv("GOOGLE_PICKER_CLIENT_ID", ""),
            "appId": os.getenv("GOOGLE_PICKER_PROJECT_NUMBER", ""),
            "apiKey": os.getenv("GOOGLE_PICKER_BROWSER_KEY", "")}


def prune():
    now = time.monotonic()
    for key, (expiry, _) in list(_cache.items()):
        if expiry <= now:
            del _cache[key]


def selected(token):
    with _lock:
        prune()
        if token not in _cache:
            raise HTTPException(410, "Selection expired. Choose your files again.")
        return _cache[token][1]


@router.post("/drive-selection")
def import_selection(files: list[UploadFile] = File(...), metadata: str = Form(...)):
    try:
        items = json.loads(metadata)
        if not isinstance(items, list) or not 1 <= len(files) == len(items) <= 10:
            raise ValueError
        docs, pending = {}, []
        for upload, item in zip(files, items):
            key, name = item["id"], item["name"]
            if not all(isinstance(v, str) and 0 < len(v) <= 500 for v in [key, name]):
                raise ValueError
            if key in docs or upload.content_type not in (PDF, TEXT):
                raise ValueError
            data = upload.file.read(LIMIT + 1)
            if len(data) > LIMIT:
                raise HTTPException(413, "Choose files under 20 MB each.")
            rows = chunks(data, upload.content_type)
            pending.extend(rows)
            if len(pending) > 2000:
                raise HTTPException(413, "Select fewer pages for one session.")
            docs[key] = dict(file_name=name, folder="", source="gdrive", rows=rows)
    except InvalidDocument as exc:
        raise HTTPException(422, f"{name}: {exc}") from exc
    except (TypeError, ValueError, KeyError) as exc:
        raise HTTPException(422, "Invalid selection. Choose PDFs, Google Docs or text files.") from exc
    for i in range(0, len(pending), BATCH_SIZE):
        embed(pending[i:i+BATCH_SIZE])
    token = secrets.token_hex(24)
    with _lock:
        prune()
        if len(_cache) >= 8:
            del _cache[next(iter(_cache))]
        _cache[token] = (time.monotonic() + 7200, docs)
    return {"selection": token, "indexed": len(docs)}
