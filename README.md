# AI Tutor | Google Drive Q&A

[Watch the AI Tutor demo (MP4, 53 seconds)](https://raw.githubusercontent.com/aditithakur1408/ai-tutor-rag-chatbot/main/AI-Tutor-Walkthrough.mp4)

The walkthrough shows how to search multiple files, check page references and play Bloom Quiz.

AI Tutor is a single-user FastAPI app for studying local files and Google Drive documents. Open `/` for the tutor, `/drive` for My sources or `/docs` for API details.

## Studying with files

Use **Add files** or drag in PDFs and UTF-8 text files (100 MB each). The browser extracts text using the bundled PDF.js reader and stores it in the current tab. Scans need OCR first. Large files may require reimport after a refresh. My sources filters by filename and controls which files are searched. Removing a local file leaves earlier answers in history.

Local search ranks passages by query word overlap. Passage-only mode searches in the browser. AI mode sends up to five matching passages to the server for an answer and falls back to excerpts when the model is unavailable. Bloom Quiz sends up to 100 excerpts to the server. With no active source, chat uses sample fluid mechanics notes. The original single-PDF embedding API remains available separately.

Google Drive uses its own selection and embedding search. Click an active group of newly imported Drive files to narrow it to a subset while the server session is active. Local and Drive selections are separate.

## Local setup

Use Python 3.12 and a running Ollama server. Keep the service on localhost with one worker. Anyone who can reach the API can query the same documents.

1. Enable Google Drive API in a Google Cloud project. Create a service account and store its JSON key outside the repository. Share only the intended folder with the service account email as Viewer.
2. For the assignment, create Nimbus_RAG_Test and upload the contents of drive_upload with its subfolders. Convert both DOCX files to native Google Docs and remove their originals. Keep sync_changes outside the shared folder. Copy the ID following /folders/ in the folder URL.
3. Run these commands from the repository root after replacing both placeholders.

```sh
python3.12 -m venv .venv312
source .venv312/bin/activate
pip install -r requirements.txt
ollama pull nomic-embed-text
ollama pull llama3.2:3b
export GOOGLE_APPLICATION_CREDENTIALS="$HOME/secrets/nimbus.json"
export DRIVE_FOLDER_ID="YOUR_FOLDER_ID"
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

In another terminal run

```sh
curl -X POST http://127.0.0.1:8000/sync-drive
curl http://127.0.0.1:8000/ask -H 'Content-Type: application/json' -d '{"query":"What is our refund policy?"}'
curl http://127.0.0.1:8000/ask -H 'Content-Type: application/json' -d '{"query":"What are our company policies on compliance?","folder":"Policies","file_name":"Compliance_Policy"}'
```

Both filters are optional. Use the exact case-sensitive relative folder path and actual Drive filename. A missing index returns 409, invalid input returns 422 and a missing configuration returns 503. Review skipped files after each sync.

## Architecture

- **app/connectors** lists paginated folders using read-only service account access. PDFs and text download directly. Native Docs export to plain text. Folder names Archive and Restricted are excluded at every depth for this dataset.
- **app/processing** handles PDF pages, UTF-8 and Latin-1 text, normalizes whitespace, labels Nimbus expense rows and removes known instruction patterns. Chunks stay within pages with a 180-word cap, sentence boundary preference and 32-word overlap. Images, empty files, locked or corrupt PDFs, scans without text and files over 20 MiB are skipped. No OCR.
- **app/embedding** uses normalized Nomic vectors. A worker embeds batches of up to 24 while later files download. The HTTP request waits for completion.
- **app/search** stores text, vectors, page, version, folder, file_name and source in a local JSON snapshot keyed by Drive doc_id. A full listing reuses unchanged versions and drops missing IDs. A successful sync atomically replaces the snapshot. Failed listings retain the previous data. Re-sync after access changes. Until then stale data can remain searchable. Changing the folder, service account email, embedding model name or fake mode invalidates reuse.
- **app/api** exposes POST /sync-drive and POST /ask. Filtering precedes FAISS inner-product search. The exact index is rebuilt in memory per query for this small dataset. Keyword coverage and identifier matches adjust vector ranking. Up to four passages go to Llama. The server maps valid citation numbers to unique filenames. Insufficient evidence or invalid citations yield a refusal. Citation checks cannot guarantee factual accuracy and pattern filtering cannot prevent every injection.

## Reproducible checks

```sh
python -m pytest -q
FAKE_MODELS=1 SEARCH_BACKEND=numpy python -m scripts.nimbus ../nimbus_sample_data.zip
# With Ollama and FAISS installed, evaluate the same local archive with real models
python -m scripts.nimbus ../nimbus_sample_data.zip
```

The archive runner uses a temporary index, reads DOCX XML locally to simulate Docs export, runs all 11 questions before and after changes, and checks the refund window. The offline run uses hashed test vectors, NumPy and verbatim excerpts. It asserts the expected file and supporting text or absence of results for each of the 22 cases. The scanned vendor agreement needs OCR, so the payment question returns no evidence. It does not measure LLM quality or exercise Google authentication.

| Offline run | Indexed | Reused | Removed | Newly embedded chunks |
| --- | ---: | ---: | ---: | ---: |
| Initial | 8 | 0 | 0 | 38 |
| Unchanged | 8 | 8 | 0 | 0 |
| Edit, rename and delete | 7 | 6 | 1 | 1 |

For “When are supplier deliveries?” the offline API returned

```json
{"answer":"[test excerpt] Subject: Delivery schedule Deliveries arrive every Tuesday and Friday.","sources":["Supplier_Email.txt"]}
```

For “What is the CEO's salary?” it returned

```json
{"answer":"I couldn't find that in the indexed documents.","sources":[]}
```

To verify live sync, replace Policies/Refund_Policy.pdf using Manage versions, rename IT_Security_SOP.txt to SOP-SEC-014.txt and trash the Leave_Policy Google Doc. Repeat /sync-drive. Check that the refund window changes from 14 to 10 days, the laptop answer cites the new filename and the removed leave policy is no longer retrieved. Drive may increment the version for renames.

## Docker on Mac

With the same environment variables and Ollama reachable from Docker Desktop, run

```sh
docker build -t tutor-drive .
docker run --rm -p 127.0.0.1:8000:8000 -e DRIVE_FOLDER_ID \
  -e GOOGLE_APPLICATION_CREDENTIALS=/run/key.json \
  -v "$GOOGLE_APPLICATION_CREDENTIALS:/run/key.json:ro" \
  -e DATA_DIR=/storage -v tutor-data:/storage tutor-drive
```

## Original single-PDF tutor

### Pipeline
- Upload: PDF, two-column text extraction and cleanup, chunks (~140 words, ~30 overlap), embeddings, `data/<topicId>/`.
- Chat: embed question, cosine similarity, top 4, refuse if best < `MIN_SIM` (0.45), else LLM answers from the chunks.
- Each upload gets a new topicId (no deduplication).

### Image retrieval
Title, keywords and description are embedded. Score = 0.6 × question similarity + 0.4 × answer similarity
+ 0.03 per matching keyword. The best image is returned only if the score is at least `IMG_MIN_SIM` (0.50)
and the answer was not a refusal.

### Prompts
The system prompt is `SYSTEM` in `app/rag.py`. User template:

    CONTEXT:
    [pages | section] chunk text ...
    QUESTION: <question>
    ANSWER:

### API
    curl -F file=@Sound.pdf localhost:8000/upload
    curl -H "Content-Type: application/json" -d '{"topicId":"ID","question":"What is an echo?"}' localhost:8000/chat
    curl localhost:8000/images/ID

Errors: 400 bad file or id, 404 unknown topic, 413 too large, 422 no text or bad question, 503 model unavailable.

### Evaluation
For a separate single-PDF evaluation, run `python -m scripts.eval Sound.pdf` with your own textbook.

### Limitations
No OCR, no follow-up memory, English only. The injection filter is a simple pattern and can be bypassed.

## Select individual Google Drive files

There are two independent options. After a service account sync, choose **Select synced files** to filter by name or folder and select documents. Both /ask and /quiz check the requested document IDs. Removed IDs fail instead of silently expanding the search.

For a personal account, enable Google Picker API and Google Drive API in one Google Cloud project. Configure the OAuth consent screen, add your account as a test user if needed, and create a Web application client. Register the exact JavaScript origin you use, such as http://localhost:8000. Create a browser key restricted to the Picker API and your site's HTTP referrer. Set these environment variables in the shell that starts FastAPI.

    export GOOGLE_PICKER_CLIENT_ID="YOUR_WEB_CLIENT_ID.apps.googleusercontent.com"
    export GOOGLE_PICKER_PROJECT_NUMBER="YOUR_NUMERIC_PROJECT_NUMBER"
    export GOOGLE_PICKER_BROWSER_KEY="YOUR_RESTRICTED_BROWSER_KEY"
    .venv/bin/python -m uvicorn app.main:app --reload

The configuration endpoint exposes these three browser values. Never supply a client secret or service account key here. Choose Google Drive → Choose files from Drive. The browser requests drive.file access, exports Google Docs to text and sends selected content to the local server. Up to ten files per selection, 20 MiB each. The browser posts selected files and metadata to `POST /sync-drive` as multipart form data. These copies use a single-worker memory cache with FAISS search and a NumPy fallback when FAISS is unavailable. Calling the same endpoint without a body syncs the configured service account folder. They expire after two hours, eight newer selections, or a server restart. Expired entries are pruned on access. Reselect edited files to refresh them. Chats can still contain previous responses until cleared.
