import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

// Loads next.config.ts in a fresh process with the given environment and returns what it exported.
function loadConfig(env: Record<string, string>) {
  const script = 'const c = (await import("./next.config.ts")).default; console.log(JSON.stringify({ output: c.output ?? null, basePath: c.basePath ?? null }));';
  const base = { ...process.env };
  for (const k of ["RUNWAY_STATIC", "RUNWAY_DEMO", "RUNWAY_BASE_PATH"]) delete base[k];
  return execFileSync(process.execPath, ["--input-type=module", "-e", script], { env: { ...base, ...env }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

test("the static build refuses to run without demo mode", () => {
  assert.throws(() => loadConfig({ RUNWAY_STATIC: "1" }), /needs RUNWAY_DEMO=1/);
});

test("the static demo build exports plain files under the base path", () => {
  const c = JSON.parse(loadConfig({ RUNWAY_STATIC: "1", RUNWAY_DEMO: "1", RUNWAY_BASE_PATH: "/runway" }));
  assert.deepEqual(c, { output: "export", basePath: "/runway" });
});

test("a normal build stays a server app", () => {
  const c = JSON.parse(loadConfig({}));
  assert.deepEqual(c, { output: null, basePath: null });
});
