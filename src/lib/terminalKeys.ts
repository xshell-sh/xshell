export type KeyAction =
  | { type: "zoom"; delta: 1 | -1 }
  | { type: "zoomReset" }
  | { type: "paste" }
  | { type: "copy" }
  | { type: "send"; data: string };

type KeyInput = Pick<KeyboardEvent, "type" | "key" | "ctrlKey" | "shiftKey" | "altKey" | "metaKey">;

// Keys the app handles itself. null = let xterm encode the key and send it to the PTY.
export function keyAction(ev: KeyInput, ctx: { isAgent: boolean; shellId?: string; hasSelection: boolean }): KeyAction | null {
  if (ev.type !== "keydown") return null;
  // Terminals encode Shift+Enter as plain Enter. ESC CR (Alt+Enter) is the newline key the agent
  // CLIs share. Shells keep xterm's encoding: they have no such binding.
  if (ctx.isAgent && ev.key === "Enter" && ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey) return { type: "send", data: "\x1b\r" };
  if (!ev.ctrlKey) return null;
  if (ev.key === "+" || ev.key === "=") return { type: "zoom", delta: 1 };
  const undoOnUnderscore = ctx.isAgent || !["powershell", "pwsh", "cmd"].includes(ctx.shellId || "");
  if (ev.key === "-" || (ev.key === "_" && !undoOnUnderscore)) return { type: "zoom", delta: -1 };
  // Undo in readline and the agent CLIs. Sent explicitly because xterm derives control codes
  // from the physical key, which is wrong on layouts where "_" is unshifted (AZERTY).
  if (ev.key === "_") return { type: "send", data: "\x1f" };
  if (ev.key === "0") return { type: "zoomReset" };
  if (ev.shiftKey || ev.altKey) return null;
  // Ctrl+Shift+V stays with xterm.
  if (ev.key.toLowerCase() === "v") return { type: "paste" };
  // Without a selection Ctrl+C must stay the interrupt signal.
  if (ev.key.toLowerCase() === "c" && ctx.hasSelection) return { type: "copy" };
  return null;
}
