import { SpecForm, type SpecFormAction } from "@/components/forms/spec-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { Venue } from "@/lib/events/venues";
import { cs } from "@/lib/i18n/cs";
import { eventFormFields, feeOverrideFields, type EventFormValues } from "./fields";

export type SettingsTabActions = {
  update: SpecFormAction;
  /** Jen platform admin; jinak `undefined` a karta provize se nezobrazí. */
  setFeeOverride?: SpecFormAction;
};

const t = cs.eventUi;

export function SettingsTab({
  values,
  venues,
  feeOverrideBps,
  actions,
}: {
  values: EventFormValues;
  venues: readonly Venue[];
  feeOverrideBps: number | null;
  actions: SettingsTabActions;
}) {
  return (
    <div className="max-w-2xl space-y-6">
      <Card>
        <CardContent>
          <SpecForm action={actions.update} fields={eventFormFields("settings", values, venues)} submitLabel={t.save} />
        </CardContent>
      </Card>
      {actions.setFeeOverride ? (
        <Card>
          <CardHeader>
            <h2 className="font-display text-xl text-ink">{t.settings.feeTitle}</h2>
          </CardHeader>
          <CardContent>
            <SpecForm
              action={actions.setFeeOverride}
              fields={feeOverrideFields(feeOverrideBps)}
              submitLabel={t.settings.feeSubmit}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
