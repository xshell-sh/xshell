// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import { DROP_PATHS_EVENT, dropPathsAt, startPathDrag } from "./pathDrag";

const dropped = vi.fn();
let terminal: HTMLElement, row: HTMLElement;

beforeEach(() => {
  dropped.mockClear();
  document.body.innerHTML = '<div class="row"></div><div class="terminal-container"><canvas></canvas></div>';
  row = document.querySelector(".row")!;
  terminal = document.querySelector(".terminal-container")!;
  terminal.addEventListener(DROP_PATHS_EVENT, e => dropped((e as CustomEvent<string[]>).detail));
  // No layout in happy-dom: the terminal covers x >= 100.
  document.elementFromPoint = x => (x >= 100 ? terminal.querySelector("canvas") : row);
});

const pointer = (type: string, x: number, buttons = 1) => new PointerEvent(type, { clientX: x, clientY: 5, buttons, button: 0, bubbles: true });

test("the window delivers real paths for files dropped from the OS", () => {
  const conf = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
  expect(conf.app.windows[0].dragDropEnabled).toBe(true);
});
test("dropped paths reach the terminal under the pointer", () => {
  expect(dropPathsAt(150, 5, ["C:\\a.txt", "C:\\b"])).toBe(true);
  expect(dropped).toHaveBeenCalledWith(["C:\\a.txt", "C:\\b"]);
});
test("a drop outside any terminal is ignored", () => {
  expect(dropPathsAt(10, 5, ["C:\\a.txt"])).toBe(false);
  expect(dropped).not.toHaveBeenCalled();
});
test("dragging a file row onto a terminal drops its path and is not a click", () => {
  const click = vi.fn();
  row.addEventListener("click", click);
  startPathDrag(pointer("pointerdown", 10), "C:\\a.txt");
  window.dispatchEvent(pointer("pointermove", 150));
  window.dispatchEvent(pointer("pointerup", 150));
  row.click();
  expect(dropped).toHaveBeenCalledWith(["C:\\a.txt"]);
  expect(click).not.toHaveBeenCalled();
});
test("pressing without moving stays a click", async () => {
  const click = vi.fn();
  row.addEventListener("click", click);
  startPathDrag(pointer("pointerdown", 150), "C:\\a.txt");
  window.dispatchEvent(pointer("pointerup", 151));
  row.click();
  expect(dropped).not.toHaveBeenCalled();
  expect(click).toHaveBeenCalledOnce();
});
test("Escape cancels a drag", () => {
  startPathDrag(pointer("pointerdown", 10), "C:\\a.txt");
  window.dispatchEvent(pointer("pointermove", 150));
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  window.dispatchEvent(pointer("pointerup", 150));
  expect(dropped).not.toHaveBeenCalled();
  expect(document.querySelector(".tab-drag-ghost")).toBeNull();
});
