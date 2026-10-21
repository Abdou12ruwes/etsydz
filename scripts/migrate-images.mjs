// One-off maintenance CLI: optimize previously uploaded images in Supabase
// Storage (bucket `product-images` only) and repoint database references to
// the optimized WebP copies. NEVER processes `product-files` (digital
// product downloads: PDF/MP4/…) and never deletes original images.
//
// Run LOCALLY from this repository — never inside serverless requests.
//
//   node scripts/migrate-images.mjs
//        Dry run (default): reads storage + DB, measures savings, writes nothing.
//
//   node scripts/migrate-images.mjs --execute [--limit=N] [--path=X]
//        Real migration. Requires the explicit --execute flag.
//
//   node scripts/migrate-images.mjs --rollback
//        Restores original database references recorded in the manifest.
//
// Options:
//   --limit=N        process at most N images (batch testing)
//   --path=X         process only the storage path X (explicit test selection)
//   --batch=N        persistence/log interval (default 10)
//   --concurrency=N  parallel workers (default 3)
//   --quality=N      WebP quality (default 82)
//   --retry-failed   also retry entries with 3+ previous failed attempts
//
// Manifest (rollback + resume data): scripts/images-manifest.json — keep it
// safe; it is machine-local and never committed or deployed.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";

const IMAGES_BUCKET = "product-images"; // the ONLY bucket this tool touches
const FORBIDDEN_BUCKETS = new Set(["product-files"]); // digital downloads
const MAX_DIMENSION = 1600;
const MANIFEST_PATH = path.resolve("scripts/images-manifest.json");
const PUBLIC_URL_MARKER = "/storage/v1/object/public/";

// DB fields that reference uploaded images (audit-verified 2026-10).
// Fetching every column keeps change detection honest.
const SOURCES = [
  { table: "products", column: "image_url", kind: "text" },
  { table: "products", column: "images", kind: "array" },
  { table: "sellers", column: "logo_url", kind: "text" },
  { table: "sellers", column: "banner_url", kind: "text" },
  { table: "landing_pages", column: "hero_image", kind: "text" },
  { table: "profiles", column: "avatar_url", kind: "text" },
  { table: "product_variants", column: "image_url", kind: "text" },
];

// ---------------------------------------------------------------- CLI & env
const argv = process.argv.slice(2);
const flag = (name) => argv.some((a) => a === name);
const opt = (name, fallback) => {
  const hit = argv.find((a) => a.startsWith(`${name}=`));
  return hit ? Number(hit.split("=")[1]) || fallback : fallback;
};
const optStr = (name) => {
  const hit = argv.find((a) => a.startsWith(`${name}=`));
  return hit ? hit.split("=")[1] : null;
};
const MODE_EXECUTE = flag("--execute");
const MODE_ROLLBACK = flag("--rollback");
const onlyPath = optStr("--path");
const LIMIT = opt("--limit", Infinity);
const BATCH = opt("--batch", 10);
const CONCURRENCY = Math.max(1, Math.min(8, opt("--concurrency", 3)));
const QUALITY = opt("--quality", 82);
const RETRY_FAILED = flag("--retry-failed");

if (MODE_EXECUTE && MODE_ROLLBACK) {
  console.error("Choose ONE mode: --execute or --rollback.");
  process.exit(1);
}

function loadEnv() {
  const file = path.resolve(".env.local");
  if (!fs.existsSync(file)) {
    console.error("Missing .env.local — run from the project root.");
    process.exit(1);
  }
  const env = Object.fromEntries(
    fs
      .readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter((l) => l.includes("="))
      .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
  );
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error("Missing Supabase credentials in .env.local.");
    process.exit(1);
  }
  return env;
}

const env = loadEnv();
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// ------------------------------------------------------------------ helpers
async function withRetry(fn, tries = 3, baseMs = 600) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      const msg = String(e?.message || e);
      const rateLimited = /429|rate|too many/i.test(msg);
      if (i < tries - 1) {
        await new Promise((r) => setTimeout(r, baseMs * Math.pow(3, i) * (rateLimited ? 2 : 1)));
      }
    }
  }
  throw lastErr;
}

const formatBytes = (n) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : n >= 1024 ? `${Math.round(n / 1024)}KB` : `${n}B`;

// Parse a stored reference URL into { bucket, path } or a classification.
function parseRef(url) {
  const s = String(url || "");
  const pub = s.match(/\/storage\/v1\/object\/public\/([a-z0-9_-]+)\/(.+)$/);
  if (pub) {
    const bucket = pub[1];
    const cleanPath = decodeURIComponent(pub[2]);
    if (FORBIDDEN_BUCKETS.has(bucket)) return { kind: "forbidden-bucket", bucket, path: cleanPath };
    if (bucket !== IMAGES_BUCKET) return { kind: "other-bucket", bucket, path: cleanPath };
    // Digital downloads under products/ must never be processed even if they
    // somehow ended up inside the image bucket with an image-like extension.
    if (cleanPath.split("/").includes("products")) return { kind: "digital-file", bucket, path: cleanPath };
    return { kind: "image", bucket, path: cleanPath };
  }
  if (/\/storage\/v1\/object\/(sign|authenticated)\//.test(s)) return { kind: "signed" };
  return { kind: s.startsWith("http") ? "external" : "malformed" };
}

// ---------------------------------------------------------------- discovery
async function listStorageObjects() {
  const map = new Map(); // path -> { size, mime }
  const walk = async (prefix, depth) => {
    if (depth > 6) return;
    const { data, error } = await withRetry(() =>
      admin.storage.from(IMAGES_BUCKET).list(prefix, { limit: 1000, sortBy: { column: "name", order: "asc" } })
    );
    if (error) throw error;
    let folderMismatch = false;
    for (const item of data || []) {
      const p = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) {
        folderMismatch = true; // pagination + folders: recurse and continue
        await walk(p, depth + 1);
      } else {
        map.set(p, { size: item.metadata?.size ?? 0, mime: item.metadata?.mimetype || "" });
      }
    }
    // Large folders paginate at 1000; keep walking until fewer results return.
    if (!folderMismatch && (data || []).length === 1000) {
      await walk(prefix, depth + 1);
    }
  };
  await walk("", 0);
  return map;
}

async function discoverReferences() {
  const refs = []; // { table, column, id, url, parsed }
  const unsupported = [];
  for (const src of SOURCES) {
    let rows = [];
    let error = null;
    if (src.kind === "text") {
      ({ data: rows, error } = await admin.from(src.table).select(`id,${src.column}`).not(src.column, "is", null));
    } else {
      ({ data: rows, error } = await admin.from(src.table).select(`id,${src.column}`).not(src.column, "is", null));
    }
    if (error) {
      unsupported.push(`${src.table}.${src.column}: read error ${error.message}`);
      continue;
    }
    for (const row of rows || []) {
      const value = row[src.column];
      const urls = src.kind === "array" ? [].concat(value || []) : [value].filter(Boolean);
      for (const url of urls) {
        if (!url || typeof url !== "string") continue;
        const parsed = parseRef(url);
        if (parsed.kind === "image") {
          refs.push({ table: src.table, column: src.column, id: row.id, url, path: parsed.path });
        } else {
          unsupported.push(`${src.table}.${src.column} id=${row.id} kind=${parsed.kind}`);
        }
      }
    }
  }
  // Group by storage path so one file referenced in several places is
  // converted once and its references migrated together.
  const byPath = new Map();
  for (const r of refs) {
    const key = r.path;
    if (!byPath.has(key)) byPath.set(key, []);
    byPath.get(key).push(r);
  }
  return { refs, byPath, unsupported };
}

// ------------------------------------------------------------------ manifest
function loadManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) return { version: 1, entries: {} };
  try {
    return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  } catch {
    console.error("Manifest unreadable — aborting to stay safe.");
    process.exit(1);
  }
}
function saveManifest(manifest) {
  const tmp = `${MANIFEST_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(manifest, null, 2));
  fs.renameSync(tmp, MANIFEST_PATH);
}
const entryId = (bucket, key) => createHash("sha1").update(`${bucket}:${key}`).digest("hex").slice(0, 16);

function publicUrl(bucket, storagePath) {
  return `${env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${storagePath}`;
}
function rebuildUrl(oldUrl, newStoragePath) {
  // Preserve whatever prefix/scheme the original reference used; only the
  // object path changes.
  const cut = oldUrl.indexOf(PUBLIC_URL_MARKER);
  return `${oldUrl.slice(0, cut)}${PUBLIC_URL_MARKER}${IMAGES_BUCKET}/${newStoragePath}`;
}

// ----------------------------------------------------------- guarded writes
async function updateTextRef(ref, newUrl) {
  const { error, count } = await withRetry(() =>
    admin.from(ref.table).update({ [ref.column]: newUrl }).eq("id", ref.id).eq(ref.column, ref.url)
  );
  if (!error && count === 1) return { ok: true };
  const { data } = await admin.from(ref.table).select(ref.column).eq("id", ref.id).maybeSingle();
  const current = data?.[ref.column];
  if (current === newUrl) return { ok: true, idempotent: true };
  if (current === ref.url) {
    const r2 = await admin.from(ref.table).update({ [ref.column]: newUrl }).eq("id", ref.id);
    if (!r2.error) return { ok: true };
    return { ok: false, why: r2.error?.message };
  }
  return { ok: false, why: "reference-changed" };
}

async function updateArrayRef(ref, newUrl) {
  const { data, error: readErr } = await admin.from(ref.table).select(ref.column).eq("id", ref.id).maybeSingle();
  if (readErr) return { ok: false, why: readErr.message };
  const arr = [].concat(data?.[ref.column] || []);
  const idx = arr.indexOf(ref.url);
  if (idx === -1) {
    if (arr.includes(newUrl)) return { ok: true, idempotent: true };
    return { ok: false, why: "reference-changed" };
  }
  // Replace every occurrence of this exact URL (dedupe on purpose: the same
  // image may sit in both image_url and images).
  const next = arr.map((u) => (u === ref.url ? newUrl : u));
  const { error } = await withRetry(() => admin.from(ref.table).update({ [ref.column]: next }).eq("id", ref.id));
  if (error) return { ok: false, why: error.message };
  return { ok: true };
}

async function updateRef(ref, newUrl, kind) {
  return kind === "array" ? updateArrayRef(ref, newUrl) : updateTextRef(ref, newUrl);
}

// ---------------------------------------------------------------- processing
const WEBP_MAGIC = (buf) => buf.length > 12 && buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";

async function verifyDest(bucket, destPath, expectW, expectH) {
  const dl = await withRetry(() => admin.storage.from(bucket).download(destPath));
  if (!dl?.data) return { ok: false, why: "download-empty" };
  const buf = Buffer.from(await dl.data.arrayBuffer());
  if (!WEBP_MAGIC(buf)) return { ok: false, why: "bad-magic" };
  const meta = await sharp(buf).metadata();
  if (meta.format !== "webp") return { ok: false, why: "not-webp" };
  if (expectW && (meta.width !== expectW || meta.height !== expectH)) {
    return { ok: false, why: `dims-${meta.width}x${meta.height}` };
  }
  return { ok: true, bytes: buf.length };
}

function workflow() {
  // promise pool over items
  return async function run(items, worker) {
    let i = 0;
    const runners = Array.from({ length: CONCURRENCY }, async () => {
      while (i < items.length) {
        const item = items[i++];
        await worker(item);
      }
    });
    await Promise.all(runners);
  };
}

async function optimizeOne(srcPath, srcBuf, srcMeta) {
  const wide = Math.max(srcMeta.width, srcMeta.height) > MAX_DIMENSION;
  const pipeline = sharp(srcBuf).rotate(); // bake EXIF orientation
  if (wide) {
    pipeline.resize({ width: MAX_DIMENSION, height: MAX_DIMENSION, fit: "inside", withoutEnlargement: true });
  }
  const out = await pipeline.webp({ quality: QUALITY }).toBuffer({ resolveWithObject: true });
  return out;
}

// ---------------------------------------------------------------- dry run
async function dryRun() {
  console.log("\nDRY RUN — no storage or database writes\n");
  const t0 = Date.now();
  const { refs, byPath, unsupported } = await discoverReferences();
  console.log(`Discovering references… ${refs.length} image references across ${byPath.size} unique files in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

  console.log("Listing bucket contents…");
  const storage = await listStorageObjects();
  console.log(`Bucket has ${storage.size} objects.`);

  const groups = {
    eligible: [],
    noGain: [],
    skipExt: [],
    skipDigital: [],
    missing: [],
    unsupported,
    referencedPaths: 0,
  };
  const manifest = loadManifest();
  const skippedMigrated = [];
  const now = Date.now();

  for (const [p, refsForPath] of byPath) {
    groups.referencedPaths++;
    const ext = (p.split(".").pop() || "").toLowerCase();
    const entry = manifest.entries[entryId(IMAGES_BUCKET, p)];
    if (entry?.status === "migrated") { skippedMigrated.push(p); continue; }
    if (entry?.status === "conflict") { groups.unsupported.push(`conflict from previous run: ${p}`); continue; }
    if (!["jpg", "jpeg", "png", "webp"].includes(ext)) { groups.skipExt.push(p); continue; }
    const obj = storage.get(p);
    if (!obj) { groups.missing.push(p); continue; }
    groups.eligible.push({ path: p, size: obj.size, refs: refsForPath });
  }

  console.log(`\n--- summary ---`);
  console.log(`DB references pointing to ${IMAGES_BUCKET}: ${refs.length}`);
  console.log(`Unique storage objects referenced: ${groups.referencedPaths}`);
  console.log(`Already migrated (manifest): ${skippedMigrated.length}`);
  console.log(`Eligible for optimization: ${groups.eligible.length}`);
  console.log(`Skipped (unsupported extension): ${groups.skipExt.length}`);
  console.log(`Skipped (digital-file paths): ${groups.skipDigital.length}`);
  console.log(`Missing in storage: ${groups.missing.length}`);
  const digitalRefs = unsupported.filter((s) => s.includes("kind=digital-file")).length;
  const forbiddenRefs = unsupported.filter((s) => s.includes("kind=forbidden-bucket")).length;
  const externalRefs = unsupported.filter((s) => s.includes("kind=external")).length;
  const otherRefs = unsupported.filter((s) => /kind=(other-bucket|signed|malformed)/.test(s)).length;
  console.log(`Digital-download refs (NEVER processed): ${digitalRefs + forbiddenRefs}`);
  console.log(`External/malformed refs (manual review): ${externalRefs + otherRefs}`);
  console.log(`Other unsupported findings: ${groups.unsupported.length - digitalRefs - forbiddenRefs - externalRefs - otherRefs}`);
  if (groups.skipExt.length) console.log("   ext-skip:", groups.skipExt.slice(0, 10).join(", "));
  if (groups.missing.length) console.log("   missing:", groups.missing.slice(0, 10).join(", "));
  if (unsupported.length) console.log("   review:", unsupported.slice(0, 10).join(" | "));

  const unreferenced = [...storage.keys()].filter((p) => !byPath.has(p) && !skippedMigrated.includes(p));
  console.log(`Storage images NOT referenced by the DB (left untouched, info only): ${unreferenced.length}`);

  const eligibleBytes = groups.eligible.reduce((s, e) => s + e.size, 0);
  console.log(`\nEligible originals weigh ${formatBytes(eligibleBytes)}. Measuring real savings (downloads + sharp encode, no writes)…`);

  let measured = 0, measuredBefore = 0, failed = 0;
  const details = [];
  const targets = onlyPath ? groups.eligible.filter((e) => e.path === onlyPath) : groups.eligible;
  const limitTargets = targets.slice(0, Number.isFinite(LIMIT) ? LIMIT : targets.length);
  const pool = workflow();
  await pool(limitTargets, async (item) => {
    try {
      const dl = await withRetry(() => admin.storage.from(IMAGES_BUCKET).download(item.path));
      const buf = Buffer.from(await dl.data.arrayBuffer());
      const meta = await sharp(buf).metadata();
      if (!["jpeg", "png", "webp"].includes(meta.format)) {
        failed++; details.push({ path: item.path, why: `content is ${meta.format}, not raster` });
        return;
      }
      const out = await optimizeOne(item.path, buf, meta);
      const gain = item.size - out.data.length;
      if (gain <= 0) {
        groups.noGain.push(item.path);
      } else {
        measuredBefore += item.size; measured += gain;
        details.push({ path: item.path, before: item.size, after: out.data.length, w: out.info.width, h: out.info.height });
      }
    } catch (e) {
      failed++;
      details.push({ path: item.path, why: String(e?.message || e).slice(0, 80) });
    }
  });
  if (groups.noGain.length) console.log(`Measured: ${groups.noGain.length} would NOT shrink (kept untouched by migration)`);
  console.log(`Measured on ${limitTargets.length - failed - groups.noGain.length} files: ${formatBytes(measuredBefore)} → ${formatBytes(measuredBefore - measured)} (saves ${formatBytes(measured)}, ${(measuredBefore ? (measured / measuredBefore) * 100 : 0).toFixed(1)}%)`);
  if (failed) console.log(`Dry-run processing failures: ${failed}`);
  details.slice(0, 12).forEach((d) =>
    console.log(`   ${d.path}: ${formatBytes(d.before)} → ${formatBytes(d.after)} (${d.w}×${d.h})${d.why ? " — " + d.why : ""}`)
  );

  console.log(`\nNo writes were performed. Dry run took ${((Date.now() - t0) / 1000).toFixed(1)}s.`);
  console.log("To migrate: node scripts/migrate-images.mjs --execute [--limit=N]");
}

// ---------------------------------------------------------------- execution
async function execute() {
  console.log(`\nEXECUTE mode — quality ${QUALITY}, up to ${CONCURRENCY} workers\n`);
  if (!onlyPath && !Number.isFinite(LIMIT) && process.stdout.isTTY) {
    console.log('Running against ALL eligible images. For a first test use:  --limit=2  or  --path=<path>');
  }
  const { refs, byPath } = await discoverReferences();
  const storage = await listStorageObjects();
  const manifest = loadManifest();
  manifest.entries = manifest.entries || {};

  // Build work list
  const destPaths = new Set(
    Object.values(manifest.entries)
      .filter((e) => e.destPath)
      .map((e) => e.destPath)
  );
  const refKey = (r) => `${r.table}.${r.column}.${r.id}.${r.url}`;
  // Keep the ORIGINAL (pre-migration) URL for every reference ever seen, so
  // rollback can always restore. Re-run discovery sees post-update values;
  // those must never overwrite the original record.
  const finalizeEntryRefs = (entry, fetchedRefs) => {
    const kept = new Set((entry.references || []).map(refKey));
    const merged = [...(entry.references || [])];
    for (const r of fetchedRefs) {
      if (kept.has(refKey(r))) continue;
      // Refs already pointing at our own .webp copies are not originals.
      if (destPaths.has(r.path) && !entry.references?.some((old) => old.url === r.url)) continue;
      kept.add(refKey(r));
      merged.push(r);
    }
    entry.references = merged;
  };

  let targets = [];
  for (const [p, refsForPath] of byPath) {
    // A path that is the destination of a previous migration is skipped
    // unless it is also a recorded source in its own right (e.g. an original
    // .webp upload migrated to x-o.webp).
    if (destPaths.has(p) && !manifest.entries[entryId(IMAGES_BUCKET, p)]) continue;
    const ext = (p.split(".").pop() || "").toLowerCase();
    if (!["jpg", "jpeg", "png", "webp"].includes(ext)) continue;
    if (!storage.has(p)) continue;
    const prev = manifest.entries[entryId(IMAGES_BUCKET, p)];
    if (prev?.status === "migrated") continue;
    if (prev?.status === "conflict") continue;
    if (prev?.status === "skipped" && !RETRY_FAILED) continue;
    if (prev?.status === "failed" && (prev.attempts || 0) >= 3 && !RETRY_FAILED) continue;
    targets.push({ path: p, refs: refsForPath });
  }
  if (onlyPath) targets = targets.filter((t) => t.path === onlyPath || t.refs.some((r) => r.url.includes(onlyPath)));
  if (!targets.length) {
    console.log("Nothing to do (already migrated or nothing eligible).");
    return;
  }
  targets = targets.slice(0, Number.isFinite(LIMIT) ? LIMIT : targets.length);
  console.log(`Target: ${targets.length} unique image(s), ${targets.reduce((s, t) => s + t.refs.length, 0)} DB reference(s).\n`);

  let done = 0, batchDone = 0;
  const pool = workflow();
  await pool(targets, async (item) => {
    const id = entryId(IMAGES_BUCKET, item.path);
    const refsNew = item.refs.map((r) => ({ table: r.table, column: r.column, id: r.id, url: r.url, path: r.path }));
    let entry = manifest.entries[id] || {
      bucket: IMAGES_BUCKET,
      path: item.path,
      status: "pending",
      attempts: 0,
      originalSize: storage.get(item.path)?.size ?? null,
      optimizedSize: null,
      destPath: null,
      references: [],
    };
    finalizeEntryRefs(entry, refsNew);
    try {
      entry.attempts = (entry.attempts || 0) + 1;
      const ext = (item.path.split(".").pop() || "").toLowerCase();
      // Decide destination BEFORE downloading: same object name with .webp;
      // for sources already named .webp add a -o suffix (never overwrite).
      const base = item.path.replace(/\.[^.]+$/, "");
      let destPath = `${base}.webp`;
      if (ext === "webp") destPath = `${base}-o.webp`;

      const dl = await withRetry(() => admin.storage.from(IMAGES_BUCKET).download(item.path));
      const srcBuf = Buffer.from(await dl.data.arrayBuffer());
      const srcMeta = await sharp(srcBuf).metadata();
      if (!["jpeg", "png", "webp"].includes(srcMeta.format)) {
        throw new Error(`content-is-${srcMeta.format || "unknown"}`);
      }
      const srcSize = dl.data.size || srcBuf.length;

      const out = await optimizeOne(item.path, srcBuf, srcMeta);
      const outSize = out.data.length;
      const resized = out.info.width !== srcMeta.width || out.info.height !== srcMeta.height;

      if (outSize >= srcSize && !resized) {
        // Never replace with something bigger when nothing else changed.
        entry.status = "skipped";
        entry.error = `optimized-not-smaller (${srcSize} -> ${outSize})`;
        manifest.entries[id] = entry;
        return;
      }

      // Upload the optimized copy (fail -> object may already exist from an
      // interrupted run; verify it and reuse).
      let uploaded = false;
      try {
        const up = await withRetry(() =>
          admin.storage.from(IMAGES_BUCKET).upload(destPath, out.data, {
            contentType: "image/webp",
            cacheControl: "31536000",
            upsert: false,
          })
        );
        uploaded = !up.error;
      } catch {
        uploaded = false;
      }
      if (!uploaded) {
        const vExisting = await verifyDest(IMAGES_BUCKET, destPath, out.info.width, out.info.height);
        if (!vExisting.ok) {
          throw new Error(`dest-conflict: ${vExisting.why}`);
        }
        entry.reusedExisting = true;
      }

      // Verify the stored copy before touching the database.
      const v = await verifyDest(IMAGES_BUCKET, destPath, out.info.width, out.info.height);
      if (!v.ok) {
        // Clean our own artifact only.
        await admin.storage.from(IMAGES_BUCKET).remove([destPath]).catch(() => {});
        throw new Error(`verify-failed: ${v.why}`);
      }

      // Repoint database references one by one (scoped, guarded updates).
      const newUrl = publicUrl(IMAGES_BUCKET, destPath);
      const results = [];
      for (const r of item.refs) {
        const kind = SOURCES.find((s) => s.table === r.table && s.column === r.column).kind;
        const res = await updateRef(r, newUrl, kind);
        if (!res.ok) throw new Error(`ref-failed ${r.table}.${r.column} id=${r.id}: ${res.why}`);
        results.push(res);
      }

      entry.status = "migrated";
      entry.destPath = destPath;
      entry.originalSize = srcSize;
      entry.optimizedSize = v.bytes;
      entry.optimizedWidthHeight = [out.info.width, out.info.height];
      entry.error = null;
      entry.sourceFormat = srcMeta.format;
      entry.migratedAt = new Date().toISOString();
      manifest.entries[id] = entry;
      done++; batchDone++;
      console.log(`✓ ${item.path} → ${destPath} ${formatBytes(srcSize)} → ${formatBytes(v.bytes)} [${item.refs.length} ref]`);
    } catch (e) {
      entry.status = entry.status === "migrated" ? entry.status : "failed";
      entry.error = String(e?.message || e).slice(0, 200);
      manifest.entries[id] = entry;
      console.log(`✗ ${item.path} — ${entry.error}`);
    } finally {
      if (batchDone >= BATCH) {
        batchDone = 0;
        saveManifest(manifest);
      }
    }
  });

  saveManifest(manifest);
  const entries = Object.values(manifest.entries);
  const migrated = entries.filter((e) => e.status === "migrated");
  const before = migrated.reduce((s, e) => s + (e.originalSize || 0), 0);
  const after = migrated.reduce((s, e) => s + (e.optimizedSize || 0), 0);
  console.log(`\nDone. Newly migrated: ${done}, total migrated: ${migrated.length}. Combined: ${formatBytes(before)} → ${formatBytes(after)} per full page render.`);
  console.log(`Originals untouched. Manifest: ${MANIFEST_PATH}`);
  console.log("Rollback refs:  node scripts/migrate-images.mjs --rollback");
}

// ----------------------------------------------------------------- rollback
async function rollback() {
  console.log("\nROLLBACK — restoring original database references (storage untouched)\n");
  const manifest = loadManifest();
  const entries = Object.values(manifest.entries || {}).filter((e) => e.status === "migrated");
  if (!entries.length) {
    console.log("Nothing to roll back.");
    return;
  }
  console.log(`Entries to restore: ${entries.length}`);
  let restored = 0, conflicts = 0;
  for (const entry of entries) {
    const newUrl = publicUrl(IMAGES_BUCKET, entry.destPath);
    let okAll = true; const notes = [];
    for (const r of entry.references || []) {
      // rebuild the original ref: updateRef with roles swapped (restore old)
      const kind = SOURCES.find((s) => s.table === r.table && s.column === r.column)?.kind;
      let res;
      if (kind === "array") {
        const { data } = await admin.from(r.table).select(r.column).eq("id", r.id).maybeSingle();
        const arr = [].concat(data?.[r.column] || []);
        if (arr.includes(newUrl)) {
          const next = arr.map((u) => (u === newUrl ? r.url : u));
          const { error } = await admin.from(r.table).update({ [r.column]: next }).eq("id", r.id);
          res = error ? { ok: false, why: error.message } : { ok: true };
        } else if (arr.includes(r.url)) {
          res = { ok: true, idempotent: true };
        } else {
          res = { ok: false, why: "reference-changed" };
        }
      } else {
        const { error, count } = await admin
          .from(r.table).update({ [r.column]: r.url }).eq("id", r.id).eq(r.column, newUrl);
        if (!error && count === 1) res = { ok: true };
        else {
          const { data } = await admin.from(r.table).select(r.column).eq("id", r.id).maybeSingle();
          if (data?.[r.column] === r.url) res = { ok: true, idempotent: true };
          else res = { ok: false, why: "reference-changed" };
        }
      }
      if (!res.ok) { okAll = false; notes.push(`${r.table}.${r.column} id=${r.id}: ${res.why}`); }
    }
    if (okAll) {
      entry.status = "rolled-back";
      entry.rolledBackAt = new Date().toISOString();
      restored++;
      console.log(`↩ ${entry.path} restored (${entry.references.length} refs)`);
    } else {
      conflicts++;
      console.log(`✗ ${entry.path} — needs manual review: ${notes.join("; ")}`);
    }
  }
  saveManifest(manifest);
  console.log(`\nRestored: ${restored}, conflicts: ${conflicts}. Storage originals & .webp copies untouched.`);
}

// --------------------------------------------------------------------- main
const started = MODE_ROLLBACK ? rollback() : MODE_EXECUTE ? execute() : dryRun();
started
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("Fatal:", String(e?.message || e));
    process.exit(1);
  });
