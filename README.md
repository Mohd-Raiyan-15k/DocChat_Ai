# DocChat AI

**Chat with your documents.** Upload PDFs, Word files or text, ask questions in plain English, and get answers with **page-level citations** you can verify.

DocChat AI is a full-stack **Retrieval-Augmented Generation (RAG)** application. Instead of searching through long documents by hand, users ask a question and get a short answer along with the exact passages it came from.

**Stack:** Django + DRF + JWT + MySQL, FastAPI (RAG service), React + Vite + Tailwind, Docker.

<!-- Add your own screenshots to docs/screenshots/ and keep these links -->

> **Live demo:** _add your deployed link here_

---

## Table of contents

- [Features](#features)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [How the RAG pipeline works](#how-the-rag-pipeline-works)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [Using the app](#using-the-app)
- [API reference](#api-reference)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Security](#security)
- [Design decisions and limitations](#design-decisions-and-limitations)
- [Roadmap](#roadmap)
- [Troubleshooting](#troubleshooting)
- [License](#license)
- [Author](#author)

---

## Features

**For users**

- Sign up and log in with secure JWT authentication
- Drag-and-drop upload of **PDF, DOCX, TXT and Markdown** files (up to 10 MB each)
- Ask questions in natural language and get answers with **clickable citations** (`[1] report.pdf, p.4`) that reveal the source passage
- Follow-up questions that remember the conversation
- Choose which documents a chat searches, or search all of them
- Chat history, copy answer, delete chats and documents
- Responsive layout with loading states and clear error messages

**For engineering quality**

- **Microservice split:** Django handles users, data and files; a separate FastAPI service handles retrieval and generation
- **Private by design:** every document and chat is filtered by owner, so other users cannot read it
- **Service-to-service authentication** with a shared key
- **Rate limiting** on login/register and on the ask endpoint
- **Graceful degradation:** works with no API key (returns the best matching passages) and upgrades to full AI answers when a key is set
- Automated tests for the API and for the RAG pipeline
- One-command setup with Docker Compose

---

## Tech stack

| Layer        | Technology                                           |
| ------------ | ---------------------------------------------------- |
| Frontend     | React 18, Vite, React Router, Tailwind CSS           |
| API backend  | Python, Django, Django REST Framework, SimpleJWT     |
| RAG service  | FastAPI, scikit-learn (TF-IDF), Anthropic Claude API |
| Database     | MySQL 8 (Docker) or SQLite (quick local start)       |
| File parsing | pypdf, python-docx                                   |
| DevOps       | Docker, Docker Compose                               |

---

## Architecture

```mermaid
flowchart LR
  A["React + Tailwind<br/>:5175"] -->|"REST + JWT"| B["Django REST Framework<br/>:8020"]
  B --> C[("MySQL / SQLite<br/>users, documents, chats")]
  B -->|"X-Service-Key"| D["FastAPI RAG service<br/>:8021"]
  D --> E[("Chunk store<br/>JSON files")]
  D -.->|"optional"| F["Claude API"]
```

**What happens when a user asks a question**

```mermaid
sequenceDiagram
  participant U as User (React)
  participant D as Django API
  participant R as FastAPI RAG
  participant L as Claude API
  U->>D: POST /conversations/{id}/ask
  D->>D: Verify JWT, owner and selected documents
  D->>R: POST /chat (question, doc_ids, history)
  R->>R: Retrieve top 5 chunks (TF-IDF)
  R->>L: Question + numbered context
  L-->>R: Answer with [1][2] citations
  R-->>D: Answer + sources
  D-->>U: Saved messages with sources
```

---

## How the RAG pipeline works

1. **Ingest.** Django extracts text page by page and sends it to the RAG service. The text is split into chunks of about 900 characters with 150 characters of overlap, cut at sentence boundaries where possible. Each chunk keeps its page number.
2. **Retrieve.** The question is compared against every chunk in the selected documents using **TF-IDF with unigrams and bigrams** and cosine similarity. The top 5 chunks are kept. Short follow-ups such as "what about refunds?" are combined with the previous question first.
3. **Generate.** The chunks are sent to Claude as numbered context with strict instructions: answer only from the context, cite sources like `[1]`, and say so when the answer is not in the documents.
4. **Fallback.** With no API key, or if the call fails, the service returns the best matching sentences with citations (`mode: extractive`).

---

## Getting started

### Prerequisites

- **Docker Desktop** (for the easy route), or
- **Python 3.10+** and **Node.js 20 or 22 LTS** (for the manual route)

### Option A: Docker (recommended)

```bash
git clone https://github.com/<your-username>/docchat-ai.git
cd docchat-ai
cp .env.example .env          # Windows PowerShell: copy .env.example .env
# Optional: add your ANTHROPIC_API_KEY to .env for full AI answers
docker compose up --build
```

Open **http://localhost:5175**.

### Option B: Manual setup (SQLite, no Docker)

Run each block in its own terminal.

**1. RAG service**

```bash
cd rag_service
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
export ANTHROPIC_API_KEY=sk-ant-...   # optional. Windows: set ANTHROPIC_API_KEY=...
uvicorn main:app --port 8021 --reload
```

**2. Backend**

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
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

Open **http://localhost:5175**.

**Use MySQL instead of SQLite (manual mode)**

```sql
CREATE DATABASE docchat CHARACTER SET utf8mb4;
```

```bash
export DB_ENGINE=mysql DB_NAME=docchat DB_USER=root DB_PASSWORD=yourpass DB_HOST=127.0.0.1
python manage.py migrate
```

---

## Configuration

| Variable                                                  | Service     | Default                 | Description                                                     |
| --------------------------------------------------------- | ----------- | ----------------------- | --------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`                                       | RAG         | empty                   | Enables Claude answers. Empty means extractive mode             |
| `AI_MODEL`                                                | RAG         | `claude-sonnet-5-5`     | Claude model used for answers                                   |
| `AI_SERVICE_KEY`                                          | Django, RAG | `dev-service-key`       | Shared secret between the two services. Change it in production |
| `AI_SERVICE_URL`                                          | Django      | `http://localhost:8021` | Address of the RAG service                                      |
| `SECRET_KEY`                                              | Django      | dev value               | Django secret key. Change it in production                      |
| `DEBUG`                                                   | Django      | `1`                     | Set to `0` in production                                        |
| `DB_ENGINE`                                               | Django      | SQLite                  | Set to `mysql` to use MySQL                                     |
| `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST`, `DB_PORT` | Django      | see settings            | MySQL connection                                                |
| `DATA_DIR`                                                | RAG         | `./data`                | Where chunk files are stored                                    |

Never commit your real `.env`. It is already listed in `.gitignore`.

---

## Using the app

1. Open the site and click **Get started free** to create an account.
2. Go to **My documents** and upload one or more files.
3. Wait for the status to show **ready**.
4. Start a **New chat** and ask a question, for example "What is the refund period?".
5. Click a citation chip such as `[1] policy, p.1` to read the exact passage used.
6. Use **Searching in** at the top of the chat to limit the question to specific documents.

---

## API reference

All endpoints are under `/api`. Send `Authorization: Bearer <access_token>` on every request except register and login.

| Method               | Endpoint                   | Description                                                                    |
| -------------------- | -------------------------- | ------------------------------------------------------------------------------ |
| POST                 | `/auth/register/`          | Create account: `{username, email, password}`                                  |
| POST                 | `/auth/login/`             | Returns `access` and `refresh` tokens                                          |
| GET                  | `/auth/me/`                | Current user                                                                   |
| GET                  | `/documents/`              | List your documents                                                            |
| POST                 | `/documents/`              | Upload (multipart field `file`)                                                |
| DELETE               | `/documents/{id}/`         | Delete a document and its index                                                |
| GET / POST           | `/conversations/`          | List chats / create `{document_ids: []}`                                       |
| GET / PATCH / DELETE | `/conversations/{id}/`     | Read with messages / change title or scope / delete                            |
| POST                 | `/conversations/{id}/ask/` | `{question}` returns the user message and the assistant message with `sources` |

**Example**

```bash
TOKEN=$(curl -s -X POST localhost:8020/api/auth/login/ \
  -H 'Content-Type: application/json' \
  -d '{"username":"demo","password":"secret12"}' | python -c 'import sys,json;print(json.load(sys.stdin)["access"])')

curl -X POST localhost:8020/api/documents/ -H "Authorization: Bearer $TOKEN" -F file=@policy.pdf
```

The RAG service has internal endpoints (`/ingest`, `/chat`, `/documents/{id}`, `/health`) that require the `X-Service-Key` header. It should not be exposed to the public internet.

---

## Project structure

```
docchat-ai/
├── backend/                 Django + DRF
│   ├── config/              settings, urls, wsgi
│   └── core/
│       ├── models.py        Document, Conversation, Message
│       ├── views.py         auth, upload, chats, ask endpoint
│       ├── serializers.py
│       ├── extract.py       PDF / DOCX / TXT text extraction
│       ├── ai.py            client for the RAG service
│       └── tests.py
├── rag_service/             FastAPI
│   ├── main.py              ingest, retrieve, generate
│   └── test_rag.py
├── frontend/
│   └── src/
│       ├── pages/           Landing, Auth, Chat, Documents
│       ├── components/      Layout, Logo
│       ├── api.js           fetch wrapper with JWT
│       └── auth.jsx         auth context
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Testing

```bash
# Backend: auth, upload validation, data isolation, ask flow
cd backend && python manage.py test

# RAG service: chunking, retrieval, citations, deletion
cd rag_service && pip install pytest httpx && pytest -q

# Frontend: production build check
cd frontend && npm run build
```

---

## Security

- Passwords are hashed by Django. Access uses short-lived JWTs.
- Every query on documents and chats is filtered by the logged-in owner.
- Uploads are limited by file type, size (10 MB) and count (25 per user).
- Rate limits: 40 questions per minute and 30 auth requests per minute per client.
- Django and the RAG service authenticate each other with a shared service key.

**Before deploying publicly:** set `DEBUG=0`, use strong values for `SECRET_KEY` and `AI_SERVICE_KEY`, restrict `ALLOWED_HOSTS` and CORS (`CORS_ALLOW_ALL_ORIGINS` is open for development), serve over HTTPS, and keep the RAG service on a private network.

---

## Design decisions and limitations

| Decision                            | Why                                                         | Trade-off                                                          |
| ----------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------ |
| Separate FastAPI service for RAG    | AI logic can scale and change independently of the main app | Two services to run and secure                                     |
| TF-IDF retrieval by default         | Runs offline, no model download, no extra cost              | Matches words, not meaning, so paraphrased questions can be missed |
| Chunk files stored as JSON          | Simple and easy to inspect                                  | Not suited to large scale or multiple RAG instances                |
| Synchronous ingestion during upload | Simple, immediate "ready" status                            | Large files make the upload request slower                         |
| Extractive fallback                 | App stays useful without an API key                         | Answers are matching sentences, not written summaries              |

**Known limitations:** scanned PDFs (images only) are not supported because there is no OCR, answers are not streamed, and answer quality depends on the retrieved passages. Always check the citations.

---

## Roadmap

- [ ] Semantic search with embeddings and a vector database (Qdrant, Chroma or pgvector), combined with TF-IDF for hybrid search
- [ ] Streaming answers (Server-Sent Events)
- [ ] OCR for scanned PDFs
- [ ] Background ingestion with Celery and Redis
- [ ] Thumbs up/down feedback and answer evaluation
- [ ] GitHub Actions CI and cloud deployment

---

## Troubleshooting

| Problem                                                           | Fix                                                                                                                         |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Upload shows "Not indexed: RAG service error"                     | The RAG service (port 8021) is not running. Start it, then delete and re-upload the file                                    |
| "No readable text found"                                          | The PDF is a scan made of images. OCR is not supported yet                                                                  |
| Answers say "Basic mode"                                          | No `ANTHROPIC_API_KEY` is set on the RAG service. Set it and restart that service                                           |
| `ERR_DLOPEN_FAILED` or "not a valid Win32 application" on Windows | Delete `node_modules` and `package-lock.json`, run `npm cache clean --force`, install Node 22 LTS (x64), then `npm install` |
| Port already in use                                               | Change the port in the run command, and update `VITE_API_TARGET` in `frontend/vite.config.js` if you move the backend       |
| MySQL connection refused in Docker                                | Wait for the database healthcheck, then run `docker compose up` again                                                       |

---

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file.

## Author

**[Mohd Raiyan]**

- GitHub: [https://github.com/Mohd-Raiyan-15k]
- LinkedIn: [https://www.linkedin.com/in/mohd-raiyan-b96868348/]
- Email: mohdraiyan68@gmail.com

If you found this project useful, please give it a star.
