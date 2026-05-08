import { createContext, useCallback, useContext, useState } from "react";

interface Toast {
  id: number;
  message: string;
  kind: "info" | "error";
}

const ToastCtx = createContext<{
  push: (msg: string, kind?: "info" | "error") => void;
} | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback(
    (message: string, kind: "info" | "error" = "info") => {
      const id = Date.now() + Math.random();
      setToasts((t) => [...t, { id, message, kind }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
    },
    [],
  );

  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      {toasts.map((t) => (
        <div key={t.id} className={`toast${t.kind === "error" ? " error" : ""}`}>
          {t.message}
        </div>
      ))}
    </ToastCtx.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("ToastProvider missing");
  return ctx;
}
