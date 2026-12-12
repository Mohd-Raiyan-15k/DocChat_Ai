import { useRef, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { api } from "../api.js";

const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function Documents() {
  const { docs, reload } = useOutletContext();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const [selected, setSelected] = useState([]);
  const [startingChat, setStartingChat] = useState(false);
  const input = useRef();
  const readyDocs = docs.filter((d) => d.status === "ready");
  const selectedIds = selected.filter((id) => readyDocs.some((d) => d.id === id));

  function toggleDocument(id) {
    setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function toggleAll() {
    setSelected(selectedIds.length === readyDocs.length ? [] : readyDocs.map((d) => d.id));
  }

  async function startChat() {
    if (!selectedIds.length || startingChat) return;
    setError("");
    setStartingChat(true);
    try {
      const conversation = await api("/conversations/", {
        method: "POST",
        body: { document_ids: selectedIds },
      });
      navigate(`/app/c/${conversation.id}`);
    } catch (e) {
      setError(`Could not start chat: ${e.message}`);
    } finally {
      setStartingChat(false);
    }
  }

  async function upload(files) {
    setError("");
    for (const file of files) {
      setBusy(file.name);
      const fd = new FormData();
      fd.append("file", file);
      try { await api("/documents/", { method: "POST", body: fd }); }
      catch (e) { setError(`${file.name}: ${e.message}`); }
    }
    setBusy(false); reload();
  }

  async function remove(d) {
    if (!window.confirm(`Delete "${d.title}"? Chats will no longer be able to use it.`)) return;
    await api(`/documents/${d.id}/`, { method: "DELETE" });
    reload();
  }

  return (
    <div className="documents-page h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-3xl">
        <h1 className="documents-title text-2xl font-extrabold">My documents</h1>
        <p className="mt-1 text-sm text-slate-600">Upload PDF, DOCX, TXT or MD files (max 10 MB each). Only you can see them.</p>

        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); upload([...e.dataTransfer.files]); }}
          className={`upload-dropzone mt-5 rounded-xl border-2 border-dashed p-8 text-center ${drag ? "border-orange-600 bg-orange-50" : "border-stone-300 bg-stone-50"}`}>
          <p className="font-semibold">{busy ? `Processing ${busy}` : "Drag files here"}</p>
          <button className="btn btn-primary mt-3" disabled={!!busy} onClick={() => input.current.click()}>Choose files</button>
          <input ref={input} type="file" multiple accept=".pdf,.docx,.txt,.md" className="hidden"
            onChange={(e) => { upload([...e.target.files]); e.target.value = ""; }} />
        </div>
        {error && <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        {readyDocs.length > 0 && (
          <section className="selection-panel mt-6 rounded-xl border border-orange-200 bg-orange-50/60 p-4 sm:p-5" aria-label="Choose documents for chat">
            <div className="selection-panel-header flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-bold text-slate-900">Choose what to chat with</h2>
                <p className="selection-panel-copy mt-1 text-xs text-slate-600">Select one or more ready documents. This chat will search only your selection.</p>
              </div>
              <button type="button" className="btn btn-ghost w-fit px-3 py-1.5 text-xs" onClick={toggleAll}>
                {selectedIds.length === readyDocs.length ? "Clear selection" : "Select all ready"}
              </button>
            </div>
            <p className="mt-3 text-[11px] font-semibold text-slate-500">{selectedIds.length} of {readyDocs.length} selected</p>
          </section>
        )}

        <ul className="mt-3 space-y-2">
          {docs.length === 0 && <li className="rounded-lg border border-stone-200 p-6 text-center text-sm text-slate-600">No documents yet. Upload one to start chatting with it.</li>}
          {docs.map((d) => (
            <li key={d.id} className={`document-row rounded-xl border p-3 transition sm:p-4 ${selectedIds.includes(d.id) ? "border-orange-400 bg-orange-50/50 shadow-sm" : "border-stone-200 bg-white"}`}>
              <label className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition focus-within:ring-2 focus-within:ring-orange-300 ${selectedIds.includes(d.id) ? "border-orange-500 bg-orange-600 text-white" : "border-stone-300 bg-white text-transparent hover:border-orange-400"}`} title={d.status === "ready" ? `Select ${d.title} for chat` : "Only ready documents can be selected"}>
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={selectedIds.includes(d.id)}
                  disabled={d.status !== "ready"}
                  onChange={() => toggleDocument(d.id)}
                  aria-label={`Select ${d.title} for chat`}
                />
                <span aria-hidden="true" className="text-base font-bold">✓</span>
              </label>
              <div className="document-row-content min-w-0">
                <p className="document-row-title truncate font-semibold">{d.title}</p>
                <p className="document-row-meta text-xs text-slate-500">
                  {kb(d.size)} - {d.pages} pages - {d.chunks} chunks - {new Date(d.created_at).toLocaleDateString()}
                </p>
                {d.status === "failed" && <p className="mt-1 text-xs text-red-600">Not indexed: {d.error || "unknown error"}. Delete and upload again.</p>}
              </div>
              <div className="document-row-actions flex shrink-0 items-center gap-2">
                <span className={`rounded px-2 py-0.5 text-xs font-semibold ${d.status === "ready" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>{d.status}</span>
                <button className="btn btn-ghost px-2.5 py-1 text-red-600" onClick={() => remove(d)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
        {readyDocs.length > 0 && (
          <div className="selection-footer sticky bottom-3 mt-5 flex flex-col gap-3 rounded-xl border border-stone-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-4">
            <p className="text-xs text-slate-600">
              {selectedIds.length
                ? <><strong className="text-slate-900">{selectedIds.length} document{selectedIds.length === 1 ? "" : "s"}</strong> selected for this chat</>
                : "Select at least one ready document to start a focused chat."}
            </p>
            <button type="button" className="btn btn-primary w-full sm:w-auto" disabled={!selectedIds.length || startingChat} onClick={startChat}>
              {startingChat ? "Starting chat…" : `Chat with ${selectedIds.length || "selected"} document${selectedIds.length === 1 ? "" : "s"}`}
              {!startingChat && <span aria-hidden="true">→</span>}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
