import { createContext, useContext, useEffect, useState } from "react";
import { api, tokenStore } from "./api.js";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!tokenStore.get());

  useEffect(() => {
    if (tokenStore.get()) {
      api("/auth/me/")
        .then(setUser)
        .catch(() => { tokenStore.clear(); setUser(null); })
        .finally(() => setReady(true));
    }
  }, []);

  async function login(email, password) {
    const t = await api("/auth/login/", { method: "POST", body: { email, password } });
    tokenStore.set(t.access);
    try {
      setUser(await api("/auth/me/"));
    } catch (error) {
      tokenStore.clear();
      setUser(null);
      throw error;
    }
  }
  async function register(data) {
    await api("/auth/register/", { method: "POST", body: data });
    await login(data.email, data.password);
  }
  const logout = () => { tokenStore.clear(); setUser(null); };

  return <Ctx.Provider value={{ user, ready, login, register, logout }}>{children}</Ctx.Provider>;
}
