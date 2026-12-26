// @vitest-environment happy-dom
import { describe, expect, test, vi } from "vitest";
import { createTerminal, onAttention } from "./createTerminal";

const make = (open = vi.fn()) => createTerminal({ allowProposedApi: true }, open);
const write = (t: ReturnType<typeof make>, s: string) => new Promise<void>(r => t.write(s, r));

test("reports support for synchronized output (DEC 2026)", async () => {
  const term = make();
  const replies: string[] = [];
  term.onData(d => replies.push(d));
  await write(term, "\x1b[?2026$p");
  expect(replies).toEqual(["\x1b[?2026;2$y"]);
});

describe("OSC 8 links", () => {
  const activate = (mods: MouseEventInit) => {
    const open = vi.fn();
    make(open).options.linkHandler?.activate(new MouseEvent("mouseup", mods), "https://example.com", {} as never);
    return open;
  };
  test("open in the browser on Ctrl+click", () => {
    expect(activate({ ctrlKey: true })).toHaveBeenCalledWith("https://example.com");
  });
  test("a plain click uses our handler and does nothing", () => {
    expect(make().options.linkHandler).toBeTruthy();
    expect(activate({})).not.toHaveBeenCalled();
  });
});

describe("attention signals", () => {
  const count = async (s: string) => { const t = make(); const cb = vi.fn(); onAttention(t, cb); await write(t, s); return cb.mock.calls.length; };
  test.each([["bell", "\x07"], ["OSC 9", "\x1b]9;Approval requested\x07"], ["OSC 777", "\x1b]777;notify;t;b\x07"], ["OSC 99", "\x1b]99;;hi\x1b\\"]])("%s", async (_n, seq) => {
    expect(await count(seq)).toBe(1);
  });
  test("progress (OSC 9;4) and cwd (OSC 9;9) reports are not attention", async () => {
    expect(await count("\x1b]9;4;1;50\x07\x1b]9;9;C:\\\x07")).toBe(0);
  });
});
