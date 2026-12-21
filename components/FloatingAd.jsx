"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const AD_DURATION_MS = 10000; // 10 seconds total display time

function useFloatingAd() {
  const router = useRouter();
  const [showAd, setShowAd] = useState(true);
  const [isConverted, setIsConverted] = useState(false);
  // State to track which image phase we're in: 0 = first image, 1 = second image
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    if (isConverted) return;

    // Phase 0: Show first image for 5 seconds, then transition to phase 1
    const phase0Timeout = setTimeout(() => {
      setPhase(1);
    }, 5000);

    // Phase 1: After 5 more seconds, ad hides (total 10 seconds)
    const phase1Timeout = setTimeout(() => {
      setShowAd(false);
    }, 5000);

    return () => {
      clearTimeout(phase0Timeout);
      clearTimeout(phase1Timeout);
    };
  }, [isConverted]);

  const handleCreateClick = () => {
    setIsConverted(true);
    router.push("/creator");
  };

  const handleCloseClick = () => {
    setShowAd(false);
  };

  return { showAd, phase, handleCreateClick, handleCloseClick };
}

// Image paths - these should be placed in public/ads/ directory
const image1 = "/ads/dev-profile1.jpeg"; // Gemini_Generated_Image_7739ce3e270f5ad2.jpeg
const image2 = "/ads/dev-profile2.jpeg"; // Gemini_Generated_Image_410563ccafcce4b0jpeg

export function FloatingAd() {
  const { showAd, phase, handleCreateClick, handleCloseClick } = useFloatingAd();

  // Arabic professional copy
  const mainSubtitle = "فرصة مجانية لإنشاء متجر مطوّر";
  const periodText = "فترة التسجيل المجاني";
  const daysLabel = "5";
  const daysWord = "أيام";
  const ctaText = "ابدأ الآن";
  const accountCreatedText = "تم إنشاء الحساب";

  if (!showAd) return null;

  // Determine which image to display based on phase
  const currentImage = phase === 0 ? image1 : image2;
  const currentAlt = phase === 0 ? "Profile image 1" : "Profile image 2";

  return (
    <div
      className="fixed top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/3 z-50 flex flex-col items-center gap-4 animate-in fade-in-pointerduration-2000"
    >
      <div
        className="rounded-xl bg-white border border-gray-200 p-4 shadow-lg shadow-gray-200/50 backdrop-blur-sm max-w-md w-full transform-group relative"
      >
        {/* Image section - shows one image at a time with fade transition */}
        <div className="mb-4">
          {/* First image displays large, then disappears, then second image appears */}
          {phase === 0 ? (
            // Phase 0: Show first image large
            <img
              src={image1}
              alt="Profile image 1"
              className="w-full h-48 object-cover rounded-t-xl transition-opacity duration-3000 ease-in-out"
              style={{ opacity: 1 }}
            />
          ) : (
            // Phase 1: Show second image
            <img
              src={image2}
              alt="Profile image 2"
              className="w-full h-24 object-cover rounded-t-xl transition-opacity duration-3000 ease-in-out"
              style={{ opacity: 1 }}
            />
          )}
        </div>
        
        {/* Subtitle and countdown overlay */}
        <div className="text-center text-sm text-gray-600 mb-3">
          {mainSubtitle}
        </div>
        <div className="text-center text-xs text-gray-400 mb-2">
          {periodText} {daysLabel} {daysWord}
        </div>
        
        {/* CTA button */}
        <div className="flex justify-center mt-4">
          <button
            onClick={handleCreateClick}
            className="w-full bg-emerald-600 text-white py-2 px-4 rounded-xl text-sm font-medium shadow-sm hover:bg-emerald-700 transition-colors"
          >
            {ctaText}
          </button>
        </div>
        
        {/* Close button (X) - top right corner */}
        <button
          onClick={handleCloseClick}
          className="absolute top-0 right-0 mt-0 mr-2 text-2xl text-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2"
          aria-label="Close ad"
        >
          ×
        </button>
      </div>
    </div>
  );
}