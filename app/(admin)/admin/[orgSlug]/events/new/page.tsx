import { PageHeader } from "@/components/admin/page-header";
import { EMPTY_EVENT_VALUES, eventFormFields } from "@/components/events/fields";
import { SpecForm } from "@/components/forms/spec-form";
import { Card, CardContent } from "@/components/ui/card";
import { requireOrgRoleBySlug } from "@/lib/auth/guards";
import { getDb } from "@/lib/db/client";
import { listVenues } from "@/lib/events/venues";
import { cs } from "@/lib/i18n/cs";
import { createEventAction } from "../actions";

export default async function NewEventPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { org } = await requireOrgRoleBySlug((await params).orgSlug, ["owner", "staff"]);
  const venues = await listVenues(getDb(), org.id);
  const t = cs.eventUi;

  return (
    <main className="max-w-2xl space-y-6">
      <PageHeader
        title={t.create.title}
        breadcrumbs={[
          { label: cs.admin.nav.events, href: `/admin/${org.slug}/events` },
          { label: t.create.title },
        ]}
      />
      <p className="text-sm text-muted">{t.create.intro}</p>
      <Card>
        <CardContent>
          <SpecForm
            action={createEventAction.bind(null, org.slug)}
            fields={eventFormFields("create", EMPTY_EVENT_VALUES, venues)}
            submitLabel={t.create.submit}
          />
        </CardContent>
      </Card>
    </main>
  );
}
