CREATE TYPE "public"."contract_document" AS ENUM('framework', 'dpa');--> statement-breakpoint
CREATE TABLE "contract_acceptances" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"document" "contract_document" NOT NULL,
	"version_label" text NOT NULL,
	"text_sha256" text NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "contract_acceptances_sha256_hex" CHECK ("contract_acceptances"."text_sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "contract_acceptances_version_label_nonempty" CHECK (length("contract_acceptances"."version_label") > 0)
);
--> statement-breakpoint
ALTER TABLE "contract_acceptances" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "organizations" ALTER COLUMN "fee_bps" SET DEFAULT 1000;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "stripe_details_submitted" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "stripe_requirements_due" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "stripe_disabled_reason" text;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "stripe_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "published_by" uuid;--> statement-breakpoint
ALTER TABLE "price_waves" ADD COLUMN "sort" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "venues" ADD COLUMN "city" text;--> statement-breakpoint
ALTER TABLE "stripe_events" ADD COLUMN "account_id" text;--> statement-breakpoint
ALTER TABLE "contract_acceptances" ADD CONSTRAINT "contract_acceptances_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contract_acceptances" ADD CONSTRAINT "contract_acceptances_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contract_acceptances_org_document_idx" ON "contract_acceptances" USING btree ("organization_id","document","accepted_at");--> statement-breakpoint
CREATE INDEX "contract_acceptances_user_id_idx" ON "contract_acceptances" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_published_by_idx" ON "events" USING btree ("published_by");--> statement-breakpoint
CREATE INDEX "price_waves_ticket_type_id_sort_idx" ON "price_waves" USING btree ("ticket_type_id","sort");--> statement-breakpoint
ALTER TABLE "price_waves" ADD CONSTRAINT "price_waves_price_range" CHECK ("price_waves"."price" BETWEEN 1500 AND 10000000);--> statement-breakpoint
ALTER TABLE "promo_codes" ADD CONSTRAINT "promo_codes_fixed_max" CHECK ("promo_codes"."type" <> 'fixed' OR "promo_codes"."value" <= 10000000);--> statement-breakpoint
-- contract_acceptances (PHASE_1 R6): append-only evidence přijetí smluv. Zápis jen server (Drizzle, vlastník tabulky).
-- authenticated: jen SELECT pro owner/staff organizace a platform admina; door ani anon nic. Žádné INSERT/UPDATE/DELETE.
REVOKE ALL ON public.contract_acceptances FROM anon, authenticated;
--> statement-breakpoint
CREATE POLICY "contract_acceptances_select" ON public.contract_acceptances FOR SELECT TO authenticated
USING (app.is_platform_admin() OR app.is_org_member(contract_acceptances.organization_id, ARRAY['owner','staff']::public.org_role[]));
--> statement-breakpoint
GRANT SELECT ON public.contract_acceptances TO authenticated;
