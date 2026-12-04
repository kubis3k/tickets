import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Inbox, Ticket, Wallet } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { DashboardKpi } from "@/components/admin/dashboard-kpi";
import { PageHeader } from "@/components/admin/page-header";
import { LoginErrorAlert } from "@/components/auth/login-error-alert";
import { Badge,EventStatusBadge, type EventStatus } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { EventGrid } from "@/components/ui/event-grid";
import { Input } from "@/components/ui/input";
import { KpiCard } from "@/components/ui/kpi-card";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/ui/logo";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { EventBento, type ActionEvent } from "@/components/storefront/event-bento";
import { EventCarousel } from "@/components/storefront/event-carousel";
import { EventFilterBar } from "@/components/storefront/event-filter-bar";
import type { PosterEvent } from "@/components/ui/poster-card";
import { isDevToolsEnabled } from "@/lib/config/dev-tools";
import { CheckEmailDemo } from "./check-email-demo";

// Vývojářská stránka: bez DB a bez Supabase, texty smí být přímo v souboru.
export const metadata: Metadata = {
  title: "UI",
  robots: { index: false, follow: false },
};

const swatches: ReadonlyArray<{ token: string; hex: string }> = [
  { token: "ink", hex: "#181129" },
  { token: "paper", hex: "#FFFFFF" },
  { token: "canvas", hex: "#F7F7FC" },
  { token: "line", hex: "#ECEAF4" },
  { token: "line-strong", hex: "#DAD6E6" },
  { token: "muted", hex: "#5E5873" },
  { token: "muted-2", hex: "#6E6880" },
  { token: "accent", hex: "#8B00FF" },
  { token: "accent-soft", hex: "#F3E8FF" },
  { token: "warn-bg", hex: "#FFF6E8" },
  { token: "warn-fg", hex: "#5A3A00" },
  { token: "danger", hex: "#B4441C" },
  { token: "success", hex: "#3FAE2A" },
  { token: "success-bg", hex: "#E6F8D0" },
  { token: "success-fg", hex: "#2F5A00" },
  { token: "night", hex: "#12051F" },
  { token: "night-surface", hex: "#1D0C2E" },
  { token: "night-raised", hex: "#26123A" },
  { token: "night-muted", hex: "#B9B0CC" },
  { token: "accent-night", hex: "#B152FF" },
];

const statuses: ReadonlyArray<EventStatus> = ["draft", "on_sale", "sold_out", "past", "cancelled"];

const mockEvents: ReadonlyArray<PosterEvent> = [
  { id: "1", title: "Noční vlna", dateLabel: "Pá 14. 3. · 21:00", venue: "Klub Přístav, Praha", href: "#" },
  { id: "2", title: "Zlatý sklep", dateLabel: "So 15. 3. · 20:00", venue: "Sklep 7, Brno", href: "#" },
  { id: "3", title: "Lodní horečka", dateLabel: "Pá 21. 3. · 22:00", venue: "Loď Mlýn, Ostrava", href: "#" },
  { id: "4", title: "Elektrický pátek", dateLabel: "Pá 28. 3. · 21:30", venue: "Hala Zlatá, Plzeň", href: "#" },
  { id: "5", title: "Ráno po", dateLabel: "So 5. 4. · 14:00", venue: "Zahrada Vltava, Praha", href: "#" },
  { id: "6", title: "Betonový sál", dateLabel: "Pá 11. 4. · 20:30", venue: "Továrna 12, Kladno", href: "#" },
  { id: "7", title: "Modrá hodina", dateLabel: "So 19. 4. · 19:00", venue: "Terasa Nad Řekou, Olomouc", href: "#" },
  { id: "8", title: "Poslední vlak", dateLabel: "Pá 25. 4. · 23:00", venue: "Nádraží Dno, Pardubice", href: "#" },
];

// Mock akce pro nové storefront komponenty: lokální gradientové SVG z public/_dev, žádné hotlinky.
const actionEvents: ReadonlyArray<ActionEvent> = [
  { id: "a1", title: "Summer Opening — LOUDZ1", dateLabel: "pá 21. 5.", venue: "Letní kino, Chomutov", href: "#", imageSrc: "/events/summer-opening-loudz1.webp", imageAlt: "Plakát Summer Opening — LOUDZ1, Letní kino, Přemyslova, 430 01 Chomutov" },
  { id: "a2", title: "Zlatý sklep", dateLabel: "ne 13. 12.", venue: "Sklep 7, Brno", href: "#", imageSrc: "/_dev/poster-2.svg" },
  { id: "a3", title: "Lodní horečka", dateLabel: "pá 18. 12.", venue: "Loď Mlýn, Ostrava", href: "#", imageSrc: "/_dev/poster-3.svg" },
  { id: "a4", title: "Elektrický pátek", dateLabel: "pá 18. 12.", venue: "Hala Zlatá, Plzeň", href: "#", imageSrc: "/_dev/poster-4.svg" },
  { id: "a5", title: "Ráno po", dateLabel: "so 19. 12.", venue: "Zahrada Vltava, Praha", href: "#", imageSrc: "/_dev/poster-5.svg" },
  { id: "a6", title: "Betonový sál", dateLabel: "so 19. 12.", venue: "Továrna 12, Kladno", href: "#", imageSrc: "/_dev/poster-2.svg", soldOut: true },
  { id: "a7", title: "Modrá hodina", dateLabel: "ne 20. 12.", venue: "Terasa Nad Řekou, Olomouc", href: "#", imageSrc: "/_dev/poster-4.svg" },
];

function Section({ id, title, children }: { id?: string; title: string; children?: ReactNode }) {
  return (
    <section id={id} className="flex flex-col gap-4">
      <h2 className="font-display text-3xl font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

export default function DevUiPage() {
  if (!isDevToolsEnabled()) notFound();

  return (
    <main className="bg-canvas min-h-screen">
      <div className="mx-auto flex max-w-6xl flex-col gap-12 px-4 py-10">
        <h1 className="font-display text-5xl font-extrabold">Design systém</h1>
        <nav aria-label="Náhledy" className="flex flex-wrap gap-4 text-sm font-semibold">
          <Link href="/_dev/ui/admin" className="text-accent underline">
            Náhled: admin
          </Link>
          <Link href="/_dev/ui/scan" className="text-accent underline">
            Náhled: scanner
          </Link>
        </nav>

        <Section title="Barvy">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            {swatches.map((s) => (
              <div key={s.token} className="border-line bg-paper rounded-card border p-2">
                <div className="border-line h-14 rounded-lg border" style={{ backgroundColor: `var(--${s.token})` }} />
                <p className="mt-2 text-sm font-semibold">{s.token}</p>
                <p className="text-muted text-xs">{s.hex}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Typografie">
          <div className="bg-paper flex flex-col gap-3 rounded-card p-5 shadow-card">
            <p className="font-display text-[40px]">Název akce 40</p>
            <p className="font-display text-2xl">Nadpis sekce 24</p>
            <p className="text-base">Tělo textu Inter 16: Příliš žluťoučký kůň úpěl ďábelské ódy.</p>
            <p className="text-sm">Tělo textu Inter 14 s diakritikou: ěščřžýáíé ĚŠČŘŽÝÁÍÉ.</p>
            <p className="text-muted text-[13px]">Popisek 13 v barvě muted</p>
          </div>
        </Section>

        <Section title="Tlačítka">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Primární</Button>
            <Button variant="secondary">Sekundární</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="link">Odkaz</Button>
            <Button variant="destructive">Smazat</Button>
            <Button size="sm">Malé 44</Button>
            <Button size="icon" variant="secondary" aria-label="Ikona">
              <Inbox />
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled>Primární disabled</Button>
            <Button variant="secondary" disabled>
              Sekundární disabled
            </Button>
          </div>
          <div className="bg-ink flex flex-wrap items-center gap-3 rounded-card p-5">
            <Button variant="cta">Pokračovat</Button>
            <Button variant="cta" size="lg">
              Koupit vstupenky
            </Button>
            <Button variant="cta" disabled>
              CTA disabled
            </Button>
          </div>
        </Section>

        <Section title="Formulář">
          <Card>
            <CardContent className="grid gap-5 sm:grid-cols-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="dev-email">E-mail</Label>
                <Input id="dev-email" type="email" placeholder="jmeno@example.com" />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="dev-focus">Zaostřeno (simulace)</Label>
                <Input
                  id="dev-focus"
                  defaultValue="Fokus"
                  className="border-accent ring-2 ring-accent"
                />
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="dev-error">S chybou</Label>
                <Input id="dev-error" defaultValue="neplatne" aria-invalid="true" />
                <p className="text-danger text-sm">Zadejte platný e-mail.</p>
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section title="Karty">
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Nadpis karty</CardTitle>
                <CardDescription>Popis v barvě muted.</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm">Obsah karty, shadow-card, radius 16, bez okraje.</p>
              </CardContent>
            </Card>
            <div className="bg-warn-bg text-warn-fg rounded-card p-5 text-sm">
              Právní upozornění (warn-bg / warn-fg).
            </div>
          </div>
        </Section>

        <Section title="Badge">
          <div className="flex flex-wrap items-center gap-3">
            {statuses.map((s) => (
              <EventStatusBadge key={s} status={s} />
            ))}
            <Badge variant="accent">Accent</Badge>
            <Badge variant="accent">Nové</Badge>
          </div>
        </Section>

        <Section title="Logo">
          <div className="flex flex-wrap items-center gap-6">
            <div className="bg-paper border-line rounded-card flex items-center gap-6 border p-5">
              <Logo size="sm" />
              <Logo size="md" />
            </div>
            <div className="bg-ink rounded-card flex items-center gap-6 p-5">
              <Logo size="sm" onDark />
              <Logo size="md" onDark />
            </div>
          </div>
        </Section>

        <Section title="EmptyState">
          <div className="grid gap-4 sm:grid-cols-2">
            <EmptyState message="Zatím tu nejsou žádné akce." />
            <EmptyState
              icon={Inbox}
              message="Zatím tu nejsou žádné objednávky."
              action={<Button variant="secondary">Vytvořit akci</Button>}
            />
          </div>
        </Section>

        <Section title="KPI karty">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <KpiCard label="Prodáno dnes" value="128" />
            <KpiCard label="Tržby 7 dní" value="84 200 Kč" />
            <KpiCard label="Obrat celkem" value="412 000 Kč" highlighted />
          </div>
        </Section>

        <Section title="Mřížka plakátů">
          <EventGrid events={mockEvents} />
        </Section>

        <Section title="Bento akcí">
          <EventBento events={actionEvents} />
        </Section>

        <Section title="Karusel akcí">
          <EventCarousel
            title="Dnes a tento týden"
            subtitle="Do 8. 12."
            showAllHref="#"
            events={actionEvents}
          />
        </Section>

        <Section title="Filtr akcí">
          <EventFilterBar />
        </Section>

        <Section title="Admin: hlavička stránky, přepínač, KPI">
          <PageHeader
            title="Statistiky"
            breadcrumbs={[{ label: "Přehled", href: "#" }, { label: "Statistiky" }]}
            actions={
              <SegmentedControl
                label="Období"
                options={[
                  { value: "d", label: "Dnes" },
                  { value: "w", label: "1 týden" },
                  { value: "m", label: "1 měsíc" },
                ]}
              />
            }
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <DashboardKpi label="Obrat" value="84 200 Kč" hint="Za zvolené období" icon={Wallet} tint={1} />
            <DashboardKpi label="Prodané vstupenky" value="128" hint="Bez vrácených" icon={Ticket} tint={2} />
          </div>
        </Section>

        <section id="check-email" className="flex flex-col gap-4">
          <h2 className="font-display text-3xl font-extrabold">Zkontroluj e-mail</h2>
          <div className="max-w-md">
            <Card>
              <CardContent>
                <CheckEmailDemo email="jana@example.com" />
              </CardContent>
            </Card>
          </div>
          <div className="flex max-w-md flex-col gap-3">
            <LoginErrorAlert code="expired" />
            <LoginErrorAlert code="callback" />
            <LoginErrorAlert code="no_account" />
          </div>
        </section>
      </div>
    </main>
  );
}
