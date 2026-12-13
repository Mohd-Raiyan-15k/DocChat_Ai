import { Link } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import Logo from "../components/Logo.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";

const FEATURES = [
  [
    "Upload anything",
    "PDF, Word, text or Markdown files up to 10 MB. Your documents stay private to your account.",
  ],
  [
    "Ask in plain English",
    "Get direct answers instead of searching page by page. Follow-up questions remember the conversation.",
  ],
  [
    "See the proof",
    "Every answer cites the exact passage and page it came from, so you can verify it in one click.",
  ],
];
const STEPS = [
  "Create a free account",
  "Upload your documents",
  "Ask questions and check the sources",
];

export default function Landing() {
  const { user } = useAuth();
  const cta = user
    ? { to: "/app/c", label: "Open DocChat" }
    : { to: "/register", label: "Get started free" };
  return (
    <div className="min-h-screen">
      <header className="landing-header mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo className="text-lg" />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          {!user && (
            <Link to="/login" className="btn btn-ghost">
              Log in
            </Link>
          )}
          <Link to={cta.to} className="btn btn-primary">
            {cta.label}
          </Link>
        </div>
      </header>

      <section className="landing-hero mx-auto max-w-6xl px-6 py-20 text-center">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-4xl font-extrabold leading-tight md:text-5xl">
            Stop searching through documents. Just ask them.
          </h1>
          <p className="landing-hero-copy mx-auto mt-4 max-w-2xl text-lg text-slate-600">
            Upload your reports, notes or contracts and get answers with
            citations, in seconds.
          </p>
          <Link
            to={cta.to}
            className="btn btn-primary mt-7 px-6 py-3 text-base"
          >
            {cta.label}
          </Link>
        </div>
      </section>

      <section className="landing-section mx-auto grid max-w-6xl gap-4 px-6 pb-12 md:grid-cols-3">
        {FEATURES.map(([t, d]) => (
          <div
            key={t}
            className="rounded-xl border border-stone-200 bg-white p-5"
          >
            <h2 className="font-extrabold">{t}</h2>
            <p className="mt-2 text-sm text-slate-600">{d}</p>
          </div>
        ))}
      </section>

      <section className="landing-section mx-auto max-w-6xl px-6 pb-16">
        <h2 className="text-2xl font-extrabold">How it works</h2>
        <ol className="mt-4 grid gap-3 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li
              key={s}
              className="landing-step flex items-center gap-3 rounded-xl bg-stone-100 p-4 font-semibold"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-600 text-white">
                {i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
      </section>
      <footer className="border-t border-stone-200 py-6 text-center text-sm text-slate-500">
        DocChat AI. Built with Django, FastAPI and React, Develop By{" "}
        <b>Mohd Raiyan</b>
      </footer>
    </div>
  );
}
