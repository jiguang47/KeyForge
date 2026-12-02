import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, type DemoPersona, type ServiceHealthState } from "@/lib/api";

export type PortalView = "storefront" | "staff" | "admin";

export interface ToastNotice {
  id: string;
  title: string;
  detail?: string;
}

interface WorkspaceContextValue {
  personas: DemoPersona[];
  personasLoading: boolean;
  reloadPersonas: () => Promise<void>;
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
  serviceHealth: ServiceHealthState | null;
  refreshServiceHealth: () => Promise<void>;
  toasts: ToastNotice[];
  pushToast: (title: string, detail?: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [personas, setPersonas] = useState<DemoPersona[]>([]);
  const [personasLoading, setPersonasLoading] = useState<boolean>(true);
  const [buyerPersonaId, setBuyerPersonaIdState] = useState<string>("user_lin");

  const rawPortal = searchParams.get("portal");
  const portal: PortalView =
    rawPortal === "staff" || rawPortal === "admin" ? rawPortal : "storefront";

  const setPortal = useCallback(
    (p: PortalView) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (p === "storefront") {
            next.delete("portal");
          } else {
            next.set("portal", p);
          }
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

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
  const [serviceHealth, setServiceHealth] = useState<ServiceHealthState | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const pushToast = useCallback((title: string, detail?: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, title, detail }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const reloadPersonas = useCallback(async () => {
    try {
      const res = await api.getPersonas();
      if (res.personas && res.personas.length > 0) {
        setPersonas(res.personas);
      }
    } catch {
      // silent during background self-heal; service health indicator communicates offline state
    } finally {
      setPersonasLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadPersonas();
  }, [reloadPersonas]);

  useEffect(() => {
    if (personas.length > 0) return;
    const retryTimer = window.setInterval(reloadPersonas, 3000);
    return () => window.clearInterval(retryTimer);
  }, [personas.length, reloadPersonas]);

  const refreshServiceHealth = useCallback(async () => {
    const state = await api.checkServiceHealth();
    setServiceHealth(state);
    if (state.commerce && personas.length === 0) {
      reloadPersonas();
    }
  }, [personas.length, reloadPersonas]);

  useEffect(() => {
    refreshServiceHealth();
    const timer = window.setInterval(refreshServiceHealth, 10000);
    return () => window.clearInterval(timer);
  }, [refreshServiceHealth]);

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

  const askCopilot = useCallback(
    (question: string) => {
      setPortal("storefront");
      setCopilotOpen(true);
      setQueuedPrompt({ id: Date.now(), text: question });
    },
    [setPortal]
  );

  const value = useMemo(
    () => ({
      personas,
      personasLoading,
      reloadPersonas,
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
      serviceHealth,
      refreshServiceHealth,
      toasts,
      pushToast,
    }),
    [
      personas,
      personasLoading,
      reloadPersonas,
      buyerPersona,
      staffPersona,
      adminPersona,
      setBuyerPersonaId,
      portal,
      setPortal,
      copilotOpen,
      queuedPrompt,
      askCopilot,
      openHandoffCount,
      refreshHandoffBadge,
      serviceHealth,
      refreshServiceHealth,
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
