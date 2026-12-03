"use server";

import { revalidatePath } from "next/cache";
import { forbidden } from "next/navigation";
import { z } from "zod";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { acceptContracts } from "@/lib/contracts/acceptances";
import { loadCurrentContracts } from "@/lib/contracts/documents";
import { getDb } from "@/lib/db/client";
import { cs } from "@/lib/i18n/cs";
import { stringEntries, type OrgFormState } from "@/lib/orgs/state";

const t = cs.contracts;
const sha = z.string().regex(/^[0-9a-f]{64}$/);
/** Checkbox je nepředvyplněný a povinný; hashe = znění, které owner viděl na stránce. */
const acceptSchema = z.object({
  accept: z.literal("on"),
  frameworkSha256: sha,
  dpaSha256: sha,
});

/** Jen skutečný owner organizace (platform admin bez členství smlouvy nepřijímá); `orgId` a uživatel vždy z guardu. */
export async function acceptContractsAction(slug: string, _prev: OrgFormState, formData: FormData): Promise<OrgFormState> {
  const { user, org, role } = await requireOrgRoleBySlug(slug, ["owner"]);
  if (role !== "owner") forbidden();
  const parsed = acceptSchema.safeParse(stringEntries(formData));
  if (!parsed.success) {
    const missingConsent = parsed.error.issues.some((i) => i.path[0] === "accept");
    return { error: missingConsent ? t.errors.mustConfirm : t.errors.versionChanged };
  }

  const result = await getDb().transaction((tx) =>
    acceptContracts(tx, {
      orgId: org.id,
      userId: user.id,
      current: loadCurrentContracts(),
      confirmed: { framework: parsed.data.frameworkSha256, dpa: parsed.data.dpaSha256 },
    }),
  );
  if (!result.ok) return { error: result.reason === "not_found" ? t.errors.notFound : t.errors.versionChanged };
  revalidatePath(`/admin/${org.slug}/settings/contracts`);
  return { ok: true, message: t.accepted };
}
