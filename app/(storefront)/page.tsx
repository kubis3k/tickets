import type { Metadata } from "next";
import { QrCode, ShieldCheck, Smartphone, Ticket, UserRound } from "lucide-react";
import { EventsEmpty } from "@/components/storefront/events-empty";
import { FeaturedEventSection } from "@/components/storefront/featured-event";
import { Hero } from "@/components/storefront/hero";
import { HowItWorks } from "@/components/storefront/how-it-works";
import { OrganizerBanner } from "@/components/storefront/organizer-banner";
import { SectionHeader } from "@/components/storefront/section-header";
import { StatBar } from "@/components/storefront/stat-bar";
import { brand } from "@/lib/config/brand";
import { pickFeaturedEvent } from "@/lib/config/featured-events";
import { operator } from "@/lib/config/operator";
import { formatEventDate } from "@/lib/format/event-date";
import { cs } from "@/lib/i18n/cs";

export const metadata: Metadata = { title: brand.name };

const t = cs.storefront;
const benefitIcons = [UserRound, QrCode, Smartphone] as const;
const stepIcons = [Ticket, ShieldCheck, QrCode] as const;

export default function StorefrontHome() {
  const organizersHref = operator.salesEmail ? `mailto:${operator.salesEmail}` : "/kontakt";
  const featured = pickFeaturedEvent();
  return (
    <>
      <Hero
        eyebrow={t.home.eyebrow}
        title={t.home.title}
        text={t.home.text}
        primary={{ label: t.findEvent, href: "#akce" }}
        secondary={{ label: t.forOrganizers, href: organizersHref }}
        posterHint={t.home.posterHint}
        posterTitle={t.home.posterTitle}
        featured={
          featured
            ? {
                poster: featured.poster,
                posterAlt: featured.posterAlt,
                dateLabel: formatEventDate(featured.startsAt),
                title: featured.title,
              }
            : null
        }
      />
      <StatBar items={t.home.benefits.map((b, i) => ({ ...b, icon: benefitIcons[i] ?? UserRound }))} />
      <section id="akce" className="mx-auto w-full max-w-[1120px] scroll-mt-8 px-4 py-16">
        <SectionHeader
          eyebrow={t.home.eventsEyebrow}
          title={t.home.eventsTitle}
          aside={t.home.eventsAside}
        />
        <div className="mt-8">
          {featured ? (
            <FeaturedEventSection event={featured} organizersHref={organizersHref} />
          ) : (
            <EventsEmpty
              title={t.home.emptyTitle}
              text={t.home.emptyText}
              action={{ label: t.forOrganizers, href: organizersHref }}
            />
          )}
        </div>
      </section>
      <HowItWorks
        eyebrow={t.home.howEyebrow}
        title={t.home.howTitle}
        steps={t.home.steps.map((s, i) => ({ ...s, icon: stepIcons[i] ?? Ticket }))}
      />
      <OrganizerBanner
        eyebrow={t.home.organizerEyebrow}
        title={t.home.organizerTitle}
        cta={t.sellWithUs(brand.name)}
        href={organizersHref}
      />
    </>
  );
}
