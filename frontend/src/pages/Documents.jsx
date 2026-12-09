import { useRef, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { api } from "../api.js";

const kb = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function Documents() {
  const { docs, reload } = useOutletContext();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const input = useRef();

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
    <div className="h-full overflow-y-auto p-6">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-extrabold">My documents</h1>
        <p className="mt-1 text-sm text-slate-600">Upload PDF, DOCX, TXT or MD files (max 10 MB each). Only you can see them.</p>

        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); upload([...e.dataTransfer.files]); }}
          className={`mt-5 rounded-xl border-2 border-dashed p-8 text-center ${drag ? "border-orange-600 bg-orange-50" : "border-stone-300 bg-stone-50"}`}>
          <p className="font-semibold">{busy ? `Processing ${busy}` : "Drag files here"}</p>
          <button className="btn btn-primary mt-3" disabled={!!busy} onClick={() => input.current.click()}>Choose files</button>
          <input ref={input} type="file" multiple accept=".pdf,.docx,.txt,.md" className="hidden"
            onChange={(e) => { upload([...e.target.files]); e.target.value = ""; }} />
        </div>
        {error && <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <ul className="mt-6 space-y-2">
          {docs.length === 0 && <li className="rounded-lg border border-stone-200 p-6 text-center text-sm text-slate-600">No documents yet. Upload one to start chatting with it.</li>}
          {docs.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 p-4">
              <div className="min-w-0">
                <p className="truncate font-semibold">{d.title}</p>
                <p className="text-xs text-slate-500">
                  {kb(d.size)} - {d.pages} pages - {d.chunks} chunks - {new Date(d.created_at).toLocaleDateString()}
                </p>
                {d.status === "failed" && <p className="mt-1 text-xs text-red-600">Not indexed: {d.error || "unknown error"}. Delete and upload again.</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className={`rounded px-2 py-0.5 text-xs font-semibold ${d.status === "ready" ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>{d.status}</span>
                <button className="btn btn-ghost px-2.5 py-1 text-red-600" onClick={() => remove(d)}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
        {docs.some((d) => d.status === "ready") && <Link to="/app/c" className="btn btn-primary mt-6">Start chatting</Link>}
      </div>
    </div>
  );
}
