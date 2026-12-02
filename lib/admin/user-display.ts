/** Zobrazované jméno z e-mailu (admin uživatelé zatím nemají jméno): „jana.novak@x.cz" → „Jana Novak". */
export function displayNameFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  const words = local
    .split(/[._\-+\s]+/)
    .filter((w) => w.length > 0)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  return words.length > 0 ? words.join(" ") : email;
}

/** Písmeno do avataru (velké); prázdný vstup dá „?". */
export function avatarInitial(nameOrEmail: string): string {
  const ch = nameOrEmail.trim().charAt(0);
  return ch ? ch.toLocaleUpperCase("cs-CZ") : "?";
}
