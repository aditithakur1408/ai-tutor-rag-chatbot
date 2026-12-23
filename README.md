# AI Tutor: RAG chatbot with image retrieval

## Run
    ollama pull llama3.2:3b
    ollama pull nomic-embed-text
    python -m venv .venv
    source .venv/bin/activate        # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    # copy the 6 PNG diagrams into static/images/
    uvicorn app.main:app --reload    # open http://127.0.0.1:8000

Without Ollama, `FAKE_MODELS=1` tests the plumbing only. Tests: `python -m pytest`.

## Pipeline
- Upload: PDF, two-column text extraction and cleanup, chunks (~140 words, ~30 overlap), embeddings, `data/<topicId>/`.
- Chat: embed question, cosine similarity, top 4, refuse if best < `MIN_SIM` (0.45), else LLM answers from the chunks.
- Each upload gets a new topicId (no deduplication).

## Image retrieval
Title, keywords and description are embedded. Score = 0.6 × question similarity + 0.4 × answer similarity
+ 0.03 per matching keyword. The best image is returned only if the score is at least `IMG_MIN_SIM` (0.50)
and the answer was not a refusal.

## Prompts
The system prompt is `SYSTEM` in `app/rag.py`. User template:

    CONTEXT:
    [pages | section] chunk text ...
    QUESTION: <question>
    ANSWER:

## API
    curl -F file=@Sound.pdf localhost:8000/upload
    curl -H "Content-Type: application/json" -d '{"topicId":"ID","question":"What is an echo?"}' localhost:8000/chat
    curl localhost:8000/images/ID

Errors: 400 bad file or id, 404 unknown topic, 413 too large, 422 no text or bad question, 503 model unavailable.

## Evaluation
Run `python -m scripts.eval Sound.pdf` and record real results here.

| Setting | Chunks | Answer gating | Image accuracy |
|---|---|---|---|
| 80 words | | | |
| 140 words | | | |
| 250 words | | | |

## Limitations
No OCR, no follow-up memory, English only. The injection filter is a simple pattern and can be bypassed.
