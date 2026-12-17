import { spawn } from "node:child_process";
import { tmpdir } from "node:os";

/**
 * Arguments for `claude -p`: print mode with no tools at all (`--tools ""`), no MCP servers, and nothing saved
 * to disk, so Claude can only read the prompt and write text back.
 */
export const CLAUDE_ARGS = ["-p", "--tools", "", "--strict-mcp-config", "--no-session-persistence", "--output-format", "text"];

/** Environment for the child: this app's secrets are left out, so they can't leak into the CLI even by accident. */
export function claudeEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const out = {} as NodeJS.ProcessEnv;
  for (const [k, v] of Object.entries(env)) if (!/^(PLAID_|FINANCE_DB_)/.test(k)) out[k] = v;
  return out;
}

/**
 * Sends one prompt to the local `claude` CLI (Claude Code, signed in on this computer) on stdin and returns its
 * reply. Runs from the temp folder so no project's settings, hooks or CLAUDE.md are loaded.
 */
export function askClaude(prompt: string, timeoutMs = 120_000, bin = process.env.RUNWAY_CLAUDE_BIN || "claude"): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, CLAUDE_ARGS, { cwd: tmpdir(), env: claudeEnv(), stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("Claude took too long to answer. Try again in a minute."));
    }, timeoutMs);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(new Error(e.code === "ENOENT" ? "The claude CLI isn't installed or isn't on PATH. Install Claude Code and sign in, then try again." : e.message));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(`claude exited with code ${code}${err ? `: ${err.trim().slice(0, 200)}` : ""}`));
    });
    child.stdin.end(prompt);
  });
}
