import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../auth.jsx";
import Logo from "../components/Logo.jsx";

export default function Auth({ mode }) {
  const isLogin = mode === "login";
  const { user, login, register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ username: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  if (user) return <Navigate to="/app/c" replace />;

  async function submit(e) {
    e.preventDefault();
    setError("");

    const form = new FormData(e.currentTarget);
    const values = {
      username: String(form.get("username") || "").trim(),
      email: String(form.get("email") || "").trim(),
      password: String(form.get("password") || ""),
    };

    if (
      isLogin
        ? !values.email || !values.password
        : !values.username || !values.email || !values.password
    ) {
      setError(
        isLogin
          ? "Enter your email and password."
          : "Enter your username, email and password.",
      );
      return;
    }

    setBusy(true);
    try {
      isLogin
        ? await login(values.email, values.password)
        : await register(values);
      nav("/app/c");
    } catch (err) {
      setError(
        err.message === "No active account found with the given credentials"
          ? "Wrong username or password."
          : err.message,
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-page flex min-h-screen flex-col items-center justify-center p-4">
      <Link to="/">
        <Logo className="mb-6 text-xl" />
      </Link>
      <form
        onSubmit={submit}
        noValidate
        className="auth-card w-full max-w-sm space-y-3 rounded-xl border border-stone-200 bg-white p-6 shadow-sm"
      >
        <h1 className="auth-heading text-2xl font-extrabold">
          {isLogin ? "Welcome back" : "Create your account"}
        </h1>
        <label className="block text-sm font-semibold">
          {isLogin ? "Email" : "Username"}
          <input
            className="input mt-1"
            type={isLogin ? "email" : "text"}
            name={isLogin ? "email" : "username"}
            value={isLogin ? f.email : f.username}
            onChange={set(isLogin ? "email" : "username")}
            autoComplete={isLogin ? "email" : "username"}
            required
          />
        </label>
        {!isLogin && (
          <label className="block text-sm font-semibold">
            Email
            <input
              className="input mt-1"
              type="email"
              name="email"
              value={f.email}
              onChange={set("email")}
              autoComplete="email"
              required
            />
          </label>
        )}
        <label className="block text-sm font-semibold">
          Password
          <input
            className="input mt-1"
            type="password"
            name="password"
            minLength={isLogin ? undefined : 6}
            value={f.password}
            onChange={set("password")}
            autoComplete={isLogin ? "current-password" : "new-password"}
            placeholder={isLogin ? "" : "At least 6 characters"}
            required
          />
        </label>
        {error && (
          <p
            role="alert"
            className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {error}
          </p>
        )}
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? "Please wait" : isLogin ? "Log in" : "Create account"}
        </button>
        <p className="text-center text-sm text-slate-600">
          {isLogin ? "New here? " : "Already have an account? "}
          <Link
            className="font-semibold text-orange-700 underline"
            to={isLogin ? "/register" : "/login"}
          >
            {isLogin ? "Create an account" : "Log in"}
          </Link>
        </p>
      </form>
    </div>
  );
}
