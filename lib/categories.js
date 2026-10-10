// Shared category helpers for Etsydz.
// Single source of truth for category naming + loading with counts, used
// by the home CategoriesSection and the /categories page.
import { getSupabaseClient } from "@/lib/supabaseClient";

export function categoryName(cat, lang) {
  if (lang === "ar") return cat.name_ar || cat.name_en || cat.slug;
  if (lang === "fr") return cat.name_fr || cat.name_en || cat.slug;
  return cat.name_en || cat.slug;
}

// Loads all categories with the number of live published products each
// one contains. One batched query, no N+1. Throws on error so callers can
// render their own error state.
export async function loadCategoriesWithCounts() {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase not configured");

  const [{ data: cats, error }, { data: prods }] = await Promise.all([
    supabase.from("categories").select("id,name_ar,name_fr,name_en,slug").order("created_at", { ascending: true }),
    supabase
      .from("products")
      .select("category_id")
      .eq("status", "published")
      .is("deleted_at", null)
      .eq("is_archived", false)
      .not("category_id", "is", null),
  ]);
  if (error) throw error;

  const counts = {};
  for (const p of prods || []) counts[p.category_id] = (counts[p.category_id] || 0) + 1;
  return (cats || []).map((c) => ({ ...c, count: counts[c.id] || 0 }));
}

// Split categories by kind for digital vs physical product forms.
// Physical categories are recognized by the "physical-" slug prefix (no
// schema change needed). If no prefixed category exists yet, fall back to
// showing everything so the forms never end up with an empty list.
export function categoriesFor(cats, kind) {
  if (!Array.isArray(cats)) return [];
  if (!cats.some((c) => c && typeof c.slug === "string" && c.slug.startsWith("physical-"))) return cats;
  const wantPhysical = kind === "physical";
  return cats.filter((c) => (c.slug.startsWith("physical-")) === wantPhysical);
}