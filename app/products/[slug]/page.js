import ProductPage from "@/components/ProductDetail";
import { getSupabaseClient } from "@/lib/supabaseClient";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  try {
    const supabase = getSupabaseClient();
    if (!supabase) return { title: "Etsydz" };
    const { data: product } = await supabase
      .from("products")
      .select("title,description,image_url,status,seller_id")
      .eq("slug", slug)
      .is("deleted_at", null)
      .eq("is_archived", false)
      .maybeSingle();
    if (!product || product.status !== "published") return { title: "Etsydz" };
    const { data: seller } = await supabase
      .from("public_sellers")
      .select("status,closed_at")
      .eq("id", product.seller_id)
      .maybeSingle();
    if (!seller || seller.status !== "approved" || seller.closed_at) return { title: "Etsydz" };
    const meta = {
      title: `${product.title} | Etsydz`,
      description: (product.description || product.title).slice(0, 160),
      alternates: { canonical: `/products/${slug}` },
    };
    if (product.image_url) {
      meta.openGraph = { title: meta.title, description: meta.description, images: [product.image_url], type: "website" };
    }
    return meta;
  } catch {
    return { title: "Etsydz" };
  }
}

export default async function Page({ params }) {
  const { slug } = await params;
  return <ProductPage slug={slug} />;
}
