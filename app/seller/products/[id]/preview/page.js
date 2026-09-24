import PreviewPage from "@/components/ProductPreview";

// Owner-gated preview: never indexed, never linked publicly.
export const metadata = {
  title: "Etsydz",
  robots: { index: false, follow: false },
};

export default async function Page({ params }) {
  const { id } = await params;
  return <PreviewPage productId={id} />;
}
