import { Ticket } from "lucide-react";
import type { ReactNode } from "react";
import { MutationButton } from "@/components/forms/mutation-button";
import { SpecForm, type SpecFormAction } from "@/components/forms/spec-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ticketSummary } from "@/lib/events/summary";
import { cs } from "@/lib/i18n/cs";
import type { TicketTypeWithInventory } from "@/lib/inventory/capacity";
import { formatBps, formatHalere } from "@/lib/money/format";
import type { MutationResult } from "@/lib/orgs/state";
import type { PriceWaveRow } from "@/lib/pricing/waves";
import type { PromoCodeRow } from "@/lib/promo/service";
import { formatPragueDateTime } from "@/lib/time/format";
import { promoFields, ticketTypeFields, waveFields } from "./fields";

type ButtonAction = () => Promise<MutationResult>;

export type TicketsTabActions = {
  createType: SpecFormAction;
  updateType: (typeId: string) => SpecFormAction;
  deleteType: (typeId: string) => ButtonAction;
  createWave: (typeId: string) => SpecFormAction;
  updateWave: (waveId: string) => SpecFormAction;
  deleteWave: (waveId: string) => ButtonAction;
  reorderWaves: (typeId: string, waveIds: string[]) => ButtonAction;
  createPromo: SpecFormAction;
  updatePromo: (promoId: string) => SpecFormAction;
  deletePromo: (promoId: string) => ButtonAction;
  endPromo: (promoId: string) => ButtonAction;
};

const t = cs.eventUi.tickets;

function Stat({ label, value, hint, tone = "ink" }: { label: string; value: string; hint?: string; tone?: "ink" | "danger" }) {
  return (
    <div className="flex flex-col gap-1 rounded-card bg-paper p-5 shadow-card">
      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</span>
      <span className={`font-display text-[28px] break-words ${tone === "danger" ? "text-danger" : "text-ink"}`}>{value}</span>
      {hint ? <span className="text-xs text-muted">{hint}</span> : null}
    </div>
  );
}

function Disclosure({ summary, children, open = false }: { summary: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group rounded-control border border-line-strong">
      <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-semibold text-accent outline-none focus-visible:ring-2 focus-visible:ring-accent">
        {summary}
      </summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}

function WaveRow({
  wave,
  siblings,
  index,
  actions,
}: {
  wave: PriceWaveRow;
  siblings: readonly PriceWaveRow[];
  index: number;
  actions: TicketsTabActions;
}) {
  const ids = siblings.map((w) => w.id);
  const swap = (from: number, to: number) => {
    const next = [...ids];
    const a = next[from];
    const b = next[to];
    if (a === undefined || b === undefined) return next;
    next[from] = b;
    next[to] = a;
    return next;
  };
  const typeId = wave.ticketTypeId;
  return (
    <li className="space-y-3 rounded-control bg-canvas p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="font-display text-xl text-ink">{formatHalere(wave.price)}</p>
          <p className="text-sm text-muted">
            {t.waveRange(formatPragueDateTime(wave.startsAt), wave.endsAt ? formatPragueDateTime(wave.endsAt) : null)}
          </p>
          <p className="text-sm text-muted">{t.waveLimit(wave.soldCount, wave.reservedCount, wave.capacity)}</p>
        </div>
        {siblings.length > 1 ? (
          <div className="flex gap-2">
            {index > 0 ? (
              <MutationButton icon="up" label={t.moveUp} variant="secondary" action={actions.reorderWaves(typeId, swap(index, index - 1))} />
            ) : null}
            {index < siblings.length - 1 ? (
              <MutationButton icon="down" label={t.moveDown} variant="secondary" action={actions.reorderWaves(typeId, swap(index, index + 1))} />
            ) : null}
          </div>
        ) : null}
      </div>
      <Disclosure summary={t.editWave}>
        <SpecForm action={actions.updateWave(wave.id)} fields={waveFields(wave)} submitLabel={cs.eventUi.save} />
      </Disclosure>
      <MutationButton action={actions.deleteWave(wave.id)} label={t.deleteWave} variant="ghost" confirm />
    </li>
  );
}

function TypeCard({
  type,
  waves,
  actions,
}: {
  type: TicketTypeWithInventory;
  waves: readonly PriceWaveRow[];
  actions: TicketsTabActions;
}) {
  return (
    <Card>
      <CardHeader>
        <h3 className="font-display text-2xl text-ink">{type.name}</h3>
        <p className="text-sm text-muted">{t.typeFacts(formatBps(type.vatRateBps), type.maxPerOrder)}</p>
        <p className="text-sm text-muted">{t.usage(type.sold, type.reserved, type.capacity)}</p>
        {type.description ? <p className="text-sm text-ink">{type.description}</p> : null}
      </CardHeader>
      <CardContent className="space-y-5">
        <section aria-label={t.wavesTitle} className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{t.wavesTitle}</h3>
          {waves.length === 0 ? (
            <p className="rounded-control bg-warn-bg p-4 text-sm text-warn-fg">{t.wavesEmpty}</p>
          ) : (
            <>
              <p className="text-xs text-muted">{t.wavesHint}</p>
              <ul className="space-y-3">
                {waves.map((w, i) => (
                  <WaveRow key={w.id} wave={w} siblings={waves} index={i} actions={actions} />
                ))}
              </ul>
            </>
          )}
          <Disclosure summary={t.addWave} open={waves.length === 0}>
            <SpecForm action={actions.createWave(type.id)} fields={waveFields()} submitLabel={t.addWave} resetOnSuccess />
          </Disclosure>
        </section>
        <div className="space-y-3 border-t border-line pt-4">
          <Disclosure summary={t.editType}>
            <SpecForm action={actions.updateType(type.id)} fields={ticketTypeFields(type)} submitLabel={cs.eventUi.save} />
          </Disclosure>
          <MutationButton action={actions.deleteType(type.id)} label={t.delete} variant="ghost" confirm />
        </div>
      </CardContent>
    </Card>
  );
}

function promoValueText(promo: PromoCodeRow): string {
  if (promo.type === "percent") return t.promoPercentValue(formatBps(promo.value));
  return t.promoFixedValue(formatHalere(promo.value));
}

function PromoCard({
  promo,
  types,
  now,
  actions,
}: {
  promo: PromoCodeRow;
  types: readonly TicketTypeWithInventory[];
  now: Date;
  actions: TicketsTabActions;
}) {
  const scope =
    promo.ticketTypeIds.length === 0
      ? t.promoAllTypes
      : types.filter((x) => promo.ticketTypeIds.includes(x.id)).map((x) => x.name).join(", ");
  const ended = promo.validTo !== null && promo.validTo.getTime() <= now.getTime();
  return (
    <li className="space-y-3 rounded-control bg-canvas p-4">
      <div className="space-y-1">
        <p className="font-display text-xl tracking-wide text-ink">{promo.code}</p>
        <p className="text-sm text-ink">{promoValueText(promo)}</p>
        <p className="text-sm text-muted">{scope}</p>
        <p className="text-sm text-muted">{t.promoUsed(promo.usedCount, promo.maxUses)}</p>
        {promo.validFrom || promo.validTo ? (
          <p className="text-sm text-muted">
            {t.waveRange(
              promo.validFrom ? formatPragueDateTime(promo.validFrom) : "…",
              promo.validTo ? formatPragueDateTime(promo.validTo) : null,
            )}
          </p>
        ) : null}
      </div>
      <Disclosure summary={t.editPromo}>
        <SpecForm action={actions.updatePromo(promo.id)} fields={promoFields(types, promo)} submitLabel={cs.eventUi.save} />
      </Disclosure>
      <div className="flex flex-wrap gap-3">
        {!ended ? <MutationButton action={actions.endPromo(promo.id)} label={t.promoEnd} confirm /> : null}
        {promo.usedCount === 0 ? (
          <MutationButton action={actions.deletePromo(promo.id)} label={t.promoDelete} variant="ghost" confirm />
        ) : null}
      </div>
    </li>
  );
}

export function TicketsTab({
  eventCapacity,
  types,
  waves,
  promos,
  now,
  actions,
}: {
  eventCapacity: number;
  types: readonly TicketTypeWithInventory[];
  waves: readonly PriceWaveRow[];
  promos: readonly PromoCodeRow[];
  now: Date;
  actions: TicketsTabActions;
}) {
  const summary = ticketSummary(eventCapacity, types, waves);
  return (
    <div className="space-y-8">
      <section aria-label={t.summaryTitle} className="grid gap-4 sm:grid-cols-3">
        <Stat label={t.capacity} value={String(summary.eventCapacity)} />
        <Stat
          label={t.categories}
          value={String(summary.categoriesCapacity)}
          tone={summary.unallocated < 0 ? "danger" : "ink"}
          hint={summary.unallocated < 0 ? t.overCapacity(-summary.unallocated) : `${t.unallocated}: ${summary.unallocated}`}
        />
        <Stat label={t.maxRevenue} value={formatHalere(summary.maxRevenue)} hint={t.maxRevenueHint} />
      </section>

      <section aria-labelledby="types-title" className="space-y-4">
        <h2 id="types-title" className="font-display text-2xl text-ink">
          {t.typesTitle}
        </h2>
        {types.length === 0 ? <EmptyState icon={Ticket} message={t.typesEmpty} /> : null}
        {types.map((type) => (
          <TypeCard key={type.id} type={type} waves={waves.filter((w) => w.ticketTypeId === type.id)} actions={actions} />
        ))}
        <Card>
          <CardContent className="pt-6">
            <Disclosure summary={t.addType} open={types.length === 0}>
              <SpecForm action={actions.createType} fields={ticketTypeFields()} submitLabel={t.addType} resetOnSuccess />
            </Disclosure>
          </CardContent>
        </Card>
      </section>

      <section aria-labelledby="promos-title" className="space-y-4">
        <h2 id="promos-title" className="font-display text-2xl text-ink">
          {t.promosTitle}
        </h2>
        {promos.length === 0 ? (
          <p className="text-sm text-muted">{t.promosEmpty}</p>
        ) : (
          <ul className="space-y-3">
            {promos.map((p) => (
              <PromoCard key={p.id} promo={p} types={types} now={now} actions={actions} />
            ))}
          </ul>
        )}
        <Card>
          <CardContent className="pt-6">
            <Disclosure summary={t.addPromo}>
              <SpecForm action={actions.createPromo} fields={promoFields(types)} submitLabel={t.addPromo} resetOnSuccess />
            </Disclosure>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
