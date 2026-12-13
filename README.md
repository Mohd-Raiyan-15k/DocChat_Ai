# DocChat AI

**Ask questions about your documents and verify answers with page citations.** DocChat AI is a full-stack Retrieval-Augmented Generation (RAG) application. It accepts PDF, DOCX, TXT and Markdown files, retrieves relevant passages, and returns an answer with source references.

| Component | Technology |
| --- | --- |
| Frontend | React 18, Vite, React Router, Tailwind CSS |
| API | Django, Django REST Framework, SimpleJWT |
| Retrieval and generation | FastAPI, scikit-learn TF-IDF, optional Anthropic Claude API |
| Database | PostgreSQL recommended for production; MySQL with Docker Compose; SQLite for local development |
| Deployment | Vercel (frontend), Render (Django, FastAPI, PostgreSQL) |

> **Frontend:** [DocChat AI](https://doc-chat-ai-ten.vercel.app)

## Features

For a beginner-friendly walkthrough of the request flow, main files, and an interview-ready summary, see [PROJECT_GUIDE.md](PROJECT_GUIDE.md).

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
  Django --> DB[(PostgreSQL or local SQLite)]
  Django -->|X-Service-Key over private network| RAG[FastAPI RAG service on Render]
  Django --> Uploads[(Media storage)]
  RAG --> Store[(JSON index storage)]
  RAG -. optional .-> Claude[Anthropic Claude API]
```

When a document is uploaded, Django extracts its text and page numbers, then sends them to the RAG service. The service splits the text into overlapping chunks and stores them as JSON. For a question, it ranks chunks from the selected documents with TF-IDF (unigrams and bigrams) and cosine similarity. The top passages are used to produce a cited answer. Claude generation is optional; without it, the service returns an extractive answer.

## Run with Docker Compose

### Requirements

- Docker Desktop with Docker Compose
- Git

Clone the repository, enter its directory, and create a local environment file:

```bash
git clone https://github.com/Mohd-Raiyan-15k/DocChat_Ai.git
cd DocChat_Ai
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

Open [http://localhost:5175](http://localhost:5175). Vite proxies `/api` requests to `http://localhost:8020`. To change the local proxy target, set `VITE_API_TARGET`. The frontend sends `/api` requests through Vite in development and through Vercel rewrites in production.

## Deploy with Vercel and Render

The repository includes a Render Blueprint at `render.yaml` for the Django API and FastAPI RAG service. Vercel hosts the React/Vite frontend and forwards its same-origin `/api/*` requests to Django. This keeps browser requests on one origin and avoids CORS preflight issues.

### 1. Push the project to GitHub

Commit and push the project, including `render.yaml` and the Vercel config for your selected project root (`frontend/vercel.json` or root `vercel.json`). Do not commit secrets or a production `.env` file.

### 2. Create the Render services

1. In Render, create a **Blueprint** from this repository and review the resources before applying it. The Blueprint creates `docchat-rag` and `docchat-backend` in Singapore on the Free plan. If you already have Render services with these names, review whether the Blueprint will update them before confirming.
2. Render generates one shared `AI_SERVICE_KEY` for both services. Django reaches the RAG service over Render private networking. The RAG `/health` endpoint is public for monitoring; ingestion, chat, and document deletion require the shared key.
3. Add an Anthropic key to the RAG service's `ANTHROPIC_API_KEY` environment variable if you want Claude-generated answers. Leave it empty to use the extractive fallback.
4. Wait for both deployments to finish and copy the Django service's public URL. Open `https://<django-service>.onrender.com/api/health/`; it should return `{"ok": true}`.

**Free-plan storage warning:** Render Free web services have ephemeral filesystems. With the included defaults, the SQLite database, uploaded documents, and RAG JSON index can be lost when an instance is replaced or restarted. This Blueprint is suitable for a demo; for durable use, attach a paid persistent disk for Django media and the RAG `DATA_DIR`, and configure PostgreSQL by setting Django's `DATABASE_URL`. Make sure backups are enabled for durable user data. Render documents [Free instance limits](https://render.com/docs/free), [persistent disks](https://render.com/docs/disks), and [Blueprint configuration](https://render.com/docs/blueprint-spec).

### 3. Deploy the frontend on Vercel

1. Import the repository as a Vercel project. Recommended: set **Root Directory** to `frontend`, build with `npm run build`, and output `dist`. If your Vercel project uses the repository root instead, the root `vercel.json` contains the matching install, build, output, and API proxy settings.
2. In the `vercel.json` used by your Root Directory, set the rewrite destination to the Django URL copied from Render, keeping the `/api/:path*` suffix. For example: `https://your-django-service.onrender.com/api/:path*`. The checked-in URL points to the current service and must be changed if you create a service with another URL.
3. Do not set `VITE_API_BASE` in Vercel; production frontend requests use the Vercel same-origin `/api` path and the rewrite above. Redeploy after changing the rewrite.

### 4. Verify the full app

Open the Vercel domain, register, log in, upload a supported document, wait for its ready status, then ask a question and check the citations. If an API request fails, check the browser Network panel and the Render logs for both services. A sleeping Free instance can take a while to wake.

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
| `DATABASE_URL` | Django | Optional PostgreSQL connection URL; recommended for durable production accounts. |
| `CORS_ALLOWED_ORIGINS` | Django | Comma-separated browser origins allowed to call the API directly. The Vercel rewrite does not require browser CORS. |
| `CORS_ALLOW_ALL_ORIGINS` | Django | Development-only switch; production sets this to `0`. |
| `VITE_API_TARGET` | Local frontend development | Optional target for Vite's local `/api` proxy; defaults to `http://localhost:8020`. |

For manual Django configuration, `DB_ENGINE=mysql` enables MySQL; `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` and `DB_PORT` configure the connection. Otherwise Django uses SQLite. `AI_SERVICE_URL` sets the RAG service URL. The RAG service also accepts `DATA_DIR` for its JSON index directory. On Render, mount persistent storage at this path if you need the index to survive instance replacement.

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

The RAG service's `/health` route is public and read-only for Render health checks. Its `/ingest`, `/chat` and `/documents/{id}` routes require the `X-Service-Key` header. Keep the service key secret.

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
- In production, set `DEBUG=0`, use unique secrets, restrict CORS if calling the API directly, serve over HTTPS, and keep access to RAG operations protected by the shared service key.
- Configure persistent storage and backups for the database, uploaded media, and RAG index.

## Limitations and future work

Scanned PDFs are not OCR-processed, answers are not streamed, and retrieval uses lexical TF-IDF matching rather than semantic embeddings. Check citations against the original document. Potential next steps include semantic or hybrid retrieval, OCR, background ingestion, streaming responses, and deployment automation.

## Project structure

```text
docchat-ai/
├── backend/            Django API, auth, and database models
├── frontend/           React/Vite app and Vercel routing
├── rag_service/        FastAPI retrieval and answer generation
├── docker-compose.yml  Local development stack
└── README.md
```

## About

Built by **Mohd Raiyan** as a full-stack RAG project.

- GitHub: [Mohd-Raiyan-15k](https://github.com/Mohd-Raiyan-15k)
- LinkedIn: [Mohd Raiyan](https://www.linkedin.com/in/mohd-raiyan-b96868348/)
- Email: [mohdraiyan68@gmail.com](mailto:mohdraiyan68@gmail.com)
