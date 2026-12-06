import { createContext, useContext, useState, type ReactNode } from "react";
import type { Workspace } from "./types";

// Which workspace the UI shows. Only a view preference is kept in localStorage —
// all records themselves live in the backend database.
interface WsCtx {
  ws: Workspace;
  setWs: (w: Workspace) => void;
  isSample: boolean;
  q: (path: string) => string;
}
const Ctx = createContext<WsCtx | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [ws, setWsState] = useState<Workspace>(
    () => (localStorage.getItem("kk_ws") as Workspace | null) ?? "real",
  );
  const setWs = (w: Workspace) => {
    localStorage.setItem("kk_ws", w);
    setWsState(w);
  };
  const q = (path: string) => `${path}${path.includes("?") ? "&" : "?"}ws=${ws}`;
  return <Ctx.Provider value={{ ws, setWs, isSample: ws === "sample", q }}>{children}</Ctx.Provider>;
}

export function useWs() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useWs outside WorkspaceProvider");
  return c;
}
