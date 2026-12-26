import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Tab } from "../types";
import { followLiveSessions, newAlerts, updateStatuses, type LiveAgent, type TabStatus } from "../lib/tabStatus";

const POLL_MS = 1500;

interface Options {
  tabs: Tab[];
  setTabs: (update: (prev: Tab[]) => Tab[]) => void;
  visibleTabIds: string[];
  onAlert: () => void;
}

// Keeps each tab's status dot current and its session link pointing at the live session.
export function useTabStatus({ tabs, setTabs, visibleTabIds, onAlert }: Options) {
  const [tabStatus, setTabStatus] = useState<Record<string, TabStatus>>({});
  const statusRef = useRef(tabStatus);
  const liveRef = useRef<Record<string, LiveAgent>>({});
  const latest = useRef({ tabs, visibleTabIds, onAlert });
  latest.current = { tabs, visibleTabIds, onAlert };

  const apply = useCallback((marked: Record<string, TabStatus>) => {
    const { tabs, visibleTabIds, onAlert } = latest.current;
    const isVisible = (id: string) => document.hasFocus() && visibleTabIds.includes(id);
    const next = updateStatuses(marked, tabs.map(t => t.id), liveRef.current, isVisible);
    if (!document.hasFocus() && newAlerts(statusRef.current, next).length > 0) onAlert();
    statusRef.current = next;
    setTabStatus(next);
  }, []);

  // Agents that report live state are tracked by polling; for them the bell adds nothing.
  const markAttention = useCallback((tabId: string) => {
    if (!liveRef.current[tabId]?.status) apply({ ...statusRef.current, [tabId]: "waiting" });
  }, [apply]);

  const hasTabs = tabs.length > 0;
  useEffect(() => {
    if (!hasTabs) return;
    let running = false;
    const poll = async () => {
      if (running) return;
      running = true;
      try {
        liveRef.current = await invoke<Record<string, LiveAgent>>("get_live_agents");
        setTabs(prev => followLiveSessions(prev, liveRef.current));
        apply(statusRef.current);
      } catch (_) {}
      running = false;
    };
    poll();
    const interval = setInterval(poll, POLL_MS);
    return () => clearInterval(interval);
  }, [hasTabs, setTabs, apply]);

  // Looking at a tab clears its mark right away.
  const visibleKey = visibleTabIds.join("|");
  useEffect(() => {
    const refresh = () => apply(statusRef.current);
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [visibleKey, apply]);

  return { tabStatus, markAttention };
}
