"use client";

import Header from "@/components/Header";
import Hero from "@/components/Hero";
import CategoriesSection from "@/components/CategoriesSection";
import ProductsSection from "@/components/ProductsSection";
import FreeProducts from "@/components/FreeProducts";
import HowItWorks from "@/components/HowItWorks";
import SellerCta from "@/components/SellerCta";
import Footer from "@/components/Footer";
import { LanguageProvider } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";

export default function Home() {
  return (
    <LanguageProvider>
      <AuthProvider>
      <div className="flex min-h-screen flex-col bg-white">
        <Header />
        <main className="flex-1">
          <Hero />
          <CategoriesSection />
          <ProductsSection />
          <FreeProducts />
          <HowItWorks />
          <SellerCta />
        </main>
        <Footer />
      </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
