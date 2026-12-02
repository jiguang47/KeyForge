import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, type DemoPersona } from "@/lib/api";

export type PortalView = "storefront" | "staff" | "admin";

export interface ToastNotice {
  id: string;
  title: string;
  detail?: string;
}

interface WorkspaceContextValue {
  personas: DemoPersona[];
  buyerPersona: DemoPersona | null;
  staffPersona: DemoPersona | null;
  adminPersona: DemoPersona | null;
  setBuyerPersonaId: (id: string) => void;
  portal: PortalView;
  setPortal: (p: PortalView) => void;
  copilotOpen: boolean;
  setCopilotOpen: (open: boolean) => void;
  queuedPrompt: { id: number; text: string } | null;
  askCopilot: (question: string) => void;
  openHandoffCount: number;
  refreshHandoffBadge: () => Promise<void>;
  toasts: ToastNotice[];
  pushToast: (title: string, detail?: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [personas, setPersonas] = useState<DemoPersona[]>([]);
  const [buyerPersonaId, setBuyerPersonaIdState] = useState<string>("user_lin");
  const [portal, setPortal] = useState<PortalView>("storefront");
  const [copilotOpen, setCopilotOpen] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true
  );

  useEffect(() => {
    const mql = window.matchMedia("(min-width: 1024px)");
    setCopilotOpen(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setCopilotOpen(e.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);
  const [queuedPrompt, setQueuedPrompt] = useState<{ id: number; text: string } | null>(null);
  const [openHandoffCount, setOpenHandoffCount] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const pushToast = useCallback((title: string, detail?: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, title, detail }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  useEffect(() => {
    api
      .getPersonas()
      .then((res) => {
        setPersonas(res.personas || []);
      })
      .catch((err) => {
        console.error("加载演示身份失败:", err);
      });
  }, []);

  const buyerPersona = useMemo(
    () =>
      personas.find((p) => p.id === buyerPersonaId && p.role === "user") ||
      personas.find((p) => p.role === "user") ||
      null,
    [personas, buyerPersonaId]
  );

  const staffPersona = useMemo(
    () => personas.find((p) => p.role === "staff") || null,
    [personas]
  );

  const adminPersona = useMemo(
    () => personas.find((p) => p.role === "admin") || null,
    [personas]
  );

  const refreshHandoffBadge = useCallback(async () => {
    if (!staffPersona) return;
    try {
      const list = await api.getHandoffs(staffPersona.access_token);
      setOpenHandoffCount(list.length);
    } catch {
      // ignore transient offline
    }
  }, [staffPersona]);

  useEffect(() => {
    refreshHandoffBadge();
    const timer = window.setInterval(refreshHandoffBadge, 5000);
    return () => window.clearInterval(timer);
  }, [refreshHandoffBadge]);

  const setBuyerPersonaId = useCallback(
    (id: string) => {
      setBuyerPersonaIdState(id);
      const found = personas.find((p) => p.id === id);
      if (found) {
        pushToast(`已切换当前买家身份：${found.name}`, found.badge);
      }
    },
    [personas, pushToast]
  );

  const askCopilot = useCallback((question: string) => {
    setPortal("storefront");
    setCopilotOpen(true);
    setQueuedPrompt({ id: Date.now(), text: question });
  }, []);

  const value = useMemo(
    () => ({
      personas,
      buyerPersona,
      staffPersona,
      adminPersona,
      setBuyerPersonaId,
      portal,
      setPortal,
      copilotOpen,
      setCopilotOpen,
      queuedPrompt,
      askCopilot,
      openHandoffCount,
      refreshHandoffBadge,
      toasts,
      pushToast,
    }),
    [
      personas,
      buyerPersona,
      staffPersona,
      adminPersona,
      setBuyerPersonaId,
      portal,
      copilotOpen,
      queuedPrompt,
      askCopilot,
      openHandoffCount,
      refreshHandoffBadge,
      toasts,
      pushToast,
    ]
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used within WorkspaceProvider");
  return ctx;
}
