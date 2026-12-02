import { pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Supabase `auth` schéma. Deklarováno kvůli cizím klíčům a čtení stavu účtu (e-mail, potvrzení);
 * drizzle-kit ho negeneruje (`schemaFilter: ['public']`). Zápisy jen přes Supabase Auth API.
 */
export const authSchema = pgSchema("auth");

export const authUsers = authSchema.table("users", {
  id: uuid("id").primaryKey(),
  email: text("email"),
  emailConfirmedAt: timestamp("email_confirmed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }),
});
