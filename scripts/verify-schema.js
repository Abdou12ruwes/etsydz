// Etsydz schema smoke check (anon-safe, read-only).
// Usage: node scripts/verify-schema.js
// Reads NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY from
// environment or from .env.local (parsed locally, never printed).
// Exit 0 = all reachable tables OK, 1 = runtime error, 2 = missing config.

const fs = require("node:fs");
const path = require("node:path");

function loadEnvLocal() {
  const file = path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || !line.includes("=")) continue;
    const idx = line.indexOf("=");
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
    if (key && !(key in process.env)) process.env[key] = value;
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.log(
    "MISSING CONFIG: set NEXT_PUBLIC_SUPABASE_URL and " +
      "NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local"
  );
  process.exit(2);
}

const TABLES = [
  "profiles",
  "sellers",
  "categories",
  "products",
  "product_views",
  "buy_clicks",
  "favorites",
  "follows",
  "reviews",
  "reports",
];

async function checkTable(table) {
  // select=count sends: GET /rest/v1/<table>?select=* with Prefer: count=exact
  // and Range: 0-0 so (at most) zero rows come back — metadata only.
  const res = await fetch(
    `${url.replace(/\/$/, "")}/rest/v1/${table}?select=*`,
    {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        Prefer: "count=exact",
        Range: "0-0",
      },
    }
  );
  const count = res.headers.get("content-range");
  return { table, http: res.status, count: count ? count.split("/")[1] : "n/a" };
}

(async () => {
  let failed = false;
  for (const table of TABLES) {
    try {
      const r = await checkTable(table);
      // 200/206 = readable (public data), 401/403/404 = blocked or missing.
      // Any HTTP response proves the API is reachable; only network errors fail.
      console.log(
        `${r.http === 200 || r.http === 206 ? "OK      " : "DENIED  "} ${table} (http=${r.http}, count=${r.count})`
      );
    } catch (err) {
      failed = true;
      console.log(`ERROR   ${table} (${err.message})`);
    }
  }
  // Public discovery tables must be readable anonymously after migration.
  const pub = await checkTable("categories").catch(() => ({ http: 0 }));
  if (pub.http !== 200 && pub.http !== 206) {
    console.log(
      "NOTE: public tables not readable — migration may not be applied yet."
    );
  }
  process.exit(failed ? 1 : 0);
})();
