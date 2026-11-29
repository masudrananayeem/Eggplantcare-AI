import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { checkHealth, getLiveModelInfo, type HealthStatus, type LiveModelInfo } from "@eggplant/shared";

type ServiceState = {
  checking: boolean;
  apiReady: boolean;
  health: HealthStatus | null;
  model: LiveModelInfo | null;
  refresh: () => void;
};

const ServiceContext = createContext<ServiceState>({ checking: true, apiReady: false, health: null, model: null, refresh: () => undefined });

export function ServiceProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<ServiceState, "refresh">>({ checking: true, apiReady: false, health: null, model: null });
  const refresh = useCallback(() => {
    setState(s => ({ ...s, checking: true }));
    checkHealth()
      .then(async health => {
        const model = health.aiConfigured ? await getLiveModelInfo().catch(() => ({ configured: true, reachable: false })) : { configured: false };
        setState({ checking: false, apiReady: Boolean(health.ok), health, model });
      })
      .catch(() => setState({ checking: false, apiReady: false, health: null, model: null }));
  }, []);
  useEffect(() => {
    refresh();
    // Re-check when the tab becomes visible again (e.g. after a free inference host woke up).
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refresh]);
  return <ServiceContext.Provider value={{ ...state, refresh }}>{children}</ServiceContext.Provider>;
}

export const useService = () => useContext(ServiceContext);

export function serviceSummary(s: ServiceState): { tone: "good" | "warn" | "bad"; text: string } {
  if (s.checking && !s.health) return { tone: "warn", text: "Checking service…" };
  if (!s.apiReady) return { tone: "bad", text: "API offline" };
  if (!s.health?.aiConfigured) return { tone: "warn", text: "Model not connected" };
  if (s.model?.info?.dummy) return { tone: "bad", text: "Test model connected" };
  if (s.model && s.model.reachable === false) return { tone: "warn", text: "Model host unreachable" };
  return { tone: "good", text: "Model connected" };
}
