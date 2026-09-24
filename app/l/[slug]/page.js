import LandingPage from "@/components/LandingView";
import { getSupabaseClient } from "@/lib/supabaseClient";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  try {
    const supabase = getSupabaseClient();
    if (!supabase) return { title: "Etsydz" };
    const { data: lp } = await supabase
      .from("landing_pages")
      .select("title,description,hero_image,is_published")
      .eq("slug", slug)
      .maybeSingle();
    if (!lp || !lp.is_published) return { title: "Etsydz" };
    const meta = {
      title: `${lp.title} | Etsydz`,
      description: (lp.description || lp.title).slice(0, 160),
    };
    if (lp.hero_image) {
      meta.openGraph = { title: meta.title, description: meta.description, images: [lp.hero_image] };
    }
    return meta;
  } catch {
    return { title: "Etsydz" };
  }
}

export default async function Page({ params }) {
  const { slug } = await params;
  return <LandingPage slug={slug} />;
}
