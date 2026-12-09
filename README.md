# DocChat AI: chat with your documents

A full-stack **RAG (Retrieval-Augmented Generation)** web app. Users sign up, upload PDF, DOCX, TXT or MD files, and ask questions in plain English. Answers come with **citations** (document and page) so every claim can be verified.

**Stack:** Django + DRF + JWT + MySQL, FastAPI (RAG service), React + Vite + Tailwind, Docker.

---

## Features

**Product**
- Landing page, sign up, log in (JWT), protected app
- Upload documents with drag and drop (PDF, DOCX, TXT, MD, up to 10 MB, 25 per user)
- Chat with all your documents or only the ones you select
- Answers with clickable citations `[1] filename, p.3` that reveal the exact passage
- Chat history, follow-up questions that remember context, delete chats and documents
- Mobile-friendly layout, loading states, clear error messages

**Engineering**
- Private data: every document and chat is scoped to its owner (other users get 404)
- Service-to-service auth between Django and FastAPI with a shared key
- Rate limiting on the ask and auth endpoints
- Works **without an API key** (extractive fallback) and upgrades to Claude answers when a key is set
- Automated tests for the API and the RAG pipeline

---

## Architecture

```
React (5175) --/api--> Django DRF (8020) --X-Service-Key--> FastAPI RAG (8021) --> Claude API
                          |                                     |
                        MySQL                            chunk files (JSON)
                (users, documents, chats)
```

| Service | Responsibility |
|---|---|
| **Django** | Auth, users, file upload, text extraction (pypdf, python-docx), chats and messages, permissions |
| **FastAPI** | Chunking, indexing, retrieval, answer generation with citations |
| **React** | UI: landing, auth, chat, document manager |

### How the RAG pipeline works
1. **Ingest:** Django extracts text per page and sends it to FastAPI. The text is split into ~900 character chunks with 150 characters of overlap, cutting at sentence boundaries. Chunks are stored with their page number.
2. **Retrieve:** for a question, FastAPI scores every chunk from the selected documents with **TF-IDF (unigrams and bigrams) cosine similarity** and keeps the top 5. Short follow-ups ("and for refunds?") are combined with the previous question first.
3. **Generate:** the top chunks are sent to Claude with strict instructions: answer **only** from the numbered context, cite as `[1]`, and say "not found" instead of guessing.
4. **Fallback:** without an API key (or if the call fails), the service returns the best matching sentences with citations (`mode: extractive`).

> **Honest note on retrieval:** TF-IDF matches *words*, not *meaning*, so it works offline with no model download but can miss paraphrases. See "Upgrade to vector search" below for the production path.

---

## Project structure
```
docchat-ai/
├── backend/            Django + DRF
│   ├── config/         settings, urls
│   └── core/           models, views, serializers, extract.py, ai.py, tests.py
├── rag_service/        FastAPI
│   ├── main.py         ingest, retrieve, generate
│   └── test_rag.py     pipeline tests
├── frontend/src/
│   ├── pages/          Landing, Auth, Chat, Documents
│   ├── components/     Layout (sidebar), Logo
│   ├── api.js          fetch wrapper with JWT
│   └── auth.jsx        auth context
├── docker-compose.yml
└── .env.example
```

---

## Installation

### Option A: Docker (easiest, uses MySQL)
Requires Docker Desktop.
```bash
cp .env.example .env            # Windows PowerShell: copy .env.example .env
# optional: put your ANTHROPIC_API_KEY in .env
docker compose up --build
```
Open **http://localhost:5175**.

### Option B: Manual (no Docker, SQLite)
Requires **Python 3.10+** and **Node 20 or 22 LTS**. Use three terminals.

**1. RAG service**
```bash
cd rag_service
python -m venv venv
venv\Scripts\activate            # macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
# optional, for real AI answers:
#   Windows:  set ANTHROPIC_API_KEY=sk-ant-...      macOS/Linux: export ANTHROPIC_API_KEY=sk-ant-...
uvicorn main:app --port 8021 --reload
```

**2. Backend**
```bash
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 8020
```

**3. Frontend**
```bash
cd frontend
npm install
npm run dev
```
Open **http://localhost:5175**, create an account, upload a document, and ask a question.

### Using MySQL in manual mode
```sql
CREATE DATABASE docchat CHARACTER SET utf8mb4;
```
```bash
# set before migrate/runserver (Windows: use `set` instead of `export`)
export DB_ENGINE=mysql DB_NAME=docchat DB_USER=root DB_PASSWORD=yourpass DB_HOST=127.0.0.1
python manage.py migrate
```

---

## Configuration (environment variables)
| Variable | Used by | Default | Purpose |
|---|---|---|---|
| `ANTHROPIC_API_KEY` | RAG service | empty | Enables Claude answers. Empty means extractive mode |
| `AI_MODEL` | RAG service | `claude-sonnet-5-5` | Claude model name |
| `AI_SERVICE_KEY` | Django and RAG | `dev-service-key` | Shared secret between the two services. **Change in production** |
| `AI_SERVICE_URL` | Django | `http://localhost:8021` | Where the RAG service runs |
| `SECRET_KEY` | Django | dev value | Django secret. **Change in production** |
| `DEBUG` | Django | `1` | Set to `0` in production |
| `DB_ENGINE`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | Django | SQLite | Use `DB_ENGINE=mysql` for MySQL |
| `DATA_DIR` | RAG service | `./data` | Where chunk files are stored |

---

## API reference
All endpoints are under `/api` and need `Authorization: Bearer <token>` except register and login.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/register/` | `{username, email, password}` |
| POST | `/auth/login/` | Returns `access` and `refresh` tokens |
| GET | `/auth/me/` | Current user |
| GET / POST | `/documents/` | List / upload (multipart field `file`) |
| DELETE | `/documents/{id}/` | Delete document and its index |
| GET / POST | `/conversations/` | List / create `{document_ids: []}` |
| GET / PATCH / DELETE | `/conversations/{id}/` | Read with messages / change title or scope / delete |
| POST | `/conversations/{id}/ask/` | `{question}` returns `{user, assistant}` with `sources` |

RAG service (internal, needs `X-Service-Key`): `POST /ingest`, `POST /chat`, `DELETE /documents/{id}`, `GET /health`. Interactive docs at `http://localhost:8021/docs` (send the header from the docs page's Authorize or use curl).

---

## Tests
```bash
cd backend && python manage.py test            # auth, upload validation, privacy, ask flow
cd rag_service && pip install pytest httpx && pytest -q   # chunking, retrieval, citations
cd frontend && npm run build                   # compile check
```

---

## Troubleshooting
- **Upload shows "Not indexed: RAG service error"**: the RAG service (port 8021) is not running. Start it, then delete and re-upload the document.
- **"No readable text found"**: the PDF is a scan (images). OCR is not included yet.
- **Answers say "Basic mode"**: no `ANTHROPIC_API_KEY` is set on the RAG service. Set it and restart that service.
- **Windows: `ERR_DLOPEN_FAILED` / "not a valid Win32 application" from rollup**: delete `node_modules` and `package-lock.json`, run `npm cache clean --force`, use Node 22 LTS (x64), then `npm install`.
- **Port already in use**: change the port in the command, and in `frontend/vite.config.js` (`VITE_API_TARGET`) if you move the backend.
- **MySQL connection refused in Docker**: wait for the database healthcheck, then run `docker compose up` again.

---

## Security notes
- Passwords are hashed by Django; sessions use short-lived JWTs.
- Documents and chats are filtered by owner on every query.
- Uploads are limited by type, size and count. Rate limits protect login and ask endpoints.
- Before going public: set `DEBUG=0`, strong `SECRET_KEY` and `AI_SERVICE_KEY`, restrict `CORS_ALLOW_ALL_ORIGINS` and `ALLOWED_HOSTS`, serve over HTTPS, and keep the RAG service on a private network.

---

## Upgrade to vector search (recommended next step)
Replace `retrieve()` in `rag_service/main.py`:
1. Create embeddings for each chunk at ingest (OpenAI/Voyage embeddings API, or `sentence-transformers` locally).
2. Store them in **Qdrant, Chroma or pgvector** instead of JSON files.
3. At query time, embed the question and search top-k. Optionally combine with TF-IDF for hybrid search.
The rest of the app does not change, because `retrieve()` returns the same structure.

## Roadmap
Streaming answers (SSE), OCR for scanned PDFs, background ingestion with Celery + Redis, answer feedback (thumbs up/down) and evaluation, shareable chats, per-user usage limits, deployment with CI.

## Interview talking points
- Why RAG instead of fine-tuning, and how citations reduce hallucination
- Chunk size and overlap trade-offs
- Lexical (TF-IDF) vs semantic (embeddings) retrieval and hybrid search
- Why the AI logic is a separate microservice, and how the services authenticate
- How user data isolation is enforced
- How you would scale ingestion (queues) and storage (vector DB)
# DocChat_Ai
