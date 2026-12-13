import { useEffect, useRef, useState } from "react";
import { useNavigate, useOutletContext, useParams } from "react-router-dom";
import { api } from "../api.js";
import ThemeToggle from "../components/ThemeToggle.jsx";

const SUGGESTIONS = ["Summarize this document in 5 bullet points", "What are the key dates or deadlines?", "List the main conclusions"];

function Sources({ sources }) {
  const [open, setOpen] = useState(null);
  if (!sources?.length) return null;
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-1.5">
        {sources.map((s) => (
          <button key={s.id} onClick={() => setOpen(open === s.id ? null : s.id)}
            className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${open === s.id ? "border-orange-600 bg-orange-50 text-orange-800" : "border-stone-300 bg-white text-slate-600 hover:bg-stone-100"}`}>
            [{s.id}] {s.title.length > 24 ? s.title.slice(0, 24) + "..." : s.title}, p.{s.page}
          </button>
        ))}
      </div>
      {open && (() => { const s = sources.find((x) => x.id === open); return (
        <blockquote className="mt-2 rounded-md border-l-4 border-orange-600 bg-white p-3 text-xs text-slate-700">
          <p className="mb-1 font-semibold">{s.title}, page {s.page} (relevance {Math.round(s.score * 100)}%)</p>{s.snippet}
        </blockquote>); })()}
    </div>
  );
}

function Bubble({ m }) {
  const [copied, setCopied] = useState(false);
  if (m.role === "user")
    return <div className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl bg-orange-600 px-4 py-2.5 text-sm text-white">{m.content}</div>;
  return (
    <div className="max-w-[92%] rounded-2xl bg-stone-100 px-4 py-3 text-sm">
      <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
      <Sources sources={m.sources} />
      {m.mode === "extractive" && (
        <p className="mt-2 text-xs text-slate-500">Basic mode: showing matching passages. Add an ANTHROPIC_API_KEY for full AI answers.</p>
      )}
      <button className="mt-2 text-xs font-semibold text-slate-500 hover:text-slate-800"
        onClick={() => { navigator.clipboard?.writeText(m.content); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export default function Chat() {
  const { id } = useParams();
  const nav = useNavigate();
  const { docs, reload } = useOutletContext();
  const ready = docs.filter((d) => d.status === "ready");
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [scope, setScope] = useState([]);
  const [showScope, setShowScope] = useState(false);
  const [savingScope, setSavingScope] = useState(false);
  const skipLoad = useRef(null);
  const end = useRef();
  const uploadInput = useRef();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  useEffect(() => {
    setError("");
    setShowScope(false);
    if (!id) { setMessages([]); setScope([]); return; }
    if (skipLoad.current === id) { skipLoad.current = null; return; }

    let active = true;
    setMessages([]);
    setScope([]);
    api(`/conversations/${id}/`)
      .then((conversation) => {
        if (!active) return;
        setMessages(conversation.messages);
        setScope(conversation.document_ids);
      })
      .catch(() => {
        if (active) nav("/app/c", { replace: true });
      });

    return () => { active = false; };
  }, [id, nav]);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  async function toggleDoc(docId) {
    const next = scope.includes(docId)
      ? scope.filter((currentId) => currentId !== docId)
      : [...scope, docId];

    if (id) {
      setSavingScope(true);
      try {
        await api(`/conversations/${id}/`, {
          method: "PATCH",
          body: { document_ids: next },
        });
      } catch (updateError) {
        setError(`Could not update document selection: ${updateError.message}`);
        setSavingScope(false);
        return;
      }
      setSavingScope(false);
    }

    setError("");
    setScope(next);
  }

  async function uploadFiles(files) {
    const selectedFiles = [...files];
    if (!selectedFiles.length) return;
    setUploading(true);
    setUploadError("");
    const errors = [];
    for (const file of selectedFiles) {
      const body = new FormData();
      body.append("file", file);
      try {
        await api("/documents/", { method: "POST", body });
      } catch (uploadError) {
        errors.push(`${file.name}: ${uploadError.message}`);
      }
    }
    await reload();
    setUploading(false);
    setUploadError(errors.join(" "));
  }

  async function send(text) {
    const q = (text ?? input).trim();
    if (!q || busy) return;
    setInput(""); setError(""); setBusy(true);
    setMessages((m) => [...m, { id: "tmp", role: "user", content: q }]);
    try {
      let cid = id;
      if (!cid) {
        const c = await api("/conversations/", { method: "POST", body: { document_ids: scope } });
        cid = String(c.id); skipLoad.current = cid;
        nav(`/app/c/${cid}`, { replace: true });
      }
      const r = await api(`/conversations/${cid}/ask/`, { method: "POST", body: { question: q } });
      setMessages((m) => [...m.filter((x) => x.id !== "tmp"), r.user, r.assistant]);
      reload();
    } catch (e) {
      setError(e.message); setInput(q);
      setMessages((m) => m.filter((x) => x.id !== "tmp"));
    } finally { setBusy(false); }
  }

  const onKey = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } };
  const selectedDocs = docs.filter((doc) => scope.includes(doc.id));
  const selectedNames = selectedDocs.map((doc) => doc.title).join(", ");
  const scopeHeaderLabel = scope.length
    ? selectedNames || "Selected documents"
    : ready.length ? "All ready documents" : "No ready documents";
  const scopeDescription = scope.length
    ? `Searching only in: ${selectedNames || "selected documents"}`
    : `Searching all ${ready.length} ready documents`;

  return (
    <div className="flex h-full flex-col">
      <div className="chat-scopebar flex items-center justify-between gap-3 border-b border-stone-200 px-4 py-2 text-sm">
        <div className="chat-scope-summary flex min-w-0 flex-1 items-center gap-2">
          <span className="mobile-search-label shrink-0 text-slate-600">Searching in:</span>
          <span className="chat-selected-documents truncate font-medium" title={scopeHeaderLabel}>
            {scopeHeaderLabel}
          </span>
        </div>

        <div className="chat-scope-controls flex shrink-0 items-center gap-2">
          <input
            ref={uploadInput}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.md"
            className="hidden"
            aria-label="Choose documents to upload"
            onChange={(event) => {
              uploadFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <ThemeToggle />
          <div className="relative">
            <button
              className="chat-scope-trigger btn btn-ghost whitespace-nowrap py-1"
              onClick={() => setShowScope((isOpen) => !isOpen)}
              aria-label={scopeDescription}
              title={scopeDescription}
              aria-expanded={showScope}
            >
              {`All documents (${docs.length})`}
            </button>
            {showScope && (
              <div className="chat-scope-menu absolute right-0 z-10 mt-1 w-64 rounded-lg border border-stone-200 bg-white p-2 shadow-lg">
                {docs.length === 0 && (
                  <p className="p-2 text-xs text-slate-500">No documents yet.</p>
                )}
                {docs.map((document) => {
                  const isSelected = scope.includes(document.id);
                  const isReady = document.status === "ready";

                  return (
                    <label key={document.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-stone-100">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={savingScope || (!isReady && !isSelected)}
                        onChange={() => toggleDoc(document.id)}
                      />
                      <span className="min-w-0 flex-1 truncate">{document.title}</span>
                      {!isReady && <span className="shrink-0 text-xs text-slate-500">{document.status}</span>}
                    </label>
                  );
                })}
                <p className="px-2 pt-1 text-xs text-slate-500">
                  {scope.length ? "Only checked documents will be searched." : "None selected = search all."}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-6">
        <div className="mx-auto max-w-3xl space-y-4">
          {uploadError && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{uploadError}</p>}
          {messages.length === 0 && !busy && (
            <div className="py-10 text-center">
              <h1 className="text-2xl font-extrabold">What would you like to know?</h1>
              {ready.length === 0 ? (
                <>
                  <p className="mt-3 text-sm text-slate-600">Add a document to start a conversation with your files.</p>
                  <button className="btn btn-primary mt-4" onClick={() => uploadInput.current?.click()} disabled={uploading}>{uploading ? "Uploading…" : "+ Upload a document"}</button>
                  <p className="mt-2 text-xs text-slate-500">PDF, DOCX, TXT, or MD · up to 10 MB</p>
                </>
              ) : (
                <>
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {SUGGESTIONS.map((s) => <button key={s} className="suggestion-button btn btn-ghost" onClick={() => send(s)}>{s}</button>)}
                  </div>
                  <p className="mt-5 text-xs text-slate-500">Need another file? <button className="font-semibold text-orange-700 underline underline-offset-2" onClick={() => uploadInput.current?.click()} disabled={uploading}>{uploading ? "Uploading…" : "Upload a document"}</button></p>
                </>
              )}
            </div>
          )}
          {messages.map((m) => <Bubble key={m.id} m={m} />)}
          {busy && (
            <div className="w-fit rounded-2xl bg-stone-100 px-4 py-3 text-sm text-slate-500" aria-live="polite">
              Reading your documents <span className="dot">.</span><span className="dot" style={{ animationDelay: ".2s" }}>.</span><span className="dot" style={{ animationDelay: ".4s" }}>.</span>
            </div>
          )}
          <div ref={end} />
        </div>
      </div>

      <div className="border-t border-stone-200 p-3">
        <div className="mx-auto max-w-3xl">
          {error && <p role="alert" className="mb-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <div className="chat-input-row flex items-end gap-2">
            <textarea className="input max-h-40 resize-none" rows={1} value={input} maxLength={2000} disabled={busy}
              placeholder={ready.length ? "Ask a question about your documents" : "Upload a document first"}
              onChange={(e) => setInput(e.target.value)} onKeyDown={onKey} aria-label="Your question" />
            <button className="btn btn-primary" onClick={() => send()} disabled={busy || !input.trim() || ready.length === 0}>Send</button>
          </div>
          <p className="chat-helper mt-1 text-xs text-slate-500">Enter to send, Shift+Enter for a new line. Answers can contain mistakes, so check the sources.</p>
        </div>
      </div>
    </div>
  );
}
