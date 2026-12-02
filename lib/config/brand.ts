export type Brand = {
  readonly name: string;
  readonly domain: string;
  readonly logoPath: string;
  readonly colors: {
    readonly primary: string;
    readonly primaryForeground: string;
    readonly accent: string;
  };
};

/** Jediné místo, kde smí být název produktu a doména. Barvy podle docs/DESIGN.md. */
export const brand: Brand = {
  name: "Livedrop",
  domain: "livedrop.cz",
  logoPath: "/logo.svg",
  colors: {
    primary: "#3D3DFF",
    primaryForeground: "#FFFFFF",
    accent: "#F6F6F9",
  },
};
