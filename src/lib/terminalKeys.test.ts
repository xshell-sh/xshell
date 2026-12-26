import { describe, expect, test } from "vitest";
import { keyAction } from "./terminalKeys";

const key = (k: string, mods: Partial<KeyboardEvent> = {}) => ({ type: "keydown", key: k, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, ...mods });
const agent = { isAgent: true, hasSelection: false };
const shell = { isAgent: false, hasSelection: false };

describe("Shift+Enter", () => {
  test("inserts a newline in agent tabs", () => {
    expect(keyAction(key("Enter", { shiftKey: true }), agent)).toEqual({ type: "send", data: "\x1b\r" });
  });
  test("is left to the shell in raw shell tabs", () => {
    expect(keyAction(key("Enter", { shiftKey: true }), shell)).toBeNull();
  });
  test("plain Enter still submits", () => {
    expect(keyAction(key("Enter"), agent)).toBeNull();
  });
});

describe("Ctrl+_", () => {
  test.each([["agent", agent], ["Git Bash", { ...shell, shellId: "gitbash" }], ["zsh", { ...shell, shellId: "zsh" }]])("sends undo in %s tabs instead of zooming", (_n, ctx) => {
    expect(keyAction(key("_", { ctrlKey: true, shiftKey: true }), ctx)).toEqual({ type: "send", data: "\x1f" });
  });
  test.each(["powershell", "pwsh", "cmd"])("still zooms in %s, which would type a stray character", shellId => {
    expect(keyAction(key("_", { ctrlKey: true, shiftKey: true }), { ...shell, shellId })).toEqual({ type: "zoom", delta: -1 });
  });
  test("Ctrl+- still zooms out", () => {
    expect(keyAction(key("-", { ctrlKey: true }), agent)).toEqual({ type: "zoom", delta: -1 });
  });
});

describe("unchanged shortcuts", () => {
  test("Ctrl+C copies only with a selection", () => {
    expect(keyAction(key("c", { ctrlKey: true }), { ...agent, hasSelection: true })).toEqual({ type: "copy" });
    expect(keyAction(key("c", { ctrlKey: true }), agent)).toBeNull();
  });
  test("Ctrl+V pastes", () => {
    expect(keyAction(key("v", { ctrlKey: true }), shell)).toEqual({ type: "paste" });
  });
});
