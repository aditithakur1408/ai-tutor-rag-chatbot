import logging
from threading import Lock

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, ConfigDict

from app.connectors.drive import Drive
from app.search.drive import sync, load, retrieve, answer

router = APIRouter()
sync_lock = Lock()


class Question(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    query: str = Field(min_length=2, max_length=500)
    folder: str | None = None
    file_name: str | None = None


def connect():
    try:
        return Drive()
    except (KeyError, OSError, ValueError, ImportError) as exc:
        raise HTTPException(503, "Check Drive dependencies, folder ID and service account configuration.") from exc


@router.post("/sync-drive")
def sync_drive():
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


@router.post("/ask")
def ask(body: Question):
    drive = connect()
    drive.session.close()
    docs = load(drive.identity)
    if not docs:
        raise HTTPException(409, "No indexed documents. Run /sync-drive first.")
    try:
        rows = retrieve(docs, body.query, body.folder, body.file_name)
    except ImportError as exc:
        raise HTTPException(503, "Install faiss-cpu or set SEARCH_BACKEND=numpy.") from exc
    return answer(rows, body.query)
