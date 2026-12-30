import os
import tempfile
import uuid
import httpx
from fastapi import Body, FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator
from app.api.drive import router, documents
from app.api import selections
from app import chunker, config, extract, images, rag, store

app = FastAPI(title="AI Tutor")
app.include_router(router)
app.include_router(selections.router)
app.mount("/static", StaticFiles(directory="static"), name="static")
IMAGES = images.load_images()


@app.exception_handler(httpx.HTTPError)
def model_error(request, error):
    message = "The model server is not responding. Check that Ollama is running and models are pulled."
    return JSONResponse({"detail": message}, status_code=503)


@app.get("/drive", include_in_schema=False)
@app.get("/")
def home():
    return FileResponse("static/index.html")


@app.post("/upload")
def upload(file: UploadFile = File(...)):
    limit = config.MAX_PDF_MB * 1024 * 1024
    data = file.file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"PDF larger than {config.MAX_PDF_MB} MB")
    if not data.startswith(b"%PDF"):
        raise HTTPException(400, "File is not a real PDF")
    with tempfile.TemporaryDirectory() as temp:
        path = os.path.join(temp, "upload.pdf")
        with open(path, "wb") as f:
            f.write(data)
        try:
            pages = extract.extract_pages(path)
        except ValueError as error:
            raise HTTPException(422, str(error))
    chunks = chunker.chunk_pages(pages)
    if not chunks:
        raise HTTPException(422, "No usable text found")
    topic_id = uuid.uuid4().hex[:12]
    store.save(topic_id, chunks, rag.embed_chunks(chunks))
    return {"topicId": topic_id, "pages": len(pages), "chunks": len(chunks)}


class ChatRequest(BaseModel):
    topicId: str
    question: str = Field(max_length=500)

    @field_validator("question")
    @classmethod
    def not_blank(cls, value):
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Question is too short")
        return value


def load_topic(topic_id):
    try:
        topic = store.load(topic_id)
    except ValueError:
        raise HTTPException(400, "Invalid topicId")
    if topic is None:
        raise HTTPException(404, "Unknown topicId. Upload a PDF first.")
    return topic


@app.post("/chat")
def chat(body: ChatRequest):
    chunks, vectors = load_topic(body.topicId)
    result = rag.answer(body.question, chunks, vectors)
    image = None
    if result["grounded"] and IMAGES:
        image = images.pick_image(body.question, result, IMAGES, images.build_index(IMAGES))
    return {"answer": result["answer"], "image": image, "sources": result["sources"],
            "debug": {"top_score": round(result["top_score"], 3)}}


@app.get("/images/{topic_id}")
def list_images(topic_id: str):
    load_topic(topic_id)
    return [{**i, "url": "/static/images/" + i["filename"]} for i in IMAGES]


class QuizRequest(selections.Scope):
    topicId: str | None = Field(default=None, pattern=r"^[a-f0-9]{12}$")
    drive: bool = False


@app.post("/quiz")
def quiz(body: QuizRequest):
    from app.processing.quiz import make_quiz

    if bool(body.topicId) == body.drive:
        raise HTTPException(422, "Choose a single source.")
    if body.drive:
        docs = documents(body)
        passages = ((row["chunk_text"], doc["file_name"] + " · p. " + str(row["page"]))
                    for doc in docs.values() for row in doc["rows"])
    else:
        chunks, _ = load_topic(body.topicId)
        passages = ((chunk["text"], "Pages " + ", ".join(map(str, chunk["pages"]))) for chunk in chunks)
    questions = make_quiz(passages)
    if not questions:
        raise HTTPException(422, "Try a longer English passage with complete sentences.")
    return {"questions": questions}


class Passage(BaseModel):
    file_name: str = Field(min_length=1, max_length=500)
    page: int = Field(ge=1)
    chunk_text: str = Field(min_length=1, max_length=2000)


class LibraryQuestion(ChatRequest):
    topicId: str = "local"
    passages: list[Passage] = Field(min_length=1, max_length=5)


@app.post("/library-answer")
def library_answer(body: LibraryQuestion):
    from app.search.drive import answer
    result = answer([p.model_dump() for p in body.passages], body.question)
    if result["sources"] and IMAGES:
        try:
            result["image"] = images.pick_image(
                body.question, {**result, "grounded": True}, IMAGES, images.build_index(IMAGES))
        except httpx.HTTPError:
            result["image"] = None
    return result


@app.post("/library-quiz")
def library_quiz(passages: list[Passage] = Body(min_length=1, max_length=100)):
    from app.processing.quiz import make_quiz
    questions = make_quiz((p.chunk_text, f"{p.file_name} · p. {p.page}") for p in passages)
    if not questions:
        raise HTTPException(422, "Choose longer notes with complete sentences for a quiz.")
    return {"questions": questions}
