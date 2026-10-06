import { Suspense } from "react";
import ProductsExplorer from "@/components/ProductsExplorer";

export const metadata = {
  title: "Etsydz | المنتجات",
  description: "اكتشف المنتجات الرقمية: ابحث، صفِّ، وقارن.",
};

function ExplorerFallback() {
  // Mirrors the skeleton so navigating to /products?category=... never
  // flashes a blank screen while the explorer hydrates.
  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <aside className="hidden h-72 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 lg:block" />
        <div className="lg:col-span-3">
          <div className="mb-6 h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-64 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

export default function Page() {
  return (
    // useSearchParams() must sit under a Suspense boundary for static
    // prerendering — the explorer reads ?category / ?search / ?sort...
    // from the URL, so category links from the home page and /categories
    // depend on this working.
    <Suspense fallback={<ExplorerFallback />}>
      <ProductsExplorer />
    </Suspense>
  );
}