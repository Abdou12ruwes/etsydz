import { Geist, Geist_Mono, Cairo } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import SiteTracker from "@/components/SiteTracker";
import { ThemeProvider } from "@/components/ThemeProvider";

// Runs before paint: applies the stored theme (or OS preference) so the
// correct theme renders on first paint with no flash. Wrapped in try/catch;
// falls back to light when storage is unavailable.
const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem("etsydz-theme");var d=s==="dark"||(s!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);if(d){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}}catch(e){}})();`;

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
        <Script id="etsydz-theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <ThemeProvider>
          <SiteTracker />
          {children}
        </ThemeProvider>
      </body>
    </html>
  );
}
