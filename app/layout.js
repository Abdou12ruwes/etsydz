import { Geist, Geist_Mono, Cairo } from "next/font/google";
import "./globals.css";
import SiteTracker from "@/components/SiteTracker";
import { ThemeProvider } from "@/components/ThemeProvider";
import { FloatingAd } from "@/components/FloatingAd";

// Geist fonts
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Arabic UI font (variable, 200–1000). Rendered at Bold 700 site-wide.
const cairo = Cairo({
  variable: "--font-cairo",
  subsets: ["arabic", "latin"],
});

export const metadata = {
  title: "Etsydz | اكتشف أفضل المنتجات الرقمية",
  description: "Etsydz — سوق اكتشاف المنتجات الرقمية: دورات، كتب إلكترونية، قوالب وأدوات رقمية.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${cairo.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <SiteTracker />
          <FloatingAd />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}