"use client";

import Header from "@/components/Header";
import Footer from "@/components/Footer";
import PlaceholderPage from "@/components/PlaceholderPage";
import { LanguageProvider } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";

export default function CategoriesPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
      <div className="flex min-h-screen flex-col bg-white">
        <Header />
        <PlaceholderPage titleKey="page.categoriesTitle" />
        <Footer />
      </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
