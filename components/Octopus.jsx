"use client";

import { useEffect, useState } from "react";
import { safeImageUrl } from "@/lib/safeUrl";

// Playful mascot: an octopus waving its tentacles while its front
// tentacle holds ("steals") a random product, swapped every few seconds.
// Purely decorative: pointer-events are disabled and it renders nothing
// without products.
export default function Octopus({ products }) {
  const [loot, setLoot] = useState(null);

  useEffect(() => {
    if (!products || products.length === 0) return undefined;
    let cancelled = false;
    // Deferred past the effect body (lint-safe) and deterministic for SSR.
    Promise.resolve().then(() => {
      if (cancelled) return;
      setLoot((cur) => cur || products[Math.floor(Math.random() * products.length)]);
    });
    const id = setInterval(() => {
      setLoot((cur) => {
        const pool = products.filter((p) => p.id !== cur?.id);
        return pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : cur;
      });
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [products]);

  const lootUrl = loot ? safeImageUrl(loot.image_url) : null;
  if (!lootUrl) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute bottom-28 start-2 z-10 w-44 sm:start-8 sm:w-64">
      <svg viewBox="0 0 200 190" className="h-auto w-full drop-shadow-2xl">
        <defs>
          <clipPath id="oct-loot-clip">
            <circle cx="168" cy="42" r="21" />
          </clipPath>
        </defs>
        {/* back tentacles */}
        <g stroke="#7c3aed" strokeWidth="15" strokeLinecap="round" fill="none">
          <path className="anim-tentacle" style={{ animationDelay: "0s", animationDuration: "3.2s" }} d="M55 118 C 40 140, 28 150, 18 168" />
          <path className="anim-tentacle" style={{ animationDelay: "0.7s", animationDuration: "3.8s" }} d="M145 118 C 160 140, 172 150, 182 168" />
        </g>
        {/* head */}
        <path
          d="M100 12 C 58 12, 42 48, 42 84 C 42 102, 52 112, 62 116 L 138 116 C 148 112, 158 102, 158 84 C 158 48, 142 12, 100 12 Z"
          fill="#8b5cf6"
        />
        <ellipse cx="78" cy="52" rx="14" ry="20" fill="#a78bfa" opacity="0.55" />
        {/* eyes */}
        <circle cx="82" cy="66" r="11" fill="#fff" />
        <circle cx="118" cy="66" r="11" fill="#fff" />
        <circle cx="84" cy="68" r="5" fill="#1e1b4b" />
        <circle cx="120" cy="68" r="5" fill="#1e1b4b" />
        <circle cx="86" cy="66" r="1.8" fill="#fff" />
        <circle cx="122" cy="66" r="1.8" fill="#fff" />
        {/* smile + blush */}
        <path d="M90 88 C 95 94, 105 94, 110 88" stroke="#4c1d95" strokeWidth="4" strokeLinecap="round" fill="none" />
        <ellipse cx="66" cy="82" rx="7" ry="4.5" fill="#c4b5fd" opacity="0.8" />
        <ellipse cx="134" cy="82" rx="7" ry="4.5" fill="#c4b5fd" opacity="0.8" />
        {/* front tentacles */}
        <g stroke="#8b5cf6" strokeWidth="15" strokeLinecap="round" fill="none">
          <path className="anim-tentacle" style={{ animationDelay: "0.3s", animationDuration: "2.9s" }} d="M78 116 C 74 138, 66 150, 58 166" />
          <path className="anim-tentacle" style={{ animationDelay: "1.1s", animationDuration: "3.5s" }} d="M122 116 C 126 138, 134 150, 142 166" />
        </g>
        {/* grabbing tentacle reaching up to the loot */}
        <path
          className="anim-tentacle"
          style={{ animationDelay: "0.5s", animationDuration: "2.6s" }}
          d="M140 110 C 158 92, 162 70, 166 52"
          stroke="#8b5cf6"
          strokeWidth="15"
          strokeLinecap="round"
          fill="none"
        />
        {/* stolen loot in the tentacle tip */}
        <g key={loot.id} className="anim-pop-in">
          <image href={lootUrl} x="147" y="21" width="42" height="42" clipPath="url(#oct-loot-clip)" preserveAspectRatio="xMidYMid slice" />
          <circle cx="168" cy="42" r="21" fill="none" stroke="#fff" strokeWidth="3" opacity="0.9" />
        </g>
      </svg>
    </div>
  );
}
