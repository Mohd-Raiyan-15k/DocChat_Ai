# DocChat AI

**Ask questions about your documents and verify answers with page citations.** DocChat AI is a full-stack Retrieval-Augmented Generation (RAG) application. It accepts PDF, DOCX, TXT and Markdown files, retrieves relevant passages, and returns an answer with source references.

| Component | Technology |
| --- | --- |
| Frontend | React 18, Vite, React Router, Tailwind CSS |
| API | Django, Django REST Framework, SimpleJWT |
| Retrieval and generation | FastAPI, scikit-learn TF-IDF, optional Anthropic Claude API |
| Database | Render PostgreSQL in production; MySQL with Docker Compose; SQLite for local development |
| Deployment | Vercel (frontend), Render (Django, FastAPI, PostgreSQL) |

> **Live demo:** Not deployed yet. Add the URL here when a public deployment is available.

## Features

- Register and log in with email or username; authenticate API requests with JWTs.
- Upload PDF, DOCX, TXT and Markdown documents (10 MB maximum per file).
- Ask questions about all ready documents or select a document scope for a chat.
- See source citations with document names and page numbers; open citations to inspect passages.
- Keep chat history, ask follow-up questions, copy answers, and delete chats or documents.
- Use extractive answers when no Anthropic API key is configured or generation is unavailable.
- Keep documents and conversations private to their owner.

## Architecture

```mermaid
flowchart LR
  Browser[React app on Vercel] -->|REST + JWT| Django[Django API on Render]
  Django --> DB[(Render PostgreSQL)]
  Django -->|X-Service-Key over private network| RAG[FastAPI RAG service on Render]
  Django --> Uploads[(Persistent media disk)]
  RAG --> Store[(Persistent JSON index disk)]
  RAG -. optional .-> Claude[Anthropic Claude API]
```

When a document is uploaded, Django extracts its text and page numbers, then sends them to the RAG service. The service splits the text into overlapping chunks and stores them as JSON. For a question, it ranks chunks from the selected documents with TF-IDF (unigrams and bigrams) and cosine similarity. The top passages are used to produce a cited answer. Claude generation is optional; without it, the service returns an extractive answer.

## Run with Docker Compose

### Requirements

- Docker Desktop with Docker Compose
- Git

Clone the repository, enter its directory, and create a local environment file:

```bash
git clone https://github.com/Mohd-Raiyan-15k/docchat-ai.git
cd docchat-ai
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp` if needed. Edit `.env` to set strong values for `SECRET_KEY`, `AI_SERVICE_KEY`, and database passwords. Set `ANTHROPIC_API_KEY` if you want Claude-generated answers; it can remain empty to use extractive answers.

Start the app:

```bash
docker compose up --build
```

Open [http://localhost:5175](http://localhost:5175). Docker Compose starts MySQL, the RAG service, Django, and the Vite frontend. Django applies database migrations when its container starts. To stop the services, press `Ctrl+C`; to stop detached containers, run `docker compose down`. Named volumes preserve the database, uploaded media, and RAG index across container restarts. `docker compose down -v` removes those volumes and their data.

## Run locally without Docker

Requirements: Python 3.10 or newer, Node.js 20 or 22 LTS, and npm. Start each service in a separate terminal from the repository root. The following commands use Bash; Windows PowerShell activation is shown in comments.

### 1. Start the RAG service

```bash
cd rag_service
python -m venv .venv
source .venv/bin/activate          # PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8021 --reload
```

Claude is optional. Set `ANTHROPIC_API_KEY` and, if needed, `AI_MODEL` in the environment before starting the service. For local development, the backend and RAG service use `dev-service-key` by default. If you set `AI_SERVICE_KEY`, set the same value for both services.

### 2. Start Django

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 0.0.0.0:8020
```

SQLite is used by default and the local database file is `backend/db.sqlite3`.

### 3. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:5175](http://localhost:5175). Vite proxies `/api` requests to `http://localhost:8020`. To change the local proxy target, set `VITE_API_TARGET`; to call a backend directly from the browser, set `VITE_API_BASE` to its full API base URL.

## Deploy with Vercel and Render

This repository includes a Render Blueprint (`render.yaml`) for the Django API, private FastAPI service, PostgreSQL database, shared service key, and persistent disks. The Vercel project hosts the React/Vite frontend from `frontend/`.

### 1. Push the repository to GitHub

Vercel and Render need access to the Git repository. Commit and push the project, including `render.yaml` and `frontend/vercel.json`.

### 2. Deploy the backend services on Render

1. In the Render dashboard, create a **Blueprint** and connect this repository.
2. Apply the services described in `render.yaml`. The blueprint prompts Render to create the PostgreSQL database, private RAG service, public Django API, and generated secrets.
3. Wait for the API and RAG service deploys to finish. Copy the public Django API URL, for example `https://docchat-api.onrender.com`.
4. If you want Claude-generated answers, add `ANTHROPIC_API_KEY` to the `docchat-rag` service's environment and redeploy it. The app still works without it using extractive answers.

The blueprint uses persistent disks for uploaded documents and the RAG index, plus a paid PostgreSQL plan. Render's free web services have ephemeral filesystems, and free PostgreSQL databases expire after 30 days, so the free plans are unsuitable for keeping this app's user data reliably. See [Render's free instance limitations](https://render.com/docs/free), [persistent disk documentation](https://render.com/docs/disks), and [Blueprint reference](https://render.com/docs/blueprint-spec).

### 3. Deploy the frontend on Vercel

1. Import the same repository as a new Vercel project.
2. Set **Root Directory** to `frontend`.
3. Use build command `npm run build` and output directory `dist`.
4. Keep `frontend/vercel.json` in the deployment. It proxies `/api/*` to the Django service, so the browser calls Vercel on the same origin and avoids CORS preflight failures.
5. Remove the old absolute `VITE_API_BASE` value from the Vercel project, then redeploy. Production builds use `/api` and the Vercel rewrite; local development can still use `VITE_API_BASE` to target a backend directly.
6. Deploy the project and copy its production domain, such as `https://docchat-ai.vercel.app`.

Vite reads `VITE_API_BASE` at build time for local development. Production requests use the same-origin `/api` rewrite in `frontend/vercel.json`, while the remaining rewrite sends React Router routes back to `index.html` on direct visits and refreshes. See [Vercel's Vite deployment guide](https://vercel.com/docs/frameworks/frontend/vite) and [environment variable guide](https://vercel.com/docs/environment-variables).

### 4. Django CORS (only for direct browser-to-Render requests)

The production Vercel setup uses a same-origin `/api` proxy, so browser requests do not need Django CORS access. If you choose to call Render directly from a browser, set `CORS_ALLOWED_ORIGINS` on the API to the exact frontend origin (no path), and keep `CORS_ALLOW_ALL_ORIGINS=0` in production.

### 5. Check the live app

- Open `https://<your-render-api>.onrender.com/api/health/`; it should return `{"ok": true}`.
- Open the Vercel site, create an account, upload a document, and ask a question.
- Confirm an answer citation opens its source passage. Check Render logs if registration, upload, or RAG requests fail.

The generated Render API URL, Vercel URL, and secret values are specific to your accounts and should not be committed to the repository.

## Configuration

The Docker Compose configuration reads these values from the root `.env` file:

| Variable | Used by | Purpose |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | RAG service | Optional key for Claude-generated answers; empty enables extractive fallback. |
| `AI_MODEL` | RAG service | Anthropic model name. Defaults to `claude-sonnet-5-5` in the service. |
| `AI_SERVICE_KEY` | Django and RAG | Shared key for internal service requests. The values must match. |
| `SECRET_KEY` | Django | Django signing key. Use a unique secret outside local development. |
| `MYSQL_ROOT_PASSWORD` | MySQL | Root database password for the container. |
| `MYSQL_DATABASE` | MySQL and Django | Database name. |
| `MYSQL_USER` | MySQL and Django | Application database user. |
| `MYSQL_PASSWORD` | MySQL and Django | Application database password. |
| `DATABASE_URL` | Django | PostgreSQL connection URL; used by the Render deployment. |
| `CORS_ALLOWED_ORIGINS` | Django | Comma-separated frontend origins allowed to call the API. Set the Vercel production origin on Render. |
| `CORS_ALLOW_ALL_ORIGINS` | Django | Development-only switch; production sets this to `0`. |
| `VITE_API_BASE` | Local frontend development | Optional direct API base. Production on Vercel uses the same-origin `/api` rewrite. |

For manual Django configuration, `DB_ENGINE=mysql` enables MySQL; `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` and `DB_PORT` configure the connection. Otherwise Django uses SQLite. `AI_SERVICE_URL` sets the RAG service URL. The RAG service also accepts `DATA_DIR` for its JSON index directory.

Do not commit `.env` or production secrets. The `.env.example` file contains development defaults, not production credentials.

## Use the app

1. Register an account, then log in with the account email or username and password.
2. Open **My documents** and upload a supported file.
3. Wait until the document is marked ready.
4. Start a chat and ask a question about the document.
5. Select a citation to inspect its source passage. Use the chat's document selector to limit the search scope.

## API reference

All public API routes are prefixed with `/api`. Login and registration do not require a token. Send `Authorization: Bearer <access_token>` for other protected routes.

| Method | Route | Description |
| --- | --- | --- |
| POST | `/api/auth/register/` | Create an account with `{ "username", "email", "password" }`. |
| POST | `/api/auth/login/` | Get JWTs with `{ "email", "password" }` or `{ "username", "password" }`. |
| POST | `/api/auth/refresh/` | Exchange a refresh token for a new access token. |
| GET | `/api/auth/me/` | Get the authenticated user. |
| GET | `/api/health/` | Public deployment health check. |
| GET, POST | `/api/documents/` | List documents or upload a multipart `file`. |
| GET, DELETE | `/api/documents/{id}/` | Get or delete an owned document. |
| GET, POST | `/api/conversations/` | List conversations or create one with optional `document_ids`. |
| GET, PATCH, DELETE | `/api/conversations/{id}/` | Read, update, or delete an owned conversation. |
| POST | `/api/conversations/{id}/ask/` | Ask `{ "question": "..." }`; returns user and assistant messages. |

The RAG service's `/health`, `/ingest`, `/chat` and `/documents/{id}` routes are internal and require the `X-Service-Key` header. Do not expose that service publicly.

## Tests and checks

Run the Django API tests:

```bash
cd backend
python manage.py test
```

Run the RAG service tests:

```bash
cd rag_service
pip install pytest httpx
pytest -q
```

Build the frontend:

```bash
cd frontend
npm install
npm run build
```

## Security and deployment notes

- Django hashes account passwords and protects document and conversation queries by owner.
- The configured upload limit is 10 MB per file and 25 documents per user.
- The ask endpoint is throttled. Registration has an auth throttle; login does not currently have a dedicated throttle.
- Django and the RAG service share `AI_SERVICE_KEY` for internal requests.
- Before a public deployment, set `DEBUG=0`, use unique secrets, configure `ALLOWED_HOSTS`, restrict CORS to the deployed frontend, serve over HTTPS, and keep the RAG service on a private network.
- Configure persistent storage and backups for the database, uploaded media, and RAG index.

## Limitations and future work

Scanned PDFs are not OCR-processed, answers are not streamed, and retrieval uses lexical TF-IDF matching rather than semantic embeddings. Check citations against the original document. Potential next steps include semantic or hybrid retrieval, OCR, background ingestion, streaming responses, and deployment automation.

## Project structure

```text
docchat-ai/
├── backend/                 Django API and database models
│   ├── config/              Django settings and URL configuration
│   └── core/                Authentication, documents, chats, extraction, tests
├── frontend/                React and Vite application
│   └── src/                 Pages, components, API client and auth context
├── rag_service/             FastAPI retrieval and answer generation
├── docker-compose.yml       Local multi-service setup
└── README.md
```

## About

Built by **Mohd Raiyan** as a full-stack RAG project. For a resume or interview, add a deployed demo URL and screenshots after deploying the app; do not list a demo as live until it is publicly accessible.

- GitHub: [Mohd-Raiyan-15k](https://github.com/Mohd-Raiyan-15k)
- LinkedIn: [Mohd Raiyan](https://www.linkedin.com/in/mohd-raiyan-b96868348/)
- Email: [mohdraiyan68@gmail.com](mailto:mohdraiyan68@gmail.com)
