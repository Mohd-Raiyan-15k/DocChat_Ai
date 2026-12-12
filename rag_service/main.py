"""RAG microservice.

ingest  : pages -> overlapping chunks -> saved to disk (one JSON file per document)
retrieve: TF-IDF (unigrams+bigrams) cosine similarity over the selected documents
generate: Claude answers ONLY from the retrieved chunks and cites them as [1], [2]...
          (falls back to an extractive answer when no API key is set or the call fails)
"""
import json
import os
import re
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS, TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

DATA_DIR = Path(os.getenv("DATA_DIR", "./data"))
SERVICE_KEY = os.getenv("AI_SERVICE_KEY", "dev-service-key")
MODEL = os.getenv("AI_MODEL", "claude-sonnet-5-5")
TOP_K = 5

client = None
if os.getenv("ANTHROPIC_API_KEY"):
    import anthropic
    client = anthropic.Anthropic()


def require_key(x_service_key: str = Header(default="")):
    if x_service_key != SERVICE_KEY:
        raise HTTPException(401, "Invalid service key")


app = FastAPI(title="DocChat RAG Service")


# ---------- storage + chunking ----------
def doc_path(doc_id: int) -> Path:
    return DATA_DIR / f"{int(doc_id)}.json"


def chunk_text(text: str, size: int = 900, overlap: int = 150) -> list[str]:
    text = re.sub(r"\s+", " ", text).strip()
    chunks, start = [], 0
    while start < len(text):
        end = min(start + size, len(text))
        if end < len(text):
            cut = max(text.rfind(". ", start, end), text.rfind(" ", start + int(size * 0.6), end))
            if cut > start + size // 2:
                end = cut + 1
        chunks.append(text[start:end].strip())
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return [c for c in chunks if len(c) > 30]


class Page(BaseModel):
    page: int
    text: str


class IngestIn(BaseModel):
    doc_id: int
    title: str
    pages: list[Page]


class Turn(BaseModel):
    role: str
    content: str


class ChatIn(BaseModel):
    question: str
    doc_ids: list[int]
    history: list[Turn] = []


@app.get("/health")
def health():
    return {"ok": True, "llm_enabled": client is not None, "model": MODEL}


@app.post("/ingest", dependencies=[Depends(require_key)])
def ingest(body: IngestIn):
    chunks = [{"page": p.page, "text": c} for p in body.pages for c in chunk_text(p.text)]
    if not chunks:
        raise HTTPException(422, "Document has no usable text")
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    doc_path(body.doc_id).write_text(json.dumps({"title": body.title, "chunks": chunks}), encoding="utf-8")
    return {"chunks": len(chunks)}


@app.delete("/documents/{doc_id}", dependencies=[Depends(require_key)])
def delete_document(doc_id: int):
    doc_path(doc_id).unlink(missing_ok=True)
    return {"deleted": True}


# ---------- retrieval ----------
def retrieve(question: str, doc_ids: list[int], k: int = TOP_K) -> list[dict]:
    items = []
    for did in doc_ids:
        p = doc_path(did)
        if p.exists():
            data = json.loads(p.read_text(encoding="utf-8"))
            items += [{"doc_id": did, "title": data["title"], **c} for c in data["chunks"]]
    if not items:
        return []
    vec = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), sublinear_tf=True)
    try:
        matrix = vec.fit_transform([i["text"] for i in items])
        sims = cosine_similarity(vec.transform([question]), matrix).ravel()
    except ValueError:
        return []
    order = sims.argsort()[::-1][:k]
    return [{**items[i], "score": round(float(sims[i]), 3)} for i in order if sims[i] > 0.02]


def keywords(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in ENGLISH_STOP_WORDS and len(w) > 2}


# ---------- generation ----------
def normalize_history(history: list[Turn]) -> list[dict]:
    out = []
    for t in history:
        if t.role not in ("user", "assistant"):
            continue
        if not out and t.role == "assistant":
            continue
        if out and out[-1]["role"] == t.role:
            out[-1] = {"role": t.role, "content": t.content}
        else:
            out.append({"role": t.role, "content": t.content})
    if out and out[-1]["role"] == "user":
        out.pop()
    return out


SYSTEM = ("You are DocChat, an assistant that answers questions about the user's documents. "
          "Use ONLY the numbered context passages provided. Cite the passages you used like [1] or [2][3]. "
          "If the context does not contain the answer, say you could not find it in the documents - never guess. "
          "Be concise. Use plain text: short paragraphs or '-' bullets, no markdown headings.")


def llm_answer(question: str, hits: list[dict], history: list[Turn]) -> str:
    context = "\n\n".join(f"[{i}] ({h['title']}, page {h['page']})\n{h['text']}" for i, h in enumerate(hits, 1))
    messages = normalize_history(history) + [
        {"role": "user", "content": f"Context passages:\n{context}\n\nQuestion: {question}"}]
    msg = client.messages.create(model=MODEL, max_tokens=800, system=SYSTEM, messages=messages)
    return "".join(b.text for b in msg.content if b.type == "text").strip()


def extractive_answer(question: str, hits: list[dict]) -> str:
    q = keywords(question)
    scored = []
    for n, h in enumerate(hits[:3], 1):
        for s in re.split(r"(?<=[.!?])\s+", h["text"]):
            overlap = len(q & keywords(s))
            if overlap and len(s) > 25:
                scored.append((overlap, n, s.strip()))
    scored.sort(key=lambda x: -x[0])
    picked = scored[:3] or [(0, 1, hits[0]["text"][:300].strip())]
    return "Here is what your documents say:\n" + "\n".join(f"- {s} [{n}]" for _, n, s in picked)


@app.post("/chat", dependencies=[Depends(require_key)])
def chat(body: ChatIn):
    query = body.question
    if len(query.split()) < 6:  # short follow-up: add the previous user question for context
        prev = [t.content for t in body.history if t.role == "user"]
        if prev:
            query = f"{prev[-1]} {query}"
    hits = retrieve(query, body.doc_ids)
    if not hits:
        return {"answer": "I couldn't find anything relevant to that in your documents. "
                          "Try rephrasing, or check that the right documents are selected.",
                "sources": [], "mode": "no_context"}
    sources = [{"id": i, "doc_id": h["doc_id"], "title": h["title"], "page": h["page"],
                "snippet": h["text"][:600], "score": h["score"]} for i, h in enumerate(hits, 1)]
    if client:
        try:
            return {"answer": llm_answer(body.question, hits, body.history), "sources": sources, "mode": "llm"}
        except Exception:
            pass
    return {"answer": extractive_answer(body.question, hits), "sources": sources, "mode": "extractive"}
