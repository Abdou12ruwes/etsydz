"use client";

import { getSupabaseClient } from "@/lib/supabaseClient";

// Upload a File to Supabase Storage via a server-signed URL with progress.
// The file streams via XHR (never fully buffered in memory) so 500 MB
// uploads are practical. Returns {path} or throws {reason}.
export async function signedUpload({ bucket, path, file, onProgress, signal }) {
  const supabase = getSupabaseClient();
  if (!supabase) throw { reason: "config" };
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) throw { reason: "auth" };

  const res = await fetch("/api/storage/sign-upload", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ bucket, path, fileName: file.name, fileSize: file.size, mime: file.type }),
  });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok || !payload.signedUrl) throw { reason: payload.error || "denied" };

  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    if (signal) {
      signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject({ reason: "upload", status: xhr.status });
    };
    xhr.onerror = () => reject({ reason: "network" });
    xhr.onabort = () => reject({ reason: "cancelled" });
    xhr.open("PUT", payload.signedUrl);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.send(file);
  });
  return { path };
}

export async function removeObject({ bucket, path }) {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("config");
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) throw new Error("auth");
  const res = await fetch("/api/storage/remove", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ bucket, path }),
  });
  if (!res.ok) throw new Error("remove-failed");
}
