# Fáze 1 — Stripe Connect onboarding + akce, kategorie, vlny, promo

Kontext: v `main` je fáze 0, UI základ a zákaznické účty (migrace `0000`–`0002`). Pracuj na branchi `phase-1` z aktuálního `main`. Na konci PR do `main` se scénářem pro ruční test. Nic nepushuj do `main`. Celé zadání běží přes `/phase 1`, kroky přes `/flow`.

## Cíl
Owner napojí organizaci na Stripe (Express účet, test mode), připraví akci s kategoriemi, cenovými vlnami a promo kódy a zveřejní ji. Zveřejnění je ve F1 jen stav: storefront, rezervace a checkout přijdou ve fázi 2. **Hotovo když owner napojí Stripe a vytvoří akci** (SPEC §11).

## Výchozí stav (ověřeno v kódu)
- Schéma `events`, `venues`, `ticket_types`, `price_waves`, `promo_codes`, `inventory`, `stripe_events` existuje od F0 (`lib/db/schema/events.ts`, `system.ts`), RLS SELECT politiky jsou v `drizzle/0001_rls.sql`.
- `organizations` má `stripe_account_id` (unique), `stripe_charges_enabled`, `stripe_payouts_enabled`. **Chybí** `details_submitted`, seznam requirements, `disabled_reason` a čas synchronizace.
- `price_waves` nemá `organization_id` ani pořadí. `promo_codes` má unikát `(event_id, upper(code))`. `venues` nemá město.
- `organizations.fee_bps` má default 500 (5 %), DECISIONS 2026-11-27 říká výchozí provize 10 % (viz rozhodnutí R7).
- Balíček `stripe` v projektu není. Env: server `DATABASE_URL`, `DIRECT_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_DRIVER`, `PLATFORM_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`; klient `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_APP_URL`.
- `/admin/[orgSlug]/events` je placeholder. Celé `settings/*` je jen pro ownera (staff → 403). `requireOrgRoleBySlug` pouští i platform admina.
- `guard-first`: výjimek `// public:` je 10 z `MAX_PUBLIC = 10`. `audit-coverage` vyžaduje `recordAudit` v každé funkci, která zapisuje do tabulky.
- `lib/money` má jen `parseCzkToHalere`, `parsePercentToBps`, `formatHalere`, `formatBps`. Zaokrouhlovací funkce zatím neexistuje.

## Rozhodnutí k potvrzení
Bez potvrzení se nezačíná kódovat. Po schválení je scribe zapíše do `docs/DECISIONS.md`.

- **R1 Webhook `account.updated` patří do F1.** Connect endpoint `POST /api/webhooks/stripe/connect`, podpis přes `STRIPE_CONNECT_WEBHOOK_SECRET`, idempotence přes `stripe_events`, `MAX_PUBLIC` 10 → 11. Handler payloadu nevěří: stav účtu znovu načte přes `accounts.retrieve`, takže nevadí pořadí ani duplicita událostí. Ostatní typy událostí vrátí 200 bez zápisu (zpracování přijde ve F2). Záloha: tlačítko „Obnovit stav" a synchronizace při návratu z onboardingu. *Doporučuji.* Zavrženo: jen ruční obnovení (owner by neviděl, že Stripe účet později omezil).
- **R2 Zakládání účtu.** `accounts.create({ type: "express", country: "CZ", capabilities: card_payments + transfers, settings.payouts.schedule.interval: "manual", metadata.organization_id })` s idempotency key `connect-account:{orgId}`, potom `UPDATE organizations SET stripe_account_id = $1 WHERE id = $2 AND stripe_account_id IS NULL`. Smí owner a platform admin, staff stav nevidí (Nastavení je ownerovo). Country pevně CZ, zahraniční partneři až podle potřeby. *Doporučuji.*
- **R3 Plakát akce = upload do Supabase Storage ve F1.** Veřejný bucket `event-covers`, cesta `{organizationId}/{eventId}/{uuid}.{ext}`, jen JPEG, PNG a WebP do 5 MB, typ podle magic bytes, upload server action přes service role. Bez editoru ořezu: náhled 4:5 přes `object-cover`, ořez se odkládá. *Doporučuji* (storefront ve F2 plakát potřebuje). Zavrženo: textové URL (nefunguje pro pořadatele), odklad do F2 (akci by nešlo dokončit).
- **R4 Cenové vlny se řadí podle pořadí, okna se smí překrývat.** Nový sloupec `price_waves.sort`. Aktivní vlna = první podle `(sort, starts_at, id)`, pro kterou platí `starts_at ≤ now`, `ends_at` je null nebo `now < ends_at` a zároveň `capacity` je null nebo `sold_count + reserved_count < capacity`. Tím jde zadat „do data **nebo** do X ks, co nastane dřív" (SPEC §6). Výběr je čistá funkce `selectActiveWave` ve F1, F2 ji použije při rezervaci. Po prvním prodeji nebo rezervaci se nemění cena ani `starts_at`, kapacita nesmí klesnout pod prodané a vlnu nejde smazat. *Doporučuji.* Zavrženo: zákaz překryvu dat (nejde tak vyjádřit „do X ks, pak další vlna").
- **R5 Promo sleva.** `percent` se počítá **za kus** (`applyBps`, zaokrouhlení half-up na haléř). `fixed` platí **jednou za objednávku**, je omezená součtem způsobilých řádků a rozpočítá se na kusy metodou největšího zbytku, takže součet sedí na haléř (připraveno pro doklady ve F3 a částečný refund). Kód se ukládá velkými písmeny, formát `^[A-Z0-9_-]{3,32}$`. Ve F1 jen definice a čistá funkce, použití až F2. *Doporučuji.*
- **R6 Zveřejnění vyžaduje rámcovou smlouvu a DPA (legal §7 „Admin pořadatele").** Nová tabulka `contract_acceptances` (org, user, dokument `framework|dpa`, verze = štítek + sha256 textu, čas). Owner přijme smlouvy v `settings/contracts`. Bez přijetí jde akce uložit jako koncept, ne zveřejnit. Při zveřejnění se navíc povinně potvrzuje sazba DPH a fakturační údaje (zápis do audit diff). *Doporučuji.*
- **R7 Výchozí `fee_bps` 500 → 1000** v migraci 0003 (podle DECISIONS „výchozí 10 %"). Existující organizace se nemění, platform admin je upraví ručně. *Doporučuji* (money-auditor potvrdí).

## Úkoly

1. **Migrace 0003 + schéma** — T4 (money-auditor + security-auditor)
   - `organizations`: `stripe_details_submitted bool not null default false`, `stripe_requirements_due text[] not null default '{}'`, `stripe_disabled_reason text`, `stripe_synced_at timestamptz`. `fee_bps` default 1000 (R7).
   - `events`: `published_at timestamptz`, `published_by uuid → users (set null)`. `venues`: `city text`. `price_waves`: `sort int not null default 0` + index `(ticket_type_id, sort)`. `stripe_events`: `account_id text` (null = platformní událost).
   - Nová tabulka `contract_acceptances` (R6): `enableRLS`, SELECT pro owner/staff org + platform admin, explicitní `GRANT SELECT … TO authenticated`, žádné UPDATE/DELETE pro aplikaci (append-only). Pokud vznikne SQL funkce: explicitní `GRANT EXECUTE` (globální REVOKE z F0).
   - Akceptace: `pnpm db:generate` + ručně doplněná RLS část, `test/db/migrations.test.ts` projde na PGlite, `rls.test.ts`: anon 0 řádků, člen org A nevidí `contract_acceptances` org B, door nevidí nic.

2. **lib/money: bps a promo** — T4 (money-auditor)
   - `applyBps(amount: number, bps: number): number` (half-up, jen integer aritmetika, assert na `Number.isSafeInteger` mezivýsledku), `computePromoDiscount(promo, lines) → { perLine: { ticketTypeId, unitDiscount[], lineDiscount }[], total }` podle R5. Žádné zaokrouhlení mimo `lib/money`.
   - Akceptace: testy hranic (0, 1 haléř, 100 %, fixed > subtotal), property test (náhodné vstupy): součet řádků = `total`, `0 ≤ total ≤ způsobilý subtotal`, sleva kusu ≤ cena kusu, kategorie mimo `ticket_type_ids` mají slevu 0.

3. **Stripe základ + env** — T4 (security-auditor)
   - Závislost `stripe` s pevnou `apiVersion`. `lib/payments/stripe.ts` (`server-only`): rozhraní `StripeGateway { createExpressAccount, createAccountLink, retrieveAccount, constructEvent }`, produkční implementace a `createFakeStripeGateway()` pro testy. Žádné volání sítě v CI.
   - Env (server): `STRIPE_SECRET_KEY` (jen `sk_test_` / `rk_test_`, live klíč validace odmítne až do F7, SPEC §12), `STRIPE_CONNECT_WEBHOOK_SECRET` (`whsec_`). Názvy do `.env.example` a README. `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` se ve F1 **nepřidává** (Payment Element je F2). Return a refresh URL se skládají z `NEXT_PUBLIC_APP_URL`, nikdy z hlavičky `Host`.
   - Akceptace: `env-contract`, `no-secret-logging` zelené, test, že `sk_live_` neprojde validací.

4. **Connect onboarding** — T4 (oba auditoři)
   - `lib/payments/connect.ts`: `ensureConnectedAccount(db, gw, orgId, actorId)` (R2, idempotentní, audit `stripe.account_create`), `createOnboardingLink(gw, org)` (`type: account_onboarding`), `syncAccountStatus(db, gw, orgId, actorId | null)` (charges/payouts/details_submitted/requirements.currently_due/disabled_reason, audit jen při změně) a čistá `accountUiState(org) → none | incomplete | pending | active | restricted`.
   - `app/(admin)/admin/[orgSlug]/settings/payments/page.tsx` (guard `["owner"]`): karta Stripe se stavem, seznamem chybějících údajů a jedním primárním tlačítkem („Napojit Stripe" / „Pokračovat v ověření" / „Otevřít Stripe"). Akce `startOnboardingAction`, `refreshStripeStatusAction`. Refresh URL = `settings/payments/refresh/route.ts` (GET, guard owner, nový Account Link, 303). Návrat `?stripe=return` spustí `syncAccountStatus`. Položka „Platby" v `SettingsNav`, texty v `cs.ts`.
   - Akceptace: fake gateway — dvě souběžná volání `ensureConnectedAccount` → 1 `stripe_account_id`, gateway dostane stejný idempotency key; staff → 403, ne-člen → 404; v `organizations` se neukládá nic z requirements kromě kódů polí.

5. **Webhook `account.updated`** — T4 (oba auditoři)
   - `app/api/webhooks/stripe/connect/route.ts`: `// public: podpis Stripe webhooku`, `await req.text()`, `constructEvent`; špatný podpis → 400 bez detailu. Ve **stejné tx**: `INSERT stripe_events … ON CONFLICT DO NOTHING RETURNING`, když nic → 200. `account.updated`: org podle `stripe_account_id = event.account`, `syncAccountStatus` (R1), neznámý účet → 200 + `processed_at`. Chyba → rollback → 500 → Stripe zopakuje.
   - `lib/payments/stripe-events.ts` (zápis do `stripe_events`) přidat do `EXEMPT` v `audit-coverage` s důvodem. `MAX_PUBLIC = 11` v `guard-first`.
   - Akceptace: testy s payloadem podepsaným přes `stripe.webhooks.generateTestHeaderString`: platný → stav org změněn, stejné `event.id` 2× → 1 zpracování, špatný podpis / chybějící hlavička → 400 a nic nezapsáno, výjimka v handleru → žádný řádek v `stripe_events`.

6. **Validace a čas** — T4 (money-auditor)
   - `lib/validation/events.ts`, `ticket-types.ts`, `price-waves.ts`, `promo-codes.ts` (Zod). Ceny a procenta jako text přes `parseCzkToHalere` / `parsePercentToBps`. Cena vlny 15–100 000 Kč (minimum Stripe pro CZK), kapacita 1–1 000 000, `max_per_order` 1–50, DPH 0–100 % (předvyplněno 12 %), `transfer_cutoff_hours` 0–168, fixed sleva max 100 000 Kč.
   - `lib/time/prague.ts`: `parsePragueLocal("YYYY-MM-DDTHH:mm") → Date` a zpětný formát pro `datetime-local`. Pravidla: `doors_at ≤ starts_at < ends_at`, vlna `starts_at < ends_at`.
   - Akceptace: testy přechodů letního a zimního času (březen, říjen), neplatné vstupy → chyba pole česky.

7. **Akce (koncept, údaje, místo)** — T4 (security-auditor, kvůli `total_capacity` i money-auditor)
   - `lib/events/*`: `createDraftEvent`, `updateEvent`, `deleteDraftEvent` (jen `draft` bez kategorií s prodejem), `listEvents(orgId, tab)`, `getEvent(orgId, id)`; místa `listVenues` / `upsertVenue` (výběr existujícího místa nebo nové inline). Slug z názvu, unikátní v org (konflikt → `-2`, `-3`), po zveřejnění neměnný, kontrola proti `RESERVED_SLUGS` není potřeba (slug akce je až druhý segment).
   - Každá mutace: guard `requireOrgRoleBySlug(slug, ["owner","staff"])`, Zod, `organization_id` z guardu, audit ve stejné tx. `fee_override_bps` jen přes samostatnou `setEventFeeOverrideAction` s `requirePlatformAdmin()`; běžná akce pole ignoruje.
   - Snížení `events.total_capacity` pod součet kapacit kategorií se odmítne (zámek řádku akce `FOR UPDATE`, viz krok 8).
   - Akceptace: testy izolace (ID akce cizí org → notFound), staff smí, door ne, audit 1 řádek na mutaci.

8. **Kategorie a inventory** — T4 (money-auditor)
   - `lib/inventory/capacity.ts`: `createTicketType(tx, …)`: `SELECT … FROM events WHERE id AND organization_id FOR UPDATE`, kontrola `SUM(ticket_types.total_capacity) + n ≤ events.total_capacity` v SQL, INSERT `ticket_types` + INSERT `inventory(capacity = n)` ve stejné tx. `setTicketTypeCapacity`: `UPDATE inventory SET capacity = $n WHERE ticket_type_id = $id AND sold + reserved <= $n RETURNING` a ve stejné tx `ticket_types.total_capacity = $n`, 0 řádků → „Kapacitu nejde snížit pod prodané a rezervované (X)". `deleteTicketType`: jen když `sold = 0 AND reserved = 0` a neexistují `order_items` (jeden DELETE s podmínkami) + `array_remove` z `promo_codes.ticket_type_ids` ve stejné tx. Změna DPH po prvním prodeji/rezervaci zakázaná. Pořadí `sort`.
   - Akceptace (PGlite): `inventory.capacity = ticket_types.total_capacity` po každé operaci; 20 souběžných `createTicketType` na akci s kapacitou 100 po 10 → přesně 10 úspěšných; snížení kapacity pod `sold + reserved` → odmítnuto, data beze změny; smazání kategorie s rezervací → odmítnuto.

9. **Cenové vlny** — T4 (money-auditor)
   - `lib/pricing/waves.ts`: `createWave`, `updateWave`, `deleteWave`, `reorderWaves` podle R4. Všechny dotazy přes JOIN na `ticket_types.organization_id` (vlna nemá vlastní `organization_id`). Omezení po prodeji jako atomický `UPDATE … WHERE sold_count = 0 AND reserved_count = 0`. Kapacita vlny ≤ kapacita kategorie. `selectActiveWave(waves, now)` jako čistá funkce.
   - Akceptace: tabulkové testy `selectActiveWave` (datum vs. vyprodání, co nastane dřív, mezera mezi vlnami → žádná aktivní, shodné `sort`); změna ceny vlny s `reserved_count > 0` → odmítnuto; vlna cizí org → notFound.

10. **Promo kódy** — T4 (money-auditor)
    - `lib/promo/*`: `createPromo`, `updatePromo`, `deletePromo` (jen při `used_count = 0`, jinak jen ukončit `valid_to`), normalizace kódu podle R5, `ticket_type_ids` ověřené v tx, že patří ke stejné akci. Snížení `max_uses` pod `used_count` → odmítnuto atomicky.
    - Akceptace: `abc` a `ABC` ve stejné akci → druhý odmítnut s větou, ve dvou akcích povoleno; kategorie z jiné akce → odmítnuto.

11. **Smlouvy pořadatele** — T4 (security-auditor)
    - `settings/contracts` (owner): zobrazení `docs/legal/02_SMLOUVA_PORADATEL.md` a `03_SMLOUVA_ZPRACOVANI_OU.md` (rozšířit whitelist `lib/legal/load.ts` jen pro admin, ne veřejné cesty), nepředvyplněný checkbox, `acceptContractsAction` zapíše 2 řádky `contract_acceptances` + audit. Nová verze textu (jiný hash) → stav „Je potřeba přijmout novou verzi".
    - Akceptace: test, že přijetí ukládá verzi, uživatele a čas; staff nemůže přijmout.

12. **Zveřejnění a stavy akce** — T4 (oba auditoři)
    - `lib/events/publish.ts`: čistá `publishChecklist(event, org, ticketTypes, waves, acceptances) → { key, href }[]`: org `stripe_charges_enabled`, platné smlouvy (R6), vyplněné fakturační údaje org (legal_name, IČO, adresa, `invoice_prefix`), ≥ 1 kategorie s ≥ 1 vlnou, `ends_at` vyplněno, `starts_at` v budoucnu, součet kapacit ≤ `total_capacity`, plakát. `publishEventAction`: guard owner/staff, potvrzení DPH + fakturačních údajů, `UPDATE events SET status = 'published', published_at, published_by WHERE id AND organization_id AND status = 'draft'`, checklist se vyhodnotí znovu v tx (ne podle klienta). `unpublishEventAction` (zpět na `draft`) jen když `sold + reserved = 0` pro všechny kategorie. `cancelled`, `ended`, `sold_out` ve F1 nejsou.
    - Akceptace: každá položka checklistu má test „chybí → zveřejnění odmítnuto"; souběžné dvojí zveřejnění → 1 audit řádek.

13. **Upload plakátu** — T4 (security-auditor)
    - `lib/storage/event-cover.ts` podle R3, kontrola magic bytes, staré soubory akce se při výměně smažou, do `events.cover_image` jde jen cesta (URL se skládá při renderu). Akce s guardem owner/staff a ověřením, že akce patří org.
    - Akceptace: SVG, HTML přejmenované na `.jpg` a soubor > 5 MB → odmítnuto; cesta vždy začíná `organizationId` z guardu.

14. **UI administrace** — T3 (critic; `docs/DESIGN.md`, `docs/UX.md`, `ADMIN_PORADATEL.md` §3)
    - `events` (záložky Aktivní / Koncepty / Proběhlé, prodáno z kapacity, stav `EventStatusBadge`, prázdný stav s „Vytvořit akci"), `events/new` (krok Základ → uloží koncept → přesměruje do detailu), `events/[eventId]` se záložkami **Údaje**, **Vstupenky** (kategorie + vlny + promo + souhrn kapacity a max. tržby přes `lib/money`), **Nastavení** (jména, 18+, převody + uzávěrka, fee override jen platform admin), **Kontrola** (checklist s odkazy, Zveřejnit / Vrátit do konceptu, po zveřejnění veřejný odkaz `/{org}/{akce}` s textem „Stránka akce bude dostupná ve fázi 2"). Ostatní záložky detailu = EmptyState „Přijde ve fázi X".
    - Přehled `/admin/{org}`: checklist pořadatele (Fakturační údaje, Napojit Stripe, Smlouvy, První akce) podle UX „Flow: pořadatel".
    - Akceptace: žádné barvy mimo tokeny (`design-tokens` test), dotykové cíle ≥ 44 px, screenshoty 390 + 1440 px pro seznam, detail Vstupenky, Kontrola a kartu Stripe.

15. **Seed** — T2
    - Ukázková akce v seedu doplní `sort` vlny a `venues.city`, zůstává `draft`; seed nezakládá Stripe účet. `seed.test.ts` zelený.

16. **Testy, e2e, scénář** — tester
    - E2E `e2e/event-create.spec.ts` (jen localhost + testovací Supabase jako v F0): owner (org s `stripe_charges_enabled = true` nastaveným fixturou v DB, Stripe se v e2e nevolá) vytvoří akci, kategorii, 2 vlny, promo kód, přijme smlouvy a zveřejní. Napojení Stripe ověří člověk ručně v preview.
    - `docs/phases/PHASE_1_TEST.md`: scénář pro člověka včetně onboardingu Stripe v test mode (testovací údaje Stripe) a kontroly stavu po webhooku.

17. **Review a PR** — critic, money-auditor, security-auditor (kroky 1–13), pr-reviewer, PR do `main`.

## Invarianty (ověřují testy)
- `inventory` je jediný zdroj pravdy o kapacitě; vzniká ve stejné tx jako `ticket_types`, `capacity` se mění jen atomickým `UPDATE … WHERE sold + reserved <= $n`.
- Součet kapacit kategorií ≤ `events.total_capacity` (zámek řádku akce). Kapacita vlny ≤ kapacita kategorie.
- Cena a `starts_at` vlny se po prvním prodeji nebo rezervaci nezmění. Všechny částky integer haléře, procenta integer bps, zaokrouhlení jen v `lib/money`.
- Organizace má nejvýš jeden Stripe účet, souběžné založení nevytvoří druhý. Live klíč Stripe neprojde validací env.
- Webhook: bez platného podpisu nic nezapíše; stejné `event.id` se zpracuje jednou; stav účtu vždy z `accounts.retrieve`, ne z payloadu.
- Zveřejnit jde jen akci, jejíž checklist je splněný v době zápisu (vyhodnocuje server v tx).
- Každá mutace: první řádek guard, druhý Zod, `organization_id` z guardu, 1 audit řádek ve stejné tx. Fee override mění jen platform admin.

## Právní checklist (`docs/legal/00_PRAVNI_RAMEC.md` §7) pro F1
- [ ] Před první akcí elektronické přijetí rámcové smlouvy a DPA (verze, čas, uživatel) — krok 11, podmínka zveřejnění (R6)
- [ ] Stripe onboarding obsahuje souhlas se Stripe Connected Account Agreement — Express onboarding ho sbírá na straně Stripe; na kartě Stripe navíc věta s odkazem na Stripe Connected Account Agreement
- [ ] Pořadatel u akce potvrzuje sazbu DPH a správnost fakturačních údajů — krok 12
- Body stránky akce a checkoutu (pořadatel, 18+ text, konečné ceny) jsou F2; ve F1 se jen ukládají data, ze kterých F2 bloky poskládá.

## Definition of Done
- [ ] `pnpm lint && pnpm typecheck && pnpm test` zelené, e2e `event-create.spec.ts` lokálně proti testovací Supabase
- [ ] Owner v preview napojí Stripe v test mode, stav „Aktivní" se ukáže po webhooku i po „Obnovit stav"
- [ ] Owner vytvoří akci s kategorií, vlnou a promo kódem a zveřejní ji; staff totéž bez přístupu ke Stripe a smlouvám
- [ ] money-auditor a security-auditor APPROVE pro kroky 1–13, `pr-reviewer` APPROVE
- [ ] `docs/DECISIONS.md` (R1–R7 + odchylky), `flow-state.md` checkpoint „fáze 1 hotová, další: fáze 2"
- [ ] PR obsahuje `PHASE_1_TEST.md` a screenshoty z kroku 14

## Mimo fázi (zapsat do „Odloženo")
- [F2] storefront, stránka akce `/{org}/{akce}`, katalog, rezervace, checkout, Payment Element a `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, výpočet `application_fee`, ostatní webhooky (`payment_intent.*`, `charge.refunded`), použití promo kódu a `used_count`, objednávka za 0 Kč (100% sleva, volné vstupenky)
- [F2] stavy `sold_out` a automatické přepnutí vlny při rezervaci (funkce `selectActiveWave` je připravená)
- [F3] doklady, číselné řady, e-maily ke vstupenkám
- [F6] payouty, `payout.*` webhooky, vyúčtování, zrušení akce (`cancelled`) s refundy, `ended`
- [po F1] editor ořezu plakátu, line-up s fotkami, duplikace akce, naplánované zveřejnění, editor popisu (F1 = prostý text)
- [po F1] Stripe účet pro jinou zemi než CZ

## Co potřebuji od člověka
1. **Stripe účet v test mode se zapnutým Connect**: Settings → Connect → Express, vyplněný platform profile (provozovatel, typ platformy „marketplace", země CZ), branding Express onboardingu (název Livedrop, logo, barva). Do založení s.r.o. stačí test mode.
2. **Proměnné ve Vercelu (Production + Preview) a v `.env.local`**: `STRIPE_SECRET_KEY` (testovací secret key, `sk_test_…`), `STRIPE_CONNECT_WEBHOOK_SECRET` (podpisový klíč endpointu z bodu 3). Hodnoty agentům neposílej.
3. **Connect webhook endpoint** v Stripe Dashboard (Developers → Webhooks → Add endpoint → „Events on Connected accounts"): URL `https://livedrop.cz/api/webhooks/stripe/connect`, událost `account.updated`. Preview sdílí DB s produkcí, proto webhook jen na produkci; preview stav načte tlačítkem „Obnovit stav".
4. **Supabase Storage**: veřejný bucket `event-covers` (limit 5 MB, MIME `image/jpeg, image/png, image/webp`), pokud schválíš R3.
5. **Migrace 0003 na produkci**: proběhne v build příkazu produkce (DECISIONS 2026-12-02); před merge zkontroluj, že preview nespouští migrace.
6. Potvrzení rozhodnutí R1–R7.
