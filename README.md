# DocChat AI

**Ask questions about your documents and verify answers with page citations.**

DocChat AI is a full-stack document chat application. Users can upload PDF, DOCX, TXT, and Markdown files, select which documents a conversation can search, and inspect the source passages behind each answer.

**Live app:** [doc-chat-ai-ten.vercel.app](https://doc-chat-ai-ten.vercel.app)

**Repository:** [Mohd-Raiyan-15k/DocChat_Ai](https://github.com/Mohd-Raiyan-15k/DocChat_Ai)

## Project highlights

- JWT-based registration and login, with documents and conversations scoped to their owner.
- Document upload and text extraction that preserves page numbers for citations.
- Per-conversation document selection; an empty selection searches all of the user's ready documents.
- TF-IDF retrieval using unigrams, bigrams, and cosine similarity.
- Optional Claude answer generation, with an extractive answer fallback when no model key is configured or generation is unavailable.
- Responsive React interface with chat history, citations, and light/dark themes.

## Technology

| Area | Tools |
| --- | --- |
| Frontend | React 18, Vite, React Router, Tailwind CSS |
| API and authentication | Django, Django REST Framework, SimpleJWT |
| Retrieval service | FastAPI, scikit-learn |
| Optional answer generation | Anthropic Claude API |
| Database | SQLite for local development; PostgreSQL or MySQL supported |
| Deployment | Vercel frontend; Render API and RAG services |

## How it works

```mermaid
flowchart LR
  User[Browser] --> Frontend[React app on Vercel]
  Frontend -->|same-origin /api requests| API[Django REST API on Render]
  API --> DB[(User and chat data)]
  API -->|page text + service key| RAG[FastAPI RAG service on Render]
  RAG --> Index[(Document chunk files)]
  RAG -. optional .-> Claude[Anthropic Claude]
  RAG -->|answer + source passages| API
  API --> Frontend
```

### Request flow

1. Django authenticates the user and extracts text and page numbers from an uploaded file.
2. Django sends the extracted pages to the RAG service using a shared service key.
3. RAG splits the text into overlapping chunks and stores them by document ID.
4. When the user asks a question, Django sends the question and the conversation's ready document IDs to RAG.
5. RAG ranks passages with TF-IDF and cosine similarity. Claude can write an answer from those passages; otherwise, the service returns an extractive answer.
6. Django saves the answer and its citations. The frontend displays the sources so they can be checked against the document.

## Run locally with Docker Compose

### Requirements

- Docker Desktop with Docker Compose
- Git

### Start the app

```bash
git clone https://github.com/Mohd-Raiyan-15k/DocChat_Ai.git
cd DocChat_Ai
cp .env.example .env
docker compose up --build
```

Open [http://localhost:5175](http://localhost:5175). Compose starts MySQL, Django, the RAG service, and the Vite frontend. The included environment file has development defaults. Set your own `SECRET_KEY`, `AI_SERVICE_KEY`, and database passwords before using the app outside local development. `ANTHROPIC_API_KEY` is optional.

Stop the stack with `Ctrl+C`. To stop detached services, run `docker compose down`. The named volumes preserve local database, uploaded media, and RAG index data. Running `docker compose down -v` removes those volumes and their data.

## Run locally without Docker

Requirements: Python 3.10 or newer, Node.js 20 or 22 LTS, and npm. Run each service in a separate terminal from the repository root.

### 1. RAG service

```bash
cd rag_service
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8021 --reload
```

On Windows PowerShell, activate with `.venv\Scripts\Activate.ps1`. To use Claude, set `ANTHROPIC_API_KEY` before starting the service. The local default service key is `dev-service-key`; if you override `AI_SERVICE_KEY`, use the same value for Django and RAG.

### 2. Django API

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 0.0.0.0:8020
```

On Windows PowerShell, activate with `.venv\Scripts\Activate.ps1`. Django uses SQLite by default and creates `backend/db.sqlite3` after migrations.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:5175](http://localhost:5175). Vite forwards `/api` requests to `http://localhost:8020`. Set `VITE_API_TARGET` to change the local API proxy target.

## Deploy to Vercel and Render

The Render Blueprint in `render.yaml` defines the Django API and FastAPI RAG service. Vercel serves the React frontend and proxies its `/api/*` requests to Django. Review the service names and deployment settings before applying the Blueprint, especially if you already have Render services with matching names.

### Render

1. Create a Blueprint from this repository and deploy the `docchat-backend` and `docchat-rag` services.
2. The Blueprint shares `AI_SERVICE_KEY` between the services and connects Django to RAG over Render's private network.
3. Add `ANTHROPIC_API_KEY` to the RAG service if you want Claude-generated answers. Without it, the extractive fallback is used.
4. Check the API health route: `https://<your-django-service>.onrender.com/api/health/` should return `{"ok": true}`.

### Vercel

1. Import the repository and set **Root Directory** to `frontend`.
2. Set the build command to `npm run build` and output directory to `dist`.
3. Update the API rewrite destination in the Vercel config used by your project so its host is your Django service. Keep the path mapping intact (`/api/$1` in `frontend/vercel.json`, or `/api/:path*` in the root config) and keep the API rewrite before the SPA fallback. The checked-in host may need updating to match your Render service.
4. Production frontend calls use the same-origin `/api` proxy. Do not set a direct browser API URL in Vercel.

### Important storage note

Render Free services have temporary filesystems. The included Blueprint uses local SQLite and local document/index files, so data may be lost when a service restarts or is replaced. For durable user data, configure PostgreSQL and persistent storage for uploaded files and the RAG index. The app is suitable for a demo on Free instances; use persistent storage for long-term use.

## Configuration

| Variable | Service | Purpose |
| --- | --- | --- |
| `SECRET_KEY` | Django | Django signing key. Use a unique secret in production. |
| `DATABASE_URL` | Django | Optional PostgreSQL connection URL. If absent, the app uses SQLite unless MySQL is configured. |
| `AI_SERVICE_KEY` | Django and RAG | Shared key for requests from Django to RAG; values must match. |
| `AI_SERVICE_URL` or `AI_SERVICE_HOST` | Django | Address of the RAG service. |
| `ANTHROPIC_API_KEY` | RAG | Optional key for Claude-generated answers. |
| `AI_MODEL` | RAG | Anthropic model name. |
| `DATA_DIR` | RAG | Directory used for document chunk files. Use a persistent mount for durable storage. |
| `VITE_API_TARGET` | Frontend | Local Vite proxy target; defaults to `http://localhost:8020`. |
| `CORS_ALLOWED_ORIGINS` | Django | Browser origins allowed for direct API calls. The Vercel same-origin proxy does not require browser CORS. |

Never commit production secrets or a real `.env` file. The checked-in `.env.example` contains local development defaults only.

## API overview

All API routes are prefixed with `/api`. Registration and login are public; other account routes require `Authorization: Bearer <access_token>`.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register/` | Create an account. |
| POST | `/api/auth/login/` | Get JWT access and refresh tokens. |
| GET | `/api/auth/me/` | Get the current user. |
| GET | `/api/health/` | Check Django service health. |
| GET, POST | `/api/documents/` | List documents or upload a file. |
| GET, DELETE | `/api/documents/{id}/` | View or delete an owned document. |
| GET, POST | `/api/conversations/` | List conversations or create one with optional document IDs. |
| GET, PATCH, DELETE | `/api/conversations/{id}/` | View, update, or delete an owned conversation. |
| POST | `/api/conversations/{id}/ask/` | Ask a question in a conversation. |

RAG's `/health` endpoint is public for Render health checks. Its `/ingest`, `/chat`, and `/documents/{id}` endpoints require the `X-Service-Key` header.

## Run checks

The RAG API checks cover service-key protection, document ingestion, retrieval, page citations, no-match responses, and deletion. The current local RAG suite contains three tests.


```bash
cd backend
python manage.py test
```

```bash
cd rag_service
pip install pytest httpx
pytest -q
```

```bash
cd frontend
npm install
npm run build
```

## Resume-ready project entry

**DocChat AI — Full-Stack RAG Document Assistant**

*React, Django REST Framework, FastAPI, scikit-learn, PostgreSQL/MySQL, Vercel, Render*

- Built a multi-user document chat app with JWT authentication, private document libraries, conversation history, and per-chat document selection.
- Implemented page-aware file extraction, chunking, TF-IDF retrieval, source citations, and an optional Claude answer-generation path with an extractive fallback.
- Split the application into a React frontend, Django API, and FastAPI retrieval service; configured Vercel and Render deployment with a shared service key.

## Interview talking points

- **Why split Django and RAG?** Django owns users, permissions, files, and conversations; the FastAPI service handles chunking, retrieval, and answer generation.
- **How are sources selected?** The API passes the conversation's ready document IDs to RAG, which searches only chunks belonging to those documents.
- **How are answers grounded?** Retrieved passages are sent to the answer generator and returned with document/page citations. If generation is unavailable, the app returns matching source text instead.
- **What would you improve next?** Add OCR for scanned PDFs, persistent managed storage, semantic or hybrid retrieval, and background document ingestion.

## Limitations

Scanned PDFs are not OCR-processed. TF-IDF is lexical retrieval and can miss semantically related wording. Claude requires an Anthropic API key. Verify citations against the original document.

## Project structure

```text
docchat-ai/
├── backend/            Django API, authentication, models, and migrations
├── frontend/           React/Vite app, pages, and Vercel routing
├── rag_service/        FastAPI chunking, retrieval, and answer generation
├── docker-compose.yml  Local development stack
├── render.yaml         Render service configuration
└── README.md
```

## Author

**Mohd Raiyan**

- GitHub: [Mohd-Raiyan-15k](https://github.com/Mohd-Raiyan-15k)
- LinkedIn: [Mohd Raiyan](https://www.linkedin.com/in/mohd-raiyan-b96868348/)
- Email: [mohdraiyan68@gmail.com](mailto:mohdraiyan68@gmail.com)
