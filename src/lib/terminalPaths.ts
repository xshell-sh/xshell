export interface PathTarget {
  isAgent: boolean;
  shellId?: string;
}

const PLAIN_PATH = /^[\p{L}\p{N}_\-./:\\~+@%]+$/u;

function quote(p: string, { isAgent, shellId }: PathTarget): string {
  if (isAgent) return /\s/.test(p) ? `"${p}"` : p;
  switch (shellId) {
    case "gitbash": case "bash": case "zsh":
      return PLAIN_PATH.test(p) && !p.includes("\\") ? p : `'${p.replace(/'/g, "'\\''")}'`;
    case "fish":
      return PLAIN_PATH.test(p) && !p.includes("\\") ? p : `'${p.replace(/[\\']/g, "\\$&")}'`;
    case "powershell": case "pwsh":
      return PLAIN_PATH.test(p) && !p.startsWith("@") ? p : `'${p.replace(/'/g, "''")}'`;
    default:
      return PLAIN_PATH.test(p) ? p : `"${p}"`;
  }
}

// Text to insert at the prompt for dropped or picked files. The trailing space lets the user keep typing.
export function formatPaths(paths: string[], target: PathTarget): string {
  // A newline is legal in a Unix file name and would submit the prompt.
  const safe = paths.filter(p => !/[\x00-\x1f\x7f]/.test(p));
  return safe.length ? safe.map(p => quote(p, target)).join(" ") + " " : "";
}
