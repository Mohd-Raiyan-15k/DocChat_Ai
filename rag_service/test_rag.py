import os, tempfile
os.environ["DATA_DIR"] = tempfile.mkdtemp()
os.environ["AI_SERVICE_KEY"] = "k"
os.environ.pop("ANTHROPIC_API_KEY", None)
from fastapi.testclient import TestClient
from main import app, chunk_text

H = {"X-Service-Key": "k"}
c = TestClient(app)


def test_health_is_public_and_rag_operations_require_key():
    assert c.get("/health").status_code == 200
    assert c.get("/health").json()["ok"]
    assert c.post("/ingest", json={"doc_id": 99, "title": "No key", "pages": []}).status_code == 401
    assert c.post("/chat", json={"question": "test", "doc_ids": []}).status_code == 401


def test_chunking_overlap_and_progress():
    text = ". ".join(f"Sentence number {i} about topic" for i in range(300))
    chunks = chunk_text(text)
    assert len(chunks) > 3 and all(len(x) <= 1000 for x in chunks)


def test_ingest_retrieve_cite_delete():
    pages = [{"page": 1, "text": "Photosynthesis converts light energy into chemical energy inside chloroplasts. " * 3},
             {"page": 2, "text": "The French Revolution began in 1789 and transformed political life in France. " * 3}]
    assert c.post("/ingest", headers=H, json={"doc_id": 1, "title": "Bio", "pages": pages}).json()["chunks"] >= 2
    r = c.post("/chat", headers=H, json={"question": "When did the French Revolution begin?", "doc_ids": [1]}).json()
    assert r["mode"] == "extractive" and r["sources"][0]["page"] == 2 and "1789" in r["answer"]
    miss = c.post("/chat", headers=H, json={"question": "quantum chromodynamics lattice", "doc_ids": [1]}).json()
    assert miss["mode"] == "no_context"
    assert c.delete("/documents/1", headers=H).json()["deleted"]
    assert c.post("/chat", headers=H, json={"question": "French Revolution", "doc_ids": [1]}).json()["sources"] == []
