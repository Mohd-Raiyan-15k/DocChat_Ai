import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate, useParams, useLocation } from "react-router-dom";
import { api } from "../api.js";
import { useAuth } from "../auth.jsx";
import Logo from "./Logo.jsx";

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [chats, setChats] = useState([]);
  const [docs, setDocs] = useState([]);
  const [open, setOpen] = useState(false);

  const reload = useCallback(async () => {
    const [nextChats, nextDocs] = await Promise.all([
      api("/conversations/").catch(() => null),
      api("/documents/").catch(() => null),
    ]);
    if (nextChats) setChats(nextChats);
    if (nextDocs) setDocs(nextDocs);
  }, []);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => setOpen(false), [loc.pathname]);

  async function removeChat(e, id) {
    e.preventDefault(); e.stopPropagation();
    if (!window.confirm("Delete this chat?")) return;
    await api(`/conversations/${id}/`, { method: "DELETE" });
    if (loc.pathname.endsWith(`/c/${id}`)) nav("/app/c");
    reload();
  }

  const link = ({ isActive }) =>
    `block truncate rounded-lg px-3 py-2 text-sm ${isActive ? "bg-orange-100 font-semibold text-orange-900" : "text-slate-700 hover:bg-stone-200"}`;

  return (
    <div className="app-shell flex h-screen">
      {open && <div className="fixed inset-0 z-20 bg-black/30 md:hidden" onClick={() => setOpen(false)} />}
      <aside className={`app-sidebar fixed z-30 flex h-full w-72 flex-col border-r border-stone-200 bg-stone-100 p-3 transition-transform md:static md:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <Logo className="px-2 py-2 text-lg" />
        <button className="btn btn-primary mt-3" onClick={() => nav("/app/c")}>+ New chat</button>
        <NavLink to="/app/documents" className={(s) => `mt-2 ${link(s)}`}>My documents ({docs.length})</NavLink>
        <p className="mt-4 px-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Recent chats</p>
        <nav className="mt-1 flex-1 space-y-0.5 overflow-y-auto">
          {chats.length === 0 && <p className="px-3 py-2 text-sm text-slate-500">No chats yet.</p>}
          {chats.map((c) => (
            <NavLink key={c.id} to={`/app/c/${c.id}`} className={(s) => `group flex items-center justify-between ${link(s)}`}>
              <span className="truncate">{c.title}</span>
              <button aria-label="Delete chat" className="ml-2 hidden text-slate-400 hover:text-red-600 group-hover:block" onClick={(e) => removeChat(e, c.id)}>x</button>
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center justify-between border-t border-stone-200 pt-3 text-sm">
          <span className="truncate font-semibold">{user.username}</span>
          <button className="btn btn-ghost px-2.5 py-1" onClick={() => { logout(); nav("/"); }}>Log out</button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-stone-200 bg-white px-4 py-2.5 md:hidden">
          <button className="btn btn-ghost px-2.5 py-1" onClick={() => setOpen(true)} aria-label="Open menu">Menu</button>
          <Logo />
        </header>
        <main className="min-h-0 flex-1 bg-white"><Outlet context={{ chats, docs, reload }} /></main>
      </div>
    </div>
  );
}
