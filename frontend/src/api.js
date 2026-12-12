// In production, call Vercel's same-origin /api proxy. This avoids browser CORS
// preflights when the Render instance is waking from its free-tier sleep.
const BASE = (import.meta.env.DEV
  ? import.meta.env.VITE_API_BASE || "/api"
  : "/api").replace(/\/$/, "");
export const tokenStore = {
  get: () => localStorage.getItem("token"),
  set: (t) => localStorage.setItem("token", t),
  clear: () => localStorage.removeItem("token"),
};

export async function api(path, { method = "GET", body } = {}) {
  const isForm = body instanceof FormData;
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(isForm || !body ? {} : { "Content-Type": "application/json" }),
      ...(tokenStore.get()
        ? { Authorization: `Bearer ${tokenStore.get()}` }
        : {}),
    },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  if (
    res.status === 401 &&
    tokenStore.get() &&
    !path.startsWith("/auth/login")
  ) {
    tokenStore.clear();
    window.location.assign("/login");
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const msg = data && (data.detail || Object.values(data).flat().join(" "));
    throw new Error(msg || `Request failed (${res.status})`);
  }
  return data;
}
