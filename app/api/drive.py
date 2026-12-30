import logging
import os
from threading import Lock

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import Field, ConfigDict
from app.api.selections import Scope, selected, import_selection

from app.connectors.drive import Drive
from app.search.drive import sync, load, retrieve, answer

router = APIRouter()
sync_lock = Lock()


class Question(Scope):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    include_passages: bool = False
    query: str = Field(min_length=2, max_length=500)
    folder: str | None = None
    file_name: str | None = None


def connect():
    try:
        return Drive()
    except (KeyError, OSError, ValueError, ImportError) as exc:
        raise HTTPException(503, "Check Drive dependencies, folder ID and service account configuration.") from exc


@router.get("/drive-status")
def drive_status():
    """Report local setup only. No API calls or credential values."""
    missing = []
    try:
        from google.auth.transport.requests import AuthorizedSession  # noqa: F401
        from google.oauth2.service_account import Credentials  # noqa: F401
    except ImportError:
        missing.append("Install google-auth[requests] in the server environment.")
    if not os.getenv("GOOGLE_APPLICATION_CREDENTIALS"):
        missing.append("Set GOOGLE_APPLICATION_CREDENTIALS to the service account JSON path.")
    if not os.getenv("DRIVE_FOLDER_ID"):
        missing.append("Set DRIVE_FOLDER_ID to the shared folder ID.")
    if missing:
        return {"ready": False, "indexed": 0, "steps": missing}
    try:
        drive = connect()
    except HTTPException:
        return {"ready": False, "indexed": 0, "steps": [
            "Check the folder ID and the service account JSON file."]}
    drive.session.close()
    return {"ready": True, "indexed": len(load(drive.identity)), "steps": []}


@router.post("/sync-drive")
def sync_drive(files: list[UploadFile] | None = File(None), metadata: str | None = Form(None)):
    """Sync a shared folder, or index an explicit Google Picker multipart selection."""
    if files is not None or metadata is not None:
        if not files or not metadata:
            raise HTTPException(422, "Provide both files and Drive metadata.")
        return import_selection(files, metadata)
    if not sync_lock.acquire(blocking=False):
        raise HTTPException(409, "Sync already running")
    try:
        drive = connect()
        try:
            return sync(drive)
        finally:
            drive.session.close()
    except HTTPException:
        raise
    except Exception as exc:
        logging.error("Drive sync failed: %s", type(exc).__name__)
        raise HTTPException(502, "Sync failed. Check Drive access and the embedding server.") from exc
    finally:
        sync_lock.release()


def documents(scope):
    if scope.selection:
        docs = selected(scope.selection)
    else:
        drive = connect()
        drive.session.close()
        docs = load(drive.identity)
    if not docs:
        raise HTTPException(409, "No indexed documents. Run /sync-drive first.")
    if scope.doc_ids:
        if set(scope.doc_ids) - docs.keys():
            raise HTTPException(409, "A selected file is missing. Choose files again.")
        docs = {key: docs[key] for key in scope.doc_ids}
    return docs


@router.get("/drive-files")
def drive_files():
    return [{"id": key, "name": doc["file_name"], "folder": doc["folder"]}
            for key, doc in documents(Scope()).items()]


@router.post("/ask")
def ask(body: Question):
    docs = documents(body)
    try:
        rows = retrieve(docs, body.query, body.folder, body.file_name, local=bool(body.selection))
    except ImportError as exc:
        raise HTTPException(503, "Install faiss-cpu or set SEARCH_BACKEND=numpy.") from exc
    result = answer(rows, body.query)
    if body.include_passages:
        return {**result, "passages": [
            {key: row[key] for key in ("file_name", "page", "chunk_text")} for row in rows
        ]}
    return result
