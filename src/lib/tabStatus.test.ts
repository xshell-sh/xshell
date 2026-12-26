import { describe, expect, test } from "vitest";
import type { Tab } from "../types";
import { followLiveSessions, groupStatus, newAlerts, nextStatus, updateStatuses, type LiveAgent } from "./tabStatus";

const tab = (over: Partial<Tab> = {}): Tab => ({ id: "t1", type: "terminal", title: "Old", sessionId: "s1", projectPath: "C:\\p", projectName: "p", agent: "claude", ...over });
const live = (over: Partial<LiveAgent> = {}): Record<string, LiveAgent> => ({ t1: { session_id: "s2", status: "idle", project_path: null, name: "New", ...over } });

describe("following the live session", () => {
  test("after /clear or /resume the tab points at the new session", () => {
    expect(followLiveSessions([tab()], live())[0]).toMatchObject({ sessionId: "s2", title: "New" });
  });
  test("after /cd the tab moves to the new folder", () => {
    expect(followLiveSessions([tab()], live({ session_id: "s1", project_path: "C:\\p\\sub" }))[0]).toMatchObject({ sessionId: "s1", projectPath: "C:\\p\\sub", projectName: "sub" });
  });
  test("nothing changed returns the same array", () => {
    const tabs = [tab()];
    expect(followLiveSessions(tabs, live({ session_id: "s1", project_path: "c:\\P" }))).toBe(tabs);
  });
  test("raw shells and other agents are never relinked", () => {
    const tabs = [tab({ shellMode: "raw", agent: undefined }), tab({ id: "t2", agent: "codex" })];
    expect(followLiveSessions(tabs, { ...live(), t2: live().t1 })).toBe(tabs);
  });
});

describe("tab status", () => {
  test("live state wins", () => {
    expect(nextStatus(undefined, "busy", false)).toBe("working");
    expect(nextStatus("working", "waiting", true)).toBe("waiting");
  });
  test("finishing in the background is marked done until seen", () => {
    expect(nextStatus("working", "idle", false)).toBe("done");
    expect(nextStatus("done", "idle", false)).toBe("done");
    expect(nextStatus("done", "idle", true)).toBeUndefined();
    expect(nextStatus("working", "idle", true)).toBeUndefined();
  });
  test("without live state a bell's mark stays until the tab is seen", () => {
    expect(nextStatus("waiting", undefined, false)).toBe("waiting");
    expect(nextStatus("waiting", undefined, true)).toBeUndefined();
  });
  test("a vanished agent does not leave the tab working", () => {
    expect(nextStatus("working", undefined, false)).toBeUndefined();
  });
});

describe("across tabs", () => {
  test("a group shows its most urgent pane", () => {
    expect(groupStatus(["working", "waiting", undefined, "done"])).toBe("waiting");
    expect(groupStatus(["working", "done"])).toBe("done");
    expect(groupStatus([undefined])).toBeUndefined();
  });
  test("statuses follow live state and closed tabs are dropped", () => {
    const l = { a: { ...live().t1, status: "busy" } };
    expect(updateStatuses({ gone: "done", b: "waiting" }, ["a", "b"], l, () => false)).toEqual({ a: "working", b: "waiting" });
  });
  test("no change returns the same object", () => {
    const prev = { b: "waiting" as const };
    expect(updateStatuses(prev, ["b"], {}, () => false)).toBe(prev);
  });
  test("alerts once, when a tab starts waiting or finishes", () => {
    expect(newAlerts({ a: "working", b: "waiting" }, { a: "done", b: "waiting", c: "waiting", d: "working" })).toEqual(["a", "c"]);
  });
});
