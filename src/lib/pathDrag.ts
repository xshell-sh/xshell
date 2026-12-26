// Dropping file paths onto a terminal. Two sources share it: files dragged in from the OS (Tauri's
// native drop event, the only one that carries real paths) and rows of the file explorer panel.
// The panel uses pointer events because HTML5 drag and drop is unavailable on Windows while the
// native handler is enabled.
export const DROP_PATHS_EVENT = "xshell-drop-paths";

const DRAG_THRESHOLD_PX = 6;

export function dropPathsAt(x: number, y: number, paths: string[]): boolean {
  const terminal = document.elementFromPoint(x, y)?.closest(".terminal-container");
  if (!terminal || paths.length === 0) return false;
  terminal.dispatchEvent(new CustomEvent(DROP_PATHS_EVENT, { detail: paths }));
  return true;
}

export function startPathDrag(down: PointerEvent, path: string): void {
  if (down.button !== 0) return;
  let ghost: HTMLElement | null = null;

  const onMove = (e: PointerEvent) => {
    if (!ghost) {
      if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < DRAG_THRESHOLD_PX) return;
      ghost = document.createElement("div");
      ghost.className = "tab-drag-ghost";
      ghost.textContent = path.split(/[\\/]/).filter(Boolean).pop() || path;
      document.body.append(ghost);
    }
    ghost.style.left = `${e.clientX + 14}px`;
    ghost.style.top = `${e.clientY + 12}px`;
  };
  const stop = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", stop);
    window.removeEventListener("keydown", onKey, true);
    ghost?.remove();
  };
  const onUp = (e: PointerEvent) => {
    const dragged = !!ghost;
    stop();
    if (!dragged) return;
    // The browser fires a click right after pointerup when both land on the same row.
    const swallow = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, true), 0);
    dropPathsAt(e.clientX, e.clientY, [path]);
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); stop(); } };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", stop);
  window.addEventListener("keydown", onKey, true);
}
