import { NextResponse } from "next/server";
import { requireUser } from "@/lib/serverAuth";
import { COMPLAINT_CATEGORIES, COMPLAINT_STATUSES, COMPLAINT_PRIORITIES } from "@/lib/complaintValidation";

// Admin: full complaint list with filters. Admin-only (server-verified role).
export async function GET(request) {
  const auth = await requireUser(request);
  if (auth.error) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { user, admin } = auth;
  const { data: me } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (!me || me.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const q = new URL(request.url).searchParams;
  let query = admin.from("complaints").select("*").order("created_at", { ascending: false }).limit(200);
  const status = q.get("status");
  const priority = q.get("priority");
  const category = q.get("category");
  const seller = q.get("seller");
  const from = q.get("from");
  const search = (q.get("search") || "").trim().replace(/[,()]/g, "").slice(0, 80);
  if (status && COMPLAINT_STATUSES.includes(status)) query = query.eq("status", status);
  if (priority && COMPLAINT_PRIORITIES.includes(priority)) query = query.eq("priority", priority);
  if (category && COMPLAINT_CATEGORIES.includes(category)) query = query.eq("category", category);
  if (seller) query = query.eq("seller_id", seller);
  if (from) query = query.gte("created_at", from);
  if (search) query = query.or(`subject.ilike.%${search}%,message.ilike.%${search}%,complaint_number.ilike.%${search}%`);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "query-failed" }, { status: 500 });

  const sellerIds = [...new Set((data || []).map((c) => c.seller_id).filter(Boolean))];
  const productIds = [...new Set((data || []).map((c) => c.product_id).filter(Boolean))];
  const [sellers, products] = await Promise.all([
    sellerIds.length > 0
      ? admin.from("sellers").select("id,store_name,slug").in("id", sellerIds)
      : { data: [] },
    productIds.length > 0
      ? admin.from("products").select("id,title,slug").in("id", productIds)
      : { data: [] },
  ]);
  const storeMap = {};
  for (const s of sellers.data || []) storeMap[s.id] = s;
  const prodMap = {};
  for (const p of products.data || []) prodMap[p.id] = p;
  return NextResponse.json({ items: data || [], stores: storeMap, products: prodMap });
}
