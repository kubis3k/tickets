import type { EventStatus } from "@/components/ui/badge";

/**
 * Stav akce pro `EventStatusBadge`. Zveřejněná akce, jejíž konec (nebo začátek, chybí-li konec)
 * už uplynul, se ukazuje jako „Proběhlo", i když ji F6 ještě nepřepnula na `ended`.
 */

type DbStatus = "draft" | "published" | "sold_out" | "ended" | "cancelled";

export function eventBadgeStatus(
  status: DbStatus,
  startsAt: Date,
  endsAt: Date | null,
  now: Date = new Date(),
): EventStatus {
  switch (status) {
    case "draft":
      return "draft";
    case "cancelled":
      return "cancelled";
    case "ended":
      return "past";
    case "published":
    case "sold_out": {
      const over = (endsAt ?? startsAt).getTime() < now.getTime();
      if (over) return "past";
      return status === "sold_out" ? "sold_out" : "on_sale";
    }
  }
}
