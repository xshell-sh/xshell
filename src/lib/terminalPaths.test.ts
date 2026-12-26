import { expect, test } from "vitest";
import { formatPaths } from "./terminalPaths";

const win = "C:\\dev\\a.txt";
const winSpace = "C:\\my files\\a.txt";

test("Git Bash gets a quoted path so backslashes survive", () => {
  expect(formatPaths([win], { isAgent: false, shellId: "gitbash" })).toBe("'C:\\dev\\a.txt' ");
});
test("POSIX shells escape quotes and expansions", () => {
  expect(formatPaths(["/tmp/it's $HOME"], { isAgent: false, shellId: "bash" })).toBe("'/tmp/it'\\''s $HOME' ");
  expect(formatPaths(["/tmp/a.txt"], { isAgent: false, shellId: "zsh" })).toBe("/tmp/a.txt ");
});
test("fish escapes backslashes and quotes its own way", () => {
  expect(formatPaths(["/tmp/it's"], { isAgent: false, shellId: "fish" })).toBe("'/tmp/it\\'s' ");
});
test("PowerShell does not expand $ in a path", () => {
  expect(formatPaths(["C:\\a $b\\it's"], { isAgent: false, shellId: "powershell" })).toBe("'C:\\a $b\\it''s' ");
});
test("cmd uses double quotes, also for its special characters", () => {
  expect(formatPaths([winSpace, "C:\\a&b"], { isAgent: false, shellId: "cmd" })).toBe('"C:\\my files\\a.txt" "C:\\a&b" ');
});
test("agents get readable paths", () => {
  expect(formatPaths([win, winSpace], { isAgent: true })).toBe('C:\\dev\\a.txt "C:\\my files\\a.txt" ');
});
test("a path with control characters cannot press Enter", () => {
  expect(formatPaths(["/tmp/a\rrm -rf x"], { isAgent: false, shellId: "bash" })).toBe("");
});
