import StorePage from "@/components/StoreDetail";
import { getSupabaseClient } from "@/lib/supabaseClient";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  try {
    const supabase = getSupabaseClient();
    if (!supabase) return { title: "Etsydz" };
    const { data: store } = await supabase
      .from("public_sellers")
      .select("store_name,description,status,closed_at")
      .eq("slug", slug)
      .maybeSingle();
    if (!store || store.status !== "approved" || store.closed_at) return { title: "Etsydz" };
    return {
      title: `${store.store_name} | Etsydz`,
      description: (store.description || store.store_name).slice(0, 160),
      alternates: { canonical: `/stores/${slug}` },
    };
  } catch {
    return { title: "Etsydz" };
  }
}

export default async function Page({ params }) {
  const { slug } = await params;
  return <StorePage slug={slug} />;
}
