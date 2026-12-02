type EnvLike = Readonly<Record<string, string | undefined>>;

/** Vývojářské stránky (/_dev/*): lokálně a na Vercel preview ano, v produkci ne. */
export function isDevToolsEnabled(env: EnvLike = process.env): boolean {
  return env.NODE_ENV !== "production" || env.VERCEL_ENV === "preview";
}
