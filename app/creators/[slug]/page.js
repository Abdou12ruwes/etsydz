import CreatorProfile from "@/components/CreatorProfile";
import { getSupabaseClient } from "@/lib/supabaseClient";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  try {
    const supabase = getSupabaseClient();
    if (!supabase) return { title: "Etsydz" };
    const { data } = await supabase
      .from("creators")
      .select("display_name,headline,bio,avatar_url,cover_url,status")
      .eq("slug", slug)
      .eq("status", "active")
      .maybeSingle();
    if (!data) return { title: "Etsydz" };
    const meta = {
      title: `${data.display_name} | Etsydz`,
      description: (data.headline || data.bio || data.display_name).slice(0, 160),
      alternates: { canonical: `/creators/${slug}` },
    };
    const ogImages = [data.cover_url, data.avatar_url].filter(Boolean);
    if (ogImages.length) {
      meta.openGraph = { title: meta.title, description: meta.description, images: ogImages, type: "profile" };
    }
    return meta;
  } catch {
    return { title: "Etsydz" };
  }
}

export default async function Page({ params }) {
  const { slug } = await params;
  return <CreatorProfile slug={slug} />;
}