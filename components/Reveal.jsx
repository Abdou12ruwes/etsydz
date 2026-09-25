"use client";

import { useEffect, useRef, useState } from "react";

// Scroll-reveal wrapper: children start hidden (same markup on server and
// first client render, so no hydration mismatch) and fade/slide in when the
// IntersectionObserver sees them. Stagger siblings with delayMs. Honors
// prefers-reduced-motion via CSS. Disconnects after revealing (no scroll
// listener cost) and never touches layout properties.
export default function Reveal({ children, delayMs = 0, className = "", as: Tag = "div", id }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (typeof IntersectionObserver === "undefined") {
      const t = setTimeout(() => setVisible(true), 0);
      return () => clearTimeout(t);
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { threshold: 0.1, rootMargin: "0px 0px -6% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      id={id}
      style={delayMs ? { "--reveal-delay": `${delayMs}ms` } : undefined}
      className={`${className} reveal${visible ? " is-visible" : ""}`}
    >
      {children}
    </Tag>
  );
}
