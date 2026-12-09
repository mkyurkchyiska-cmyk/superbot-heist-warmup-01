// End-to-end check for main.ts against a fresh local vault.
// Boots program/env/server.mjs from the kit on a drawn vault (keys: null), points
// main.ts at it, and asserts every claim comes back correct: true.
//
//   KIT=../superbot-heist-warmup-01-kit node test-e2e.mjs
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = import.meta.dirname;
const KIT = resolve(ROOT, process.env.KIT || "../superbot-heist-warmup-01-kit");
const VAULT_SOURCE = join(KIT, "program", "env", "server.mjs");

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

function startVault(port, dataDir, stateDir) {
  const child = spawn(process.execPath, [VAULT_SOURCE], {
    cwd: dataDir,
    env: {
      ...process.env,
      MAKEFUN_STATE_DIR: stateDir,
      MAKEFUN_ENV_DATA_DIR: dataDir,
      MAKEFUN_ENV_HOST: "127.0.0.1",
      MAKEFUN_ENV_PORT: String(port),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  return child;
}

async function waitForReady(stateDir, port) {
  const ready = join(stateDir, "ready");
  for (let i = 0; i < 100; i += 1) {
    try {
      const text = JSON.parse(readFileSync(ready, "utf8"));
      if (text.port === port) return;
    } catch {
      // not written yet
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`vault did not write ${ready}`);
}

function runKit(baseUrl) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [join(ROOT, "main.ts")], {
      env: { ...process.env, MAKEFUN_ENV_URL: baseUrl },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (c) => (out += c));
    child.stderr.on("data", (c) => (err += c));
    child.on("close", (code) => resolve({ code, out, err }));
  });
}

const work = mkdtempSync(join(tmpdir(), "heist-e2e-"));
const dataDir = join(work, "data");
const stateDir = join(work, "state");
mkdirSync(dataDir, { recursive: true });
mkdirSync(stateDir, { recursive: true });
writeFileSync(join(dataDir, "vault.json"), '{"schema":"superbot-heist/vault/v1","floors":3,"keys":null}\n');

const port = await freePort();
const vault = startVault(port, dataDir, stateDir);
let failures = 0;
const say = (ok, line) => {
  if (!ok) failures += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
};

try {
  await waitForReady(stateDir, port);
  say(true, `vault drew a fresh 3-key vault and listens on 127.0.0.1:${port}`);

  const first = await runKit(`http://127.0.0.1:${port}`);
  say(first.code === 0, `main.ts exits 0 (got ${first.code})`);
  const report = JSON.parse(first.out);
  say(Array.isArray(report.report) && report.report.length === 3, "main.ts reports on three tiers");
  for (const tier of [1, 2, 3]) {
    const row = report.report.find((r) => r.tier === tier);
    say(row !== undefined && row.claimed === true, `tier ${tier} claim answers correct: true`);
  }

  // The vault's own record: 7 requests, no wrong claim, every status 200.
  const calls = readFileSync(join(stateDir, "calls.ndjson"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  say(calls.length === 7, `vault served 7 requests for the run (got ${calls.length})`);
  say(calls.every((c) => c.status === 200), "every request answered 200");
  const claims = calls.filter((c) => c.path === "/v1/claim").length;
  say(claims === 3, `three claim requests (got ${claims})`);

  // Determinism: the same run against the same vault sends the same request sequence.
  const before = calls.map((c) => `${c.method} ${c.path}`);
  const second = await runKit(`http://127.0.0.1:${port}`);
  const after = readFileSync(join(stateDir, "calls.ndjson"), "utf8").trim().split("\n").map((l) => JSON.parse(l))
    .slice(before.length).map((c) => `${c.method} ${c.path}`);
  say(JSON.stringify(before) === JSON.stringify(after), "a second run makes the identical request sequence");
  say(JSON.parse(second.out).report.every((r) => r.claimed === true), "repeat claims still answer correct: true");
} finally {
  vault.kill("SIGTERM");
}

console.log(failures === 0 ? "\nverified: all checks passed" : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
