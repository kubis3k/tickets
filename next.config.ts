import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pojistka pro Vercel: markdown právních textů se čte přes fs za běhu buildu.
  outputFileTracingIncludes: {
    "/obchodni-podminky": ["./docs/legal/**/*"],
    "/ochrana-udaju": ["./docs/legal/**/*"],
    "/cookies": ["./docs/legal/**/*"],
    // smlouvy pořadatele (settings/contracts, zveřejnění akce čte jejich otisk)
    "/admin/**/*": ["./docs/legal/**/*"],
  },
  experimental: {
    // forbidden() / app/forbidden.tsx (403 pro člena se špatnou rolí)
    authInterrupts: true,
    // upload plakátu akce: max 4 MB souboru + režie multipart (výchozí limit server action je 1 MB)
    serverActions: { bodySizeLimit: "4.5mb" },
  },
};

export default nextConfig;
