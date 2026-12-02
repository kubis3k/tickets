import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pojistka pro Vercel: markdown právních textů se čte přes fs za běhu buildu.
  outputFileTracingIncludes: {
    "/obchodni-podminky": ["./docs/legal/**/*"],
    "/ochrana-udaju": ["./docs/legal/**/*"],
    "/cookies": ["./docs/legal/**/*"],
  },
  experimental: {
    // forbidden() / app/forbidden.tsx (403 pro člena se špatnou rolí)
    authInterrupts: true,
  },
};

export default nextConfig;
