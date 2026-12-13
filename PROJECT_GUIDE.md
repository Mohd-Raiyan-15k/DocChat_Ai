# DocChat AI: project guide

This guide explains the app in plain language and gives you a short interview walkthrough.

## What the app does

DocChat AI lets a user upload a document, ask questions about it, and see which pages support the answer. A user can select specific documents for a chat. If no documents are selected, the chat searches all of that user's ready documents.

## How one question is answered

1. The React chat sends the question and conversation ID to the Django API.
2. Django checks the user's access and finds the ready documents in that conversation.
3. Django sends the question, selected document IDs, recent messages, and a private service key to the FastAPI RAG service.
4. RAG loads those documents' chunks, ranks them with TF-IDF, and keeps the most relevant passages.
5. If an Anthropic key is configured, Claude writes an answer from those passages. Otherwise, the app builds an extractive answer from the matching text.
6. Django saves the messages and citations. React displays the answer and lets the user open its source passages.

## Main files

| File | What it does |
| --- | --- |
| `frontend/src/App.jsx` | Defines public pages and protected app routes. |
| `frontend/src/auth.jsx` | Handles registration, login, and the signed-in user. |
| `frontend/src/api.js` | Sends browser requests to the same-origin `/api` path. |
| `frontend/src/pages/Chat.jsx` | Displays messages, document scope, and the chat input. |
| `frontend/src/pages/Documents.jsx` | Uploads, lists, selects, and deletes documents. |
| `frontend/src/theme.jsx` | Stores the light/dark theme choice in the browser. |
| `backend/core/urls.py` | Maps API URLs to Django views. |
| `backend/core/views.py` | Implements account, document, and conversation API actions. |
| `backend/core/models.py` | Defines database records for documents, conversations, and messages. |
| `backend/core/extract.py` | Extracts text and page numbers from supported files. |
| `backend/core/ai.py` | Calls the RAG service and passes its service key. |
| `rag_service/main.py` | Chunks documents, retrieves passages, and builds answers. |
| `frontend/vercel.json` | Routes the Vercel frontend's API requests to the Render Django API. |
| `render.yaml` | Describes the Django and RAG Render services. |

## How document selection works

- Checking a document adds its ID to the chat's document scope. Its name appears beside **Searching in:**.
- Unchecking it removes its ID and name from the scope.
- If the scope is empty, Django searches all ready documents owned by the signed-in user.
- The **All documents (N)** button is the selector; it stays the same while the scope names change.

## A short interview explanation

> I built DocChat AI, a full-stack app for asking questions about uploaded documents. The React frontend talks to a Django REST API that handles JWT authentication, ownership, uploads, and conversation history. Django extracts text and page numbers, then sends document chunks to a separate FastAPI retrieval service. That service uses TF-IDF to find relevant passages and can use Claude to write an answer; citations point back to the source pages. Users can limit a conversation to selected documents, and there is an extractive fallback when the model API is unavailable.

## Be clear about current limitations

- Retrieval is lexical TF-IDF, so it may miss semantic matches.
- Scanned PDFs need OCR, which is not implemented.
- Claude answers require an Anthropic API key; the extractive mode works without it.
- Render Free services use temporary local storage. For durable production data, configure PostgreSQL and persistent storage before using real user documents.

