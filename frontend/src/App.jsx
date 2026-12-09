import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth.jsx";
import Landing from "./pages/Landing.jsx";
import Auth from "./pages/Auth.jsx";
import Layout from "./components/Layout.jsx";
import Chat from "./pages/Chat.jsx";
import Documents from "./pages/Documents.jsx";

function Protected({ children }) {
  const { user, ready } = useAuth();
  if (!ready) return <p className="p-10 text-center text-sm text-slate-500">Loading</p>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Auth mode="login" />} />
      <Route path="/register" element={<Auth mode="register" />} />
      <Route path="/app" element={<Protected><Layout /></Protected>}>
        <Route index element={<Chat />} />
        <Route path="c" element={<Chat />} />
        <Route path="c/:id" element={<Chat />} />
        <Route path="documents" element={<Documents />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
