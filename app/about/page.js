"use client";

import Header from "@/components/Header";
import Footer from "@/components/Footer";
import PlaceholderPage from "@/components/PlaceholderPage";
import { LanguageProvider } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";

export default function AboutPage() {
  return (
    <LanguageProvider>
      <AuthProvider>
      <div className="flex min-h-screen flex-col bg-background">
        <Header />
        <PlaceholderPage titleKey="page.aboutTitle" textKey="page.aboutText" />
        <Footer />
      </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
