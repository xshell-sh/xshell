import type { Tab } from "../types";

export type TabStatus = "working" | "waiting" | "done";

// One entry per terminal hosting an agent whose live state the backend can read.
export interface LiveAgent {
  session_id: string;
  status: string | null;
  project_path: string | null;
  name: string | null;
}

// `live` is the agent's own report; undefined when it doesn't report one (shells, most agents),
// in which case only an attention signal can have marked the tab. `visible` = the user sees it now.
export function nextStatus(prev: TabStatus | undefined, live: string | null | undefined, visible: boolean): TabStatus | undefined {
  if (live === "busy") return "working";
  if (live === "waiting") return "waiting";
  if (visible) return undefined;
  if (live === "idle") return prev && "done";
  return prev === "working" ? undefined : prev;
}

const samePath = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

// Point Claude tabs at the session their process is really in: /clear and /resume switch
// sessions, /cd moves one to another folder. Returns `tabs` itself when nothing changed.
export function followLiveSessions(tabs: Tab[], live: Record<string, LiveAgent>): Tab[] {
  let changed = false;
  const next = tabs.map(tab => {
    const agent = live[tab.id];
    if (!agent || tab.shellMode === "raw" || (tab.agent || "claude") !== "claude") return tab;
    const switched = agent.session_id !== tab.sessionId;
    const moved = !!agent.project_path && !samePath(agent.project_path, tab.projectPath || "");
    if (!switched && !moved) return tab;
    changed = true;
    return {
      ...tab,
      ...(switched && { sessionId: agent.session_id, title: agent.name || "New Chat" }),
      ...(moved && { projectPath: agent.project_path!, projectName: agent.project_path!.split(/[\\/]/).filter(Boolean).pop() || agent.project_path! }),
    };
  });
  return changed ? next : tabs;
}

export function groupStatus(statuses: (TabStatus | undefined)[]): TabStatus | undefined {
  return (["waiting", "done", "working"] as const).find(s => statuses.includes(s));
}

export function updateStatuses(prev: Record<string, TabStatus>, tabIds: string[], live: Record<string, LiveAgent>, isVisible: (id: string) => boolean): Record<string, TabStatus> {
  const next: Record<string, TabStatus> = {};
  for (const id of tabIds) {
    const status = nextStatus(prev[id], live[id]?.status, isVisible(id));
    if (status) next[id] = status;
  }
  const keys = Object.keys(next);
  const same = keys.length === Object.keys(prev).length && keys.every(k => prev[k] === next[k]);
  return same ? prev : next;
}

// Tabs that newly need the user, i.e. worth flashing the taskbar for.
export function newAlerts(prev: Record<string, TabStatus>, next: Record<string, TabStatus>): string[] {
  return Object.keys(next).filter(id => next[id] !== "working" && next[id] !== prev[id]);
}
