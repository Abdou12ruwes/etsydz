import { NextResponse } from "next/server";
import { readJsonBody, isUuidLike } from "@/lib/requestGuard";
import { requireUser } from "@/lib/serverAuth";
import { audit } from "@/lib/adminDelete";
import { validateCollabInput, COLLAB_STATUSES } from "@/lib/collabValidation";

// Update a post: owners edit content/close/reopen/pause; admins may set any
// status including removed. Ownership and admin role verified server-side.
export async function PATCH(request, { params }) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const { id } = await params;
  // L-11: path id must be a UUID before any database use.
  if (!isUuidLike(id)) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  // L-11: bounded body reader (64KB cap) — never buffers unbounded input.
  const parsedBody = await readJsonBody(request);
  if (parsedBody.status === "too-large") {
    return NextResponse.json({ error: "too-large" }, { status: 413 });
  }
  if (parsedBody.status !== "ok") {
    return NextResponse.json({ error: "bad-request" }, { status: 400 });
  }
  const body = parsedBody.value;

  const { data: post } = await admin.from("collaboration_posts").select("*").eq("id", id).maybeSingle();
  if (!post) return NextResponse.json({ error: "not-found" }, { status: 404 });
  const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  const isAdmin = me?.role === "admin";
  const isOwner = post.creator_id === user.id;
  if (!isOwner && !isAdmin) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const patch = {};
  const wantsContent =
    body.title !== undefined ||
    body.description !== undefined ||
    body.collaboration_type !== undefined ||
    body.product_type !== undefined ||
    body.budget_min !== undefined ||
    body.budget_max !== undefined ||
    body.expires_at !== undefined ||
    body.remote_allowed !== undefined ||
    body.location !== undefined ||
    body.category_id !== undefined;

  if (wantsContent) {
    let categoryId = post.category_id;
    if (body.category_id !== undefined) {
      if (body.category_id === null) {
        categoryId = null;
      } else {
        const { data: cat } = await admin.from("categories").select("id").eq("id", body.category_id).maybeSingle();
        if (!cat) return NextResponse.json({ error: "bad-category" }, { status: 400 });
        categoryId = body.category_id;
      }
    }
    // Past expiry on edit: keep the stored value instead of rejecting.
    let expiresAt = post.expires_at;
    if (body.expires_at !== undefined) {
      if (body.expires_at === null) {
        expiresAt = null;
      } else {
        const d = new Date(body.expires_at);
        if (Number.isNaN(d.getTime())) return NextResponse.json({ error: "bad-expiry" }, { status: 400 });
        expiresAt = d.getTime() <= Date.now() ? post.expires_at : d.toISOString();
      }
    }
    const checked = validateCollabInput({
      title: body.title ?? post.title,
      description: body.description ?? post.description,
      collaboration_type: body.collaboration_type ?? post.collaboration_type,
      product_type: body.product_type === null ? null : (body.product_type ?? post.product_type),
      budget_min: body.budget_min ?? post.budget_min,
      budget_max: body.budget_max ?? post.budget_max,
      expires_at: null,
      remote_allowed: body.remote_allowed ?? true,
      location: body.location ?? post.location,
    });
    if (checked.error) return NextResponse.json({ error: checked.error }, { status: 400 });
    Object.assign(patch, {
      title: checked.title,
      description: checked.description,
      collaboration_type: checked.collaboration_type,
      product_type: checked.product_type,
      category_id: categoryId,
      budget_min: checked.budget_min,
      budget_max: checked.budget_max,
      location: checked.location,
      remote_allowed: checked.remote_allowed,
      expires_at: expiresAt,
    });
  }
  if (body.status !== undefined) {
    if (!COLLAB_STATUSES.includes(body.status)) return NextResponse.json({ error: "bad-status" }, { status: 400 });
    if (body.status === "removed" && !isAdmin) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    patch.status = body.status;
  }
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "bad-request" }, { status: 400 });

  const { error } = await admin.from("collaboration_posts").update(patch).eq("id", id);
  if (error) return NextResponse.json({ error: "update-failed" }, { status: 500 });

  // L-9 moderation audit: admin removals only, after success. Owner edits
  // are not admin moderation and create no audit rows.
  if (isAdmin && patch.status === "removed") {
    try {
      await audit(admin, {
        adminId: user.id,
        entity_type: "collaboration",
        entity_id: id,
        entity_name: post.title,
        reason: `status ${post.status}->removed`,
      });
    } catch {
      // Audit failure must not fail the moderation itself.
    }
  }
  return NextResponse.json({ ok: true });
}
