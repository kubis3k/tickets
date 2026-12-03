import { SpecForm, type SpecFormAction } from "@/components/forms/spec-form";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import type { Venue } from "@/lib/events/venues";
import { cs } from "@/lib/i18n/cs";
import {
  coverFields,
  eventFormFields,
  venueFields,
  type EventFormValues,
} from "./fields";

export type DetailsTabActions = {
  update: SpecFormAction;
  uploadCover: SpecFormAction;
  createVenue: SpecFormAction;
};

const t = cs.eventUi;

export function DetailsTab({
  values,
  venues,
  coverUrl,
  actions,
}: {
  values: EventFormValues;
  venues: readonly Venue[];
  /** Veřejná URL plakátu složená při renderu (do DB jde jen cesta). */
  coverUrl: string | null;
  actions: DetailsTabActions;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-6">
        <Card>
          <CardContent>
            <SpecForm action={actions.update} fields={eventFormFields("details", values, venues)} submitLabel={t.save} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <h2 className="font-display text-xl text-ink">{t.fields.venueNew}</h2>
          </CardHeader>
          <CardContent>
            <SpecForm
              action={actions.createVenue}
              fields={venueFields({ name: "", address: "", city: "", capacity: "" }, "")}
              submitLabel={t.save}
              submitVariant="secondary"
              resetOnSuccess
            />
          </CardContent>
        </Card>
      </div>
      <Card className="h-fit">
        <CardHeader>
          <h2 className="font-display text-xl text-ink">{t.cover.title}</h2>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="relative aspect-[4/5] w-full overflow-hidden rounded-poster bg-canvas">
            {coverUrl ? (
              // Plakát je z veřejného bucketu Supabase Storage; next/image by potřeboval remotePatterns.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={coverUrl} alt={t.cover.alt} className="size-full object-cover" />
            ) : (
              <p className="flex size-full items-center justify-center px-6 text-center text-sm text-muted">{t.cover.none}</p>
            )}
          </div>
          <SpecForm action={actions.uploadCover} fields={coverFields()} submitLabel={t.cover.submit} resetOnSuccess />
        </CardContent>
      </Card>
    </div>
  );
}
