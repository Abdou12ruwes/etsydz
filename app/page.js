"use client";

import Header from "@/components/Header";
import Hero from "@/components/Hero";
import CategoriesSection from "@/components/CategoriesSection";
import ProductsSection from "@/components/ProductsSection";
import PhysicalProducts from "@/components/PhysicalProducts";
import FlashDeals from "@/components/FlashDeals";
import FreeProducts from "@/components/FreeProducts";
import StatsSection from "@/components/StatsSection";
import Reveal from "@/components/Reveal";
import HowItWorks from "@/components/HowItWorks";
import SellerCta from "@/components/SellerCta";
import Footer from "@/components/Footer";
import { LanguageProvider } from "@/components/LanguageProvider";
import { AuthProvider } from "@/components/AuthProvider";

export default function Home() {
  return (
    <LanguageProvider>
      <AuthProvider>
      <div className="flex min-h-screen flex-col bg-white dark:bg-slate-900">
        <Header />
        <main className="flex-1">
          <Hero />
          <Reveal><CategoriesSection /></Reveal>
          <Reveal><FlashDeals /></Reveal>
          <Reveal><ProductsSection /></Reveal>
          <Reveal><PhysicalProducts /></Reveal>
          <Reveal><FreeProducts /></Reveal>
          <Reveal><StatsSection /></Reveal>
          <Reveal><HowItWorks /></Reveal>
          <Reveal><SellerCta /></Reveal>
        </main>
        <Footer />
      </div>
      </AuthProvider>
    </LanguageProvider>
  );
}
