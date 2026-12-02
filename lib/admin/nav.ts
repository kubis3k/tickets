import {
  Building,
  CalendarDays,
  ChartColumn,
  LayoutDashboard,
  Megaphone,
  Receipt,
  ScanLine,
  Settings,
  Share2,
  Ticket,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { EffectiveRole } from "@/lib/auth/types";
import { cs } from "@/lib/i18n/cs";

export type OrgNavKey = keyof typeof cs.admin.nav;
export type PlatformNavKey = keyof typeof cs.admin.platformNav;

/** Role, které smí položku vidět (platform_admin má oprávnění ownera). */
type NavRole = "owner" | "staff";

export type OrgNavItem = {
  key: OrgNavKey;
  /** Segment za `/admin/{slug}`; "" = Přehled. Ignorováno, je-li zadáno `absoluteHref`. */
  segment: string;
  /** Absolutní cesta mimo `/admin/{slug}` (Scanner). */
  absoluteHref?: string;
  /** Fáze, ve které položka dostane skutečný obsah (0 = hotovo). */
  phase: number;
  roles: readonly NavRole[];
  icon: LucideIcon;
  /** Zobrazit ve spodní liště na mobilu (ostatní jdou do „Více"). */
  mobilePrimary: boolean;
};

const BOTH: readonly NavRole[] = ["owner", "staff"];

export const ORG_NAV: readonly OrgNavItem[] = [
  { key: "overview", segment: "", phase: 0, roles: BOTH, icon: LayoutDashboard, mobilePrimary: true },
  { key: "events", segment: "events", phase: 1, roles: BOTH, icon: CalendarDays, mobilePrimary: true },
  { key: "orders", segment: "orders", phase: 2, roles: BOTH, icon: Ticket, mobilePrimary: true },
  { key: "stats", segment: "stats", phase: 6, roles: BOTH, icon: ChartColumn, mobilePrimary: false },
  {
    key: "scanner",
    segment: "",
    absoluteHref: "/scan",
    phase: 4,
    roles: BOTH,
    icon: ScanLine,
    mobilePrimary: true,
  },
  { key: "promoters", segment: "promoters", phase: 5, roles: BOTH, icon: Share2, mobilePrimary: false },
  { key: "marketing", segment: "marketing", phase: 5, roles: BOTH, icon: Megaphone, mobilePrimary: false },
  { key: "customers", segment: "customers", phase: 6, roles: BOTH, icon: Users, mobilePrimary: false },
  { key: "settlements", segment: "settlements", phase: 6, roles: BOTH, icon: Receipt, mobilePrimary: false },
  { key: "settings", segment: "settings", phase: 0, roles: ["owner"], icon: Settings, mobilePrimary: false },
];

export type PlatformNavItem = {
  key: PlatformNavKey;
  href: string;
  icon: LucideIcon;
  /** Další prefixy, na kterých je položka aktivní (detail organizace patří pod Organizace). */
  matchPrefixes?: readonly string[];
};

export const PLATFORM_NAV: readonly PlatformNavItem[] = [
  {
    key: "organizations",
    href: "/admin/platform",
    icon: Building,
    matchPrefixes: ["/admin/platform/organizations"],
  },
  { key: "users", href: "/admin/platform/users", icon: Users },
];

/** Položky menu pro roli. Door a neznámé role nevidí nic (do adminu je stejně nepustí guard). */
export function navForRole(role: EffectiveRole): OrgNavItem[] {
  const effective: NavRole | null =
    role === "owner" || role === "platform_admin" ? "owner" : role === "staff" ? "staff" : null;
  if (!effective) return [];
  return ORG_NAV.filter((item) => item.roles.includes(effective));
}

export function orgNavHref(item: OrgNavItem, slug: string): string {
  if (item.absoluteHref) return item.absoluteHref;
  return item.segment === "" ? `/admin/${slug}` : `/admin/${slug}/${item.segment}`;
}

/** Spodní lišta na mobilu: primární položky + „Více" = vždy přesně 5 prvků. */
export const MOBILE_BAR_SIZE = 5;

export function mobileNav(items: readonly OrgNavItem[]): {
  primary: OrgNavItem[];
  more: OrgNavItem[];
} {
  return {
    primary: items.filter((i) => i.mobilePrimary),
    more: items.filter((i) => !i.mobilePrimary),
  };
}

/**
 * Aktivní položka: přesná shoda, nebo (není-li `exact`) pod-cesta. Přehled a Organizace
 * musí být `exact`, jinak by svítily na všech podstránkách.
 */
export function isActive(
  pathname: string,
  href: string,
  options: { exact?: boolean; matchPrefixes?: readonly string[] } = {},
): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (path === href) return true;
  if (options.matchPrefixes?.some((p) => path === p || path.startsWith(`${p}/`))) return true;
  if (options.exact) return false;
  return path.startsWith(`${href}/`);
}

export function isOrgItemActive(item: OrgNavItem, pathname: string, slug: string): boolean {
  if (item.absoluteHref) return false; // Scanner je jiná aplikace, v adminu nikdy není aktivní
  return isActive(pathname, orgNavHref(item, slug), { exact: item.segment === "" });
}

export function isPlatformItemActive(item: PlatformNavItem, pathname: string): boolean {
  return isActive(pathname, item.href, {
    exact: item.key === "organizations",
    matchPrefixes: item.matchPrefixes,
  });
}

/** Cíl navigace: menu organizace (podle role) nebo menu platform admina. */
export type NavTarget = { mode: "org"; slug: string; role: EffectiveRole } | { mode: "platform" };

export type NavEntry = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  active: boolean;
  mobilePrimary: boolean;
};

export function resolveNavEntries(target: NavTarget, pathname: string): NavEntry[] {
  if (target.mode === "platform") {
    return PLATFORM_NAV.map((item) => ({
      key: item.key,
      label: cs.admin.platformNav[item.key],
      href: item.href,
      icon: item.icon,
      active: isPlatformItemActive(item, pathname),
      mobilePrimary: true,
    }));
  }
  return navForRole(target.role).map((item) => ({
    key: item.key,
    label: cs.admin.nav[item.key],
    href: orgNavHref(item, target.slug),
    icon: item.icon,
    active: isOrgItemActive(item, pathname, target.slug),
    mobilePrimary: item.mobilePrimary,
  }));
}
