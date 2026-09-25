/** @type {import('next').NextConfig} */
const nextConfig = {
  // Phase 1 security headers (report-only CSP; see audit notes).
  // Applied to all app routes, API routes, Next-served static assets
  // and Next-controlled error responses. Existing cache headers are
  // preserved: these only add security headers.
  async headers() {
    const cspReportOnly = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://connect.facebook.net",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      "img-src 'self' https://*.supabase.co https://www.facebook.com data:",
      "connect-src 'self' https://*.supabase.co https://connect.facebook.net https://www.facebook.com",
      "frame-ancestors 'self'",
      "form-action 'self'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join("; ");
    const securityHeaders = [
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy-Report-Only", value: cspReportOnly },
    ];
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
