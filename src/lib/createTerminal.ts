import { Terminal, type ITerminalOptions } from "@xterm/xterm";

// Ctrl+click (Cmd+click on macOS) opens links; a plain click stays free for selecting text.
export function openLinkOnModifier(openUrl: (url: string) => void) {
  return (ev: MouseEvent, url: string) => {
    if (!ev.ctrlKey && !ev.metaKey) return;
    ev.preventDefault();
    openUrl(url);
  };
}

export function createTerminal(options: ITerminalOptions, openUrl: (url: string) => void): Terminal {
  // Without a linkHandler xterm asks with confirm() and then calls window.open(), which does
  // nothing in the webview. This covers OSC 8 links; WebLinksAddon covers plain URLs.
  return new Terminal({ ...options, linkHandler: { activate: openLinkOnModifier(openUrl) } });
}

// Calls back when the program in the terminal asks for the user's attention: the bell, or one of
// the desktop-notification sequences (OSC 9, 99, 777).
export function onAttention(term: Terminal, callback: () => void): void {
  term.onBell(callback);
  // OSC 9;<number> is ConEmu's namespace (progress, cwd, ...), not a notification.
  term.parser.registerOscHandler(9, data => { if (!/^\d+(;|$)/.test(data)) callback(); return true; });
  term.parser.registerOscHandler(99, () => { callback(); return true; });
  term.parser.registerOscHandler(777, data => { if (data.startsWith("notify")) callback(); return true; });
}
