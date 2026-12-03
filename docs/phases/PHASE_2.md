# Fáze 2 — Storefront + rezervace + checkout + webhooky

Kontext: v `main` je fáze 1 (Stripe Connect onboarding, akce, kategorie, vlny, promo, migrace `0000`–`0003`, nasazeno na livedrop.cz). Pracuj na branchi `phase-2` z aktuálního `main`. Na konci PR do `main` se scénářem pro ruční test. Nic nepushuj do `main`. Celé zadání běží přes `/phase 2`, kroky přes `/flow`.

## Cíl
Zákazník najde akci v katalogu nebo na profilu pořadatele, vybere vstupenky, rezervuje je na 10 minut, vyplní údaje a zaplatí přes Payment Element (Stripe test mode, direct charge na účet pořadatele s `application_fee_amount`). Po platbě vznikne zaplacená objednávka se vstupenkami. QR, PDF, e-maily se vstupenkami a doklady jsou F3. **Hotovo když projde testovací nákup a kapacita sedí pod zátěží** (SPEC §11).

## Výchozí stav (ověřeno v kódu)
- Schéma objednávek existuje od F0, ale chybí sloupce pro F2:
  - `reservations` (`lib/db/schema/events.ts:221-241`): má `session_id`, `items jsonb`, `promo_code_id`, `expires_at`, `status`. Nemá částky. `ReservationItem` (`events.ts:215`) nemá cenu kusu.
  - `orders` (`lib/db/schema/orders.ts:20-87`): má částky s CHECK `total = subtotal - discount`, `application_fee ≤ total`, `utm`, `fbp`, `fbc`, `client_ip`, `user_agent`, `company_ico/dic`, `age_confirmed_at`, `stripe_session_id`, `stripe_payment_intent` (unique). **Chybí** snapshot poplatku (`fee_bps`, `fee_fixed`), verze VOP a zásad, souhlas s marketingem, přístupový token, název a adresa firmy, jména držitelů. `reservation_id` má jen index (`orders.ts:67`), ne unikát.
  - `order_items` (`orders.ts:89-118`): `unit_price`, `qty`, `discount_amount`, `vat_rate_bps`, `price_wave_id`. Nemá poplatek řádku.
  - `tickets` (`orders.ts:120-173`): `code` unique, min. 16 znaků (`:164`), `holder_name`, složené FK na akci a org.
  - `price_waves.price` má CHECK 1 500–10 000 000 hal. (`events.ts:140`), vstupenka zdarma tedy nejde. `reserved_count` existuje (`events.ts:130`).
  - `organizations.fee_bps` (default 1000) a `fee_fixed` (haléře **za vstupenku**, `lib/i18n/cs.ts:424`) v `identity.ts:57-58`. Org nemá kontaktní e-mail ani telefon (blok „Pořadatel" je potřebuje). Branding: jen `logo_url`, `primary_color` (`identity.ts:61-62`).
  - Enumy (`enums.ts:12-25`): rezervace `active|converted|expired|released`, objednávka `pending|paid|expired|cancelled|refunded|partially_refunded`, akce má `sold_out`.
  - `jobs` (outbox, `system.ts:38`) existuje, nic ho nezpracovává. `auth_throttle` (`system.ts:64`) a `lib/auth/throttle.ts` (`hit`, `hitAll`, `clientIp`, `THROTTLE`) existují.
- RLS: `orders`, `order_items`, `reservations` mají SELECT jen pro owner/staff a platform admina (`drizzle/0001_rls.sql:97,121,127`). Storefront čte přes Drizzle na serveru.
- Hotové čisté funkce: `selectActiveWave(waves, now)` (`lib/pricing/waves.ts:33`), `applyBps` half-up (`lib/money/bps.ts:48`), `computePromoDiscount` vrací slevu po kusech (`lib/money/promo.ts:56`). Promo řádky smí mít stejnou kategorii vícekrát.
- Zámky v F1: `unpublishEvent` zamyká `events FOR UPDATE` → `inventory FOR UPDATE` (`lib/events/publish.ts:231-243`). Kontrakt pro F2 (DECISIONS 2026-12-03): organizations → events → inventory/price_waves.
- Stripe: `stripe@23.2.0`, `STRIPE_API_VERSION` (`lib/payments/stripe.ts:12`), rozhraní `StripeGateway` + fake (`stripe.ts:57`, `:182`) umí jen účty a webhook podpis. Webhook `app/api/webhooks/stripe/connect/route.ts` zpracuje jen `account.updated`, ostatní typy vrací 200 bez zápisu (`lib/payments/stripe-events.ts:16,46`).
- Storefront: jen homepage s `EventsEmpty` (`app/(storefront)/page.tsx:3`), právní stránky a `/ucet/*`. Cesty `/[orgSlug]`, `/[orgSlug]/[eventSlug]`, `/checkout/*`, `/objednavka/*` neexistují. `RESERVED_SLUGS` je v `lib/validation/org.ts:10`.
- Verze VOP a zásad: `CUSTOMER_TERMS_VERSION` (`lib/customers/terms.ts:6`), shodu s `docs/legal` hlídá `terms.test.ts`.
- Testy: `guard-first` `MAX_PUBLIC = 11` (`test/static/guard-first.test.ts:20`), guardy = exporty `lib/auth/guards.ts` (`:232`) + snapshot seznamu (`:270-280`). `audit-coverage` má `EXEMPT` (`test/static/audit-coverage.test.ts:15`). DB testy na PGlite (`test/db/pglite.ts`, auth stub `test/sql/auth-stub.sql`); PGlite serializuje transakce, souběh neověří.
- CI (`.github/workflows/ci.yml`) spouští lint, typecheck, `drizzle-kit check`, test. Žádný Postgres service. `vercel.json` ani cron neexistuje.

## Rozhodnutí k potvrzení
Bez potvrzení se nezačíná kódovat. Po schválení je scribe zapíše do `docs/DECISIONS.md`.

- **R1 Payment Element a PaymentIntent místo Stripe Checkout Session (odchylka od SPEC §3, §6).** Stripe.js s `stripeAccount` pořadatele, Payment Element v režimu „deferred intent" (`mode: payment`, částka z rezervace). PaymentIntent vzniká až při odeslání pokladny, na connected accountu: `amount = total`, `currency: czk`, `application_fee_amount` (vynechá se při 0), `automatic_payment_methods`, `metadata { order_id, reservation_id, event_id, organization_id }`, idempotency key `pi:{orderId}`. Místo `checkout.session.completed` se zpracuje `payment_intent.succeeded`. Místo `checkout.sessions.expire` se při expiraci volá `paymentIntents.cancel`. `orders.stripe_session_id` zůstává nepoužitý. Apple Pay u direct charges vyžaduje registraci domény na každém connected accountu: `paymentMethodDomains.create` při synchronizaci aktivního účtu. *Doporučuji* (DECISIONS 2026-11-27, nákup bez přesměrování v IG prohlížeči). Zavrženo: Checkout Session (přesměrování mimo stránku, 30min minimum expirace).
- **R2 Životní cyklus objednávky.** Odeslání pokladny vytvoří objednávku `pending` (údaje, souhlasy, snapshot částek a poplatku, PaymentIntent). Vstupenky ani `sold` se tím nemění. Potvrzení platby je **jedna transakce**: `orders.status pending → paid` + `reservations active → converted` + `inventory reserved → sold` + `price_waves reserved_count → sold_count` + INSERT `tickets`. To je výklad pravidla CLAUDE.md §2 „objednávka, vstupenky a přesun v jedné transakci" (zapíše se do DECISIONS). *Doporučuji* (poplatek je zafixovaný na objednávce, F5 potřebuje e-mail z pokladny pro opuštěný košík). Zavrženo: objednávka až ve webhooku (údaje by musely ležet na rezervaci, stránka objednávky by neměla řádek).
- **R3 Platbu potvrzují dvě cesty, obě idempotentní.** (a) Webhook `payment_intent.succeeded`. (b) Reconcile: stránka `/objednavka/{id}` a její dotaz na stav načtou PaymentIntent přes `paymentIntents.retrieve` a zavolají stejné `fulfillOrder`. Reconcile nejvýš jednou za 10 s na objednávku (atomický `UPDATE orders SET payment_checked_at … WHERE payment_checked_at < now() - 10 s RETURNING`). Stav platby se vždy bere z `retrieve`, ne z payloadu (jako F1 R1). Kontroluje se `status = succeeded`, `amount = orders.total`, `currency = czk`, `application_fee_amount = orders.application_fee` a účet = `organizations.stripe_account_id`. *Doporučuji* (webhook je jen na produkci, preview sdílí DB a bez reconcile by testovací nákup v preview nikdy nedoběhl). Zavrženo: jen webhook.
- **R4 Rezervace.** Kategorie po kategoriích: `UPDATE inventory SET reserved = reserved + n WHERE ticket_type_id = $id AND sold + reserved + n <= capacity RETURNING`. Vlna se vybere v SQL podle R4 z F1 a čítá se stejně atomicky (`UPDATE price_waves SET reserved_count = reserved_count + k WHERE id AND (capacity IS NULL OR sold_count + reserved_count + k <= capacity)`). Když aktivní vlně zbývá méně kusů než n, zbytek jde do další vlny (řádek rezervace = kategorie × vlna, cena kusu se zafixuje do `items`). Nedostupnost jakékoli části = rollback celé rezervace a odpověď „vyprodáno" pro danou kategorii. Promo: `UPDATE promo_codes SET used_count = used_count + 1 WHERE id AND platnost AND (max_uses IS NULL OR used_count < max_uses)` v téže tx; při expiraci se vrací. Částky (`subtotal`, `discount`, `total`) se spočítají jednou při rezervaci. *Doporučuji* (levnější kusy se doprodají, nikdo nečeká na zbytek vlny). Zavrženo: celé množství z jedné vlny (poslední kusy vlny by visely), promo `used_count` až při platbě (souběh by přečerpal `max_uses`).
- **R5 Pořadí zámků (rozšíření kontraktu F1).** `orders` → `reservations` (vlastní řádky, vždy atomický přechod stavu jako první) → `events FOR SHARE` (jen při vytváření rezervace) → `promo_codes` → `inventory` (podle `ticket_type_id`) → `price_waves` (podle `id`). Žádná zákaznická operace nezamyká `organizations` ani `events FOR UPDATE`. `FOR SHARE` na akci zablokuje souběžné `unpublishEvent`, ale ne ostatní rezervace. *Doporučuji.*
- **R6 Expirace.** Zákazník vidí 10 minut. Uvolnění proběhne až po `expires_at + 2 min` (tichá tolerance pro 3-D Secure a platbu odeslanou v poslední vteřině; odeslání pokladny po `expires_at` server odmítne). Uvolňuje se (a) líně: před každou novou rezervací akce se uvolní až 50 prošlých rezervací téže akce v samostatné tx, (b) cronem `GET /api/cron/tick` každou minutu (Vercel Cron, guard `requireCron` = `Authorization: Bearer CRON_SECRET`). Tick dále: zruší PaymentIntent prošlých objednávek (`succeeded` → `fulfillOrder`), nastaví `pending → expired`, zpracuje `jobs`, pročistí `auth_throttle`. Výběr dávky `FOR UPDATE SKIP LOCKED`, každá rezervace ve vlastní krátké tx. *Doporučuji* (správnost kapacity na cronu nezávisí). Minutový cron vyžaduje Vercel Pro, Hobby navíc zakazuje komerční provoz. Zavrženo: Supabase `pg_cron` (logika ve dvou jazycích), jen líné uvolnění (PaymentIntenty a joby by visely).
- **R7 Pozdní platba.** `fulfillOrder` u rezervace, která už není `active`, zkusí kapacitu získat znovu ve stejné kategorii, vlně a promo kódu (stejné atomické UPDATE). Uspěje → objednávka `paid`. Neuspěje → `orders.status = cancelled`, `cancel_reason = late_payment_no_capacity` a ve stejné tx job `refund.late_payment`. Job: `refunds.create({ payment_intent, refund_application_fee: true }, { stripeAccount, idempotencyKey: late-refund:{orderId} })` a e-mail „Platbu jsme vrátili" přes `lib/email`. Job se zkusí hned v `after()`, cron ho opakuje. *Doporučuji* (SPEC §6).
- **R8 Poplatek platformy.** Na objednávce se při vzniku zafixuje `fee_bps = coalesce(events.fee_override_bps, organizations.fee_bps)` a `fee_fixed = organizations.fee_fixed`. Poplatek se počítá **za kus**: `min(applyBps(cena kusu po slevě, fee_bps) + (cena kusu po slevě > 0 ? fee_fixed : 0), cena kusu po slevě)`. Řádek = součet kusů (`order_items.application_fee`), objednávka = součet řádků. Jedna čistá funkce v `lib/money`. *Doporučuji* (SPEC §3 „z ceny po slevě", sedí na řádky vyúčtování v F6 a na částečné refundy). Zavrženo: `applyBps` z celé objednávky (jiné zaokrouhlení než součet řádků vyúčtování).
- **R9 Nulové a malé částky.** Cena vlny smí být 0 (vstupenka zdarma); CHECK `price = 0 OR price BETWEEN 1500 AND 10000000`. Objednávka s `total = 0` se potvrdí hned při odeslání pokladny přes `fulfillOrder` bez Stripe (poplatek 0). Objednávka s `0 < total < 1 500` hal. se odmítne už při rezervaci větou „Platba kartou musí být alespoň 15 Kč. Přidej vstupenku nebo odeber kód." *Doporučuji.* Zavrženo: dorovnání na 15 Kč (mění cenu, kterou zákazník viděl).
- **R10 Vyprodáno se odvozuje z `inventory`.** Stav kategorie i akce („Vyprodáno", „Posledních X" jen podle skutečného `capacity - sold - reserved`, X ≤ 20) se počítá při čtení. `events.status` se ve F2 na `sold_out` nepřepíná: zápis do `events` v platební tx by porušil pořadí zámků (R5). *Doporučuji.* Zavrženo: přepínání stavu cronem (druhý zdroj pravdy, zpoždění).
- **R11 Přístup bez účtu.** Košík = cookie `ld_cart` (32 B náhodně, `HttpOnly`, `Secure`, `SameSite=Lax`, 1 den), v `reservations.session_id` jen sha256. `/checkout/{reservationId}` a akce pokladny projdou jen se shodnou cookie (jinak 404). Objednávka: token 32 B base64url, v DB `orders.access_token_hash` (unique), odkaz `/objednavka/{id}?t=…`, stránka `noindex`, `Referrer-Policy: no-referrer`, `Cache-Control: private, no-store`. Přístup mají i owner/staff org přes admin. Nové guardy v `lib/auth/guards.ts`: `requireReservationOwner`, `requireOrderAccess`, `requireCron`. `// public:` jen `createReservationAction` a `GET` dostupnosti, `MAX_PUBLIC` 11 → 13. *Doporučuji.* Zavrženo: HMAC podepsaný odkaz (nový secret, nejde odvolat).
- **R12 Ochrana rezervací.** Throttle přes `auth_throttle` (klíč sha256): 30 rezervací / 10 min na IP (CGNAT u mobilních operátorů), 10 PaymentIntentů na rezervaci. Session smí mít na akci jednu aktivní rezervaci: nová rezervace uvolní starou, pokud ta nemá PaymentIntent; jinak odkaz „Máš rozpracovanou platbu". Max. 50 vstupenek na objednávku a `max_per_order` na kategorii. Bot ochrana (Turnstile/BotID) až F7. *Doporučuji.*
- **R13 Zátěžový test proti skutečnému Postgresu v CI.** Nový CI job s `services: postgres:17`, auth stub + všechny migrace, Vitest test `test/load/*.pg.test.ts` (spustí se jen s `LOAD_DATABASE_URL`) volá `reserve`, `releaseReservation` a `fulfillOrder` se stejným driverem jako `lib/db/client` přes pool 50 spojení. HTTP test k6 až F7 proti oddělené DB. *Doporučuji* (preview sdílí produkční DB, e2e proti testovacímu prostředí uživatel ve F1 nechtěl, PGlite souběh neověří). Zavrženo: k6 proti preview (zátěž a data v produkční DB).
- **R14 Souhlasy a marketingová data na objednávce.** Ukládá se `terms_version`, `privacy_version` (z `CUSTOMER_TERMS_VERSION`), `terms_accepted_at`, `age_confirmed_at` (u 18+), nepovinný souhlas s novinkami pořadatele (`marketing_consent_at`, `marketing_consent_version`; IP je v `client_ip`), použití až F5. UTM (`utm_*`, `gclid`, `fbclid`) jen z URL stránky akce přes rezervaci na objednávku, bez cookie (atribuční cookie potřebuje souhlas, F5). `fbp`/`fbc` se uloží, jen když cookies `_fbp`/`_fbc` existují (vznikají až po souhlasu v F5). Firma: IČO (8 číslic + kontrolní součet), DIČ (`CZ` + 8–10 číslic), název a adresa firmy (plný doklad v F3). *Doporučuji.* Zavrženo: odložit marketingový souhlas do F3 (je v checklistu pokladny, SPEC §11b řadí pokladnu do F2).
- **R15 Kontakt pořadatele.** Nová pole `organizations.contact_email` (povinné) a `contact_phone`, edituje owner. Nová položka `publishChecklist` „Kontakt pořadatele". Blok „Pořadatel" na stránce akce a v pokladně: `legal_name`, IČO, sídlo, kontakt, věta z legal §7. *Doporučuji* (legal §7 vyžaduje kontakt).
- **R16 Webhooky ve F2.** `payment_intent.succeeded` → `fulfillOrder` (R3). `payment_intent.payment_failed` → jen záznam v `stripe_events`, objednávka zůstává `pending` (zákazník zkusí jinou kartu). `charge.refunded` → evidence: `refunds` podle `stripe_refund_id` (upsert), `orders.refunded_amount` = součet z `refunds`, stav `refunded` / `partially_refunded`, při plném refundu zaplacené objednávky `tickets.status = void`. `application_fee_refunded` = `applicationFees.retrieve(...).amount_refunded` minus již evidované. Návrat kapacity po refundu, refundy z adminu a dobropisy = F6/F3. Ostatní typy 200 bez zápisu. *Doporučuji.*
- **R17 Zákaznické zápisy bez `audit_log`.** `lib/checkout/**` (rezervace, objednávky, vstupenky, refund evidence) do `EXEMPT` v `audit-coverage`: stopu nesou `reservations`, `orders`, `stripe_events`, `jobs`; 5 000 audit řádků ve špičce by zatížilo hot path. Admin mutace se auditují dál. *Doporučuji.*

## Úkoly

1. **Migrace 0004 + schéma** — T4 (money-auditor + security-auditor)
   - `reservations`: `subtotal`, `discount`, `total` (int, CHECK jako `orders`), `utm jsonb`; `ReservationItem` + `unitPrice`.
   - `orders`: `fee_bps`, `fee_fixed` (CHECK rozsahů), `terms_version`, `privacy_version`, `terms_accepted_at`, `marketing_consent_at`, `marketing_consent_version`, `company_name`, `company_address`, `holder_names jsonb` (`{ orderItemId, names[] }[]`), `access_token_hash` (unique), `cancel_reason`, `payment_checked_at`; unikát `reservation_id`; index `(status, created_at)`.
   - `order_items.application_fee int not null default 0` + CHECK `0 ≤ application_fee ≤ unit_price * qty - discount_amount`.
   - `organizations.contact_email`, `contact_phone`. `price_waves` CHECK podle R9. Bez nových tabulek, RLS beze změny.
   - Akceptace: `pnpm db:generate`, `migrations.test.ts` na PGlite, `drizzle-kit check`, `rls.test.ts` beze změny zelený, CHECK testy (záporná částka, `fee_bps` 10 001, poplatek řádku > čistá cena → chyba).

2. **lib/money: částky objednávky** — T4 (money-auditor)
   - `computeOrderAmounts(lines: { ticketTypeId, priceWaveId, unitPrice, qty }[], promo | null, fee: { bps, fixed }) → { subtotal, discount, total, lines: { …, discountAmount, applicationFee }[], applicationFee }` podle R8, sleva přes `computePromoDiscount`. `assertChargeable(total) → "free" | "card" | "below_minimum"` (R9, konstanta `STRIPE_MIN_CZK = 1500`).
   - Akceptace: property test: `Σ discountAmount = discount`, `Σ applicationFee řádků = applicationFee`, `applicationFee ≤ total`, poplatek kusu ≤ cena kusu po slevě; tabulka: 100% sleva → 0 a fee 0, cena 0 → fee 0 i s `fee_fixed`, `fee_bps` 0 a 10 000, total 1 499 / 1 500.

3. **Storefront guardy, cookie, tokeny, throttle** — T4 (security-auditor)
   - `lib/auth/guards.ts`: `requireReservationOwner(reservationId)`, `requireOrderAccess(orderId, token | null)` (token nebo owner/staff org objednávky), `requireCron(request)` (porovnání v konstantním čase). Snapshot v `guard-first.test.ts` doplnit, `MAX_PUBLIC = 13`.
   - `lib/checkout/session.ts` (cookie `ld_cart`, hash), `lib/checkout/tokens.ts` (token objednávky, hash). `THROTTLE.reserve`, `THROTTLE.paymentIntent` (R12).
   - Akceptace: cizí cookie → 404, chybějící/špatný token → 404, staff jiné org → 404, špatný `CRON_SECRET` → 401; token ani cookie nejsou v logu (`no-secret-logging`).

4. **Rezervace** — T4 (money-auditor + security-auditor)
   - `lib/checkout/reserve.ts`: `reserve(db, { eventId, sessionHash, items: { ticketTypeId, qty }[], promoCode?, utm, now }) → { ok, reservationId, expiresAt } | { ok: false, reason: "sold_out" (ticketTypeIds) | "not_on_sale" | "promo_invalid" | "promo_exhausted" | "below_minimum" | "limit" }`. Pořadí: líné uvolnění (R6) → tx: `events FOR SHARE` (`published`, `now < coalesce(ends_at, starts_at)`, org `stripe_charges_enabled` nebo celková cena 0) → promo → `inventory` → `price_waves` (R4, R5) → `computeOrderAmounts` → INSERT `reservations` (`expires_at = now + 10 min`).
   - `createReservationAction` (`// public: anonymní nákup`, druhý řádek Zod, throttle, R12 jedna aktivní rezervace) → redirect `/checkout/{id}`. `cancelReservationAction` (`requireReservationOwner`).
   - Akceptace (PGlite): vlna se 3 kusy a požadavek 5 → 3 + 2 v další vlně; vyprodaná kategorie → rollback, nic nezměněno; `max_uses` 1 a dvě rezervace → druhá `promo_exhausted`; koncept nebo cizí `ticketTypeId` → `not_on_sale`; `inventory.reserved = Σ items.qty` aktivních rezervací.

5. **Uvolnění, cron, joby** — T4 (money-auditor + security-auditor)
   - `lib/checkout/release.ts`: `releaseReservation(tx, id, reason)` = `UPDATE reservations SET status … WHERE id AND status = 'active' RETURNING` → vrácení promo, `inventory`, `price_waves` (R5). `releaseExpired(db, { eventId?, limit })` se `SKIP LOCKED` a tolerancí 2 min.
   - `lib/jobs/run.ts`: claim `pending` jobů (`SKIP LOCKED`, `attempts < 5`, backoff), handlery `refund.late_payment`, `email.late_refund`.
   - `app/api/cron/tick/route.ts` (`requireCron`), `vercel.json` cron `* * * * *`, env `CRON_SECRET` do `.env.example`, `env-contract`.
   - Akceptace: dvojí release téže rezervace → čítače klesnou jednou; prošlá rezervace v toleranci se neuvolní; job s chybou → `attempts + 1`, po 5 → `failed`.

6. **Stripe gateway pro platby** — T4 (security-auditor + money-auditor)
   - `StripeGateway` + fake: `createPaymentIntent`, `retrievePaymentIntent`, `cancelPaymentIntent`, `createRefund`, `retrieveCharge`, `retrieveApplicationFee`, `ensurePaymentMethodDomain` (vždy `stripeAccount`, idempotency key povinný u create).
   - `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (jen `pk_test_`, live odmítnut do F7). `syncAccountStatus` při `charges_enabled` zaregistruje doménu z `NEXT_PUBLIC_APP_URL` (R1).
   - Akceptace: `pk_live_` neprojde validací; fake ověří, že každé volání nese `stripeAccount` a idempotency key; žádná síť v CI.

7. **Odeslání pokladny** — T4 (money-auditor + security-auditor)
   - `lib/checkout/submit.ts` + `submitCheckoutAction` (`requireReservationOwner`, Zod: e-mail, jméno, jména držitelů při `require_holder_names`, 18+ při `require_age_18`, VOP povinně, marketing volitelně, firma volitelně podle R14). Rezervace `active` a `now < expires_at`. Objednávka `pending` (INSERT … ON CONFLICT (`reservation_id`) → stávající), řádky + poplatky z `computeOrderAmounts`, snapshot `fee_bps/fee_fixed`, `client_ip`, `user_agent`, `customer_id` jen u přihlášeného zákazníka. Po tx: `total = 0` → `fulfillOrder`; jinak PaymentIntent (R1) a uložení `stripe_payment_intent`. Vrací `clientSecret` a `return_url = /objednavka/{id}?t=…`.
   - Akceptace: dvojí odeslání → 1 objednávka, 1 PaymentIntent; po `expires_at` → odmítnuto; `application_fee` na PaymentIntentu = `orders.application_fee`; změna `fee_override_bps` po vzniku objednávky poplatek nemění; 100% sleva → `paid` bez volání Stripe.

8. **Potvrzení platby** — T4 (money-auditor + security-auditor)
   - `lib/checkout/fulfill.ts`: `fulfillOrder(db, orderId, source: "webhook" | "reconcile" | "free" | "tick")` podle R2, R5, R7. Vstupenky: `code` 26 znaků base32 z 16 B náhody, `holder_name` z `holder_names`, `holder_names` se pak nastaví na null.
   - Akceptace: 2× `fulfillOrder` → 1 přechod, `tickets = Σ qty`; pozdní platba s volnou kapacitou → `paid`; bez kapacity → `cancelled` + 1 job, nic neprodáno; `inventory.sold = Σ qty zaplacených objednávek`, `Σ price_waves.sold_count = inventory.sold` po kategorii.

9. **Webhooky a reconcile** — T4 (money-auditor + security-auditor)
   - `lib/payments/stripe-events.ts`: dispatch podle typu (R16), `livemode` ignorovat, retrieve mimo tx, claim `stripe_events` ve stejné tx jako zápis. Objednávka se hledá podle `stripe_payment_intent` a `event.account` = účet org objednávky, jinak 200 bez zápisu.
   - `lib/checkout/reconcile.ts` + `GET /objednavka/[id]/stav` (`requireOrderAccess`, vrací jen `{ status }`).
   - Akceptace: podepsané testovací payloady: stejné `event.id` 2× → 1 zpracování; PaymentIntent z cizího účtu → nic; nesedí částka nebo poplatek → objednávka nezaplacena + log bez dat; `charge.refunded` 2× → 1 řádek `refunds`; reconcile 2× za 10 s → 1 volání Stripe.

10. **Veřejná data storefrontu** — T3 (security-auditor)
    - `lib/storefront/queries.ts`: `listCatalog({ city?, now })` (zveřejněné v prodeji + „Brzy v prodeji", DECISIONS 2026-12-02), `getOrgProfile(slug)` (nadcházející a proběhlé), `getEventPage(orgSlug, eventSlug)` (jen `published`, ne `draft`), `getAvailability(eventId)` (aktivní vlna a cena, stav kategorie podle R10).
    - `GET /api/storefront/availability/[eventId]` (`// public: veřejná dostupnost`, `Cache-Control: public, s-maxage=5, stale-while-revalidate=10`). Stránky akce cachované, invalidace tagem z admin mutací akce, kategorií, vln a promo.
    - Akceptace: koncept, cizí slug, smazaná akce → 404; odpověď neobsahuje `promo_codes`, poplatky, `sold`/`reserved` čísla nad 20, ID org.

11. **UI storefrontu** — T3 (critic; `docs/UX.md` Veřejný web a Flow: nákup, `docs/DESIGN.md`)
    - `/`: mřížka plakátů 4:5, filtr město, řazení podle data, 1 zvýrazněná = nejbližší akce v prodeji; „Vyprodáno" štítek. `/[orgSlug]`: logo, název, nadcházející a proběhlé akce. `/[orgSlug]/[eventSlug]`: plakát, hlavička, fakta, popis, výběr vstupenek s cenou aktivní vlny, pole kódu, Dobré vědět (18+, jména, převody), blok Pořadatel (R15), „Nahlásit nevhodný obsah" → `/kontakt?akce={id}`, sticky nákupní lišta. Metadata a `og:image` z plakátu.
    - Akceptace: tokeny (`design-tokens` test), cíle ≥ 44 px, screenshoty 390 + 1440 px katalogu, profilu, stránky akce (běžná, vyprodaná kategorie, 18+).

12. **Pokladna a stránka objednávky** — T4 (money-auditor + security-auditor; legal §7)
    - `/checkout/[reservationId]` (`noindex`): odpočet z `expires_at` (serverový čas), souhrn (akce, datum, místo, kategorie, počet, cena celkem vč. DPH, pořadatel), formulář R14, text o nevratnosti (legal §7 doslova), Payment Element, tlačítko „Zaplatit", „Upravit výběr" (`cancelReservationAction`). Vypršení → zpět na akci s větou. Zamítnutá karta → zůstat, „Zkus jinou kartu".
    - `/objednavka/[id]`: stav (Čekáme na platbu / Zaplaceno / Platba vrácena), položky, částky, blok Pořadatel, věta „Vstupenky a doklad dorazí e-mailem" (F3). Při `pending` dotaz na stav po 2 s, max. 60 s.
    - Akceptace: bez VOP nebo 18+ → odmítnuto serverem; checkbox marketingu není předvyplněný; screenshoty 390 px pokladny (běžná, 18+ se jmény, firma) a objednávky (pending, paid).

13. **Admin: kontakt, checklist, objednávky** — T3 (security-auditor)
    - `settings` org: `contact_email`, `contact_phone` (owner, audit). `publishChecklist` + R15. `/admin/[orgSlug]/orders`: seznam (datum, e-mail, akce, částka, stav), hledání podle e-mailu, filtr `organization_id` z guardu, owner/staff.
    - Akceptace: staff jiné org → 404; door → 403; checklist bez kontaktu → zveřejnění odmítnuto.

14. **Seed** — T2
    - Ukázková org dostane `contact_email` placeholder; akce zůstává `draft` (seed běží v produkčním buildu, nic se nezveřejní). E2E fixtury zakládají zveřejněnou akci samy. `seed.test.ts` zelený.

15. **Zátěžový test souběhu** — tester (money-auditor kontroluje scénáře)
    - CI job `load` (R13). Scénáře: (a) 5 000 souběžných rezervací po 1 kusu na kapacitu 1 000 → přesně 1 000 úspěšných; (b) náhodné množství 1–4 a dvě kategorie v náhodném pořadí → žádný přeprodej, 0 deadlocků (`40P01`); (c) vlna s kapacitou 300 + druhá vlna → `Σ sold_count + reserved_count` vln = `inventory`; (d) promo `max_uses` 100 a 1 000 pokusů → přesně 100; (e) souběh `fulfillOrder`, `releaseExpired` a `unpublishEvent` → invarianty sedí, p95 rezervace změřen a zapsán do PR.

16. **Testy, e2e, scénář** — tester
    - E2E `e2e/purchase-free.spec.ts` (localhost + testovací Supabase, Stripe se nevolá): 100% promo → objednávka `paid`, vstupenky v DB; vypršení rezervace (posunutý čas přes fixturu) → kapacita zpět. Placený nákup ověří člověk v preview testovací kartou.
    - `docs/phases/PHASE_2_TEST.md`: nákup kartou `4242…`, zamítnutí `4000 0000 0000 0002`, 3-D Secure `4000 0027 6000 3184`, vyprodání, promo, 0 Kč, expirace, kontrola `application_fee` v Stripe Dashboardu.

17. **Review a PR** — critic, money-auditor, security-auditor (kroky 1–9, 12), pr-reviewer, PR do `main`.

## Invarianty (ověřují testy)
- `inventory.sold + reserved ≤ capacity` vždy; `reserved` = Σ kusů aktivních rezervací, `sold` = Σ kusů zaplacených objednávek (PGlite + load test a, b).
- Po kategorii `Σ price_waves.(sold_count + reserved_count) = inventory.(sold + reserved)` (load test c, krok 8).
- `promo_codes.used_count` = počet aktivních a převedených rezervací s kódem, ≤ `max_uses` (load test d).
- Platba se potvrdí právě jednou: 1 přechod `pending → paid`, `tickets = Σ order_items.qty`, nezávisle na počtu webhooků a reconcile (krok 8, 9).
- `orders.application_fee = Σ order_items.application_fee = application_fee_amount` PaymentIntentu; poplatek se po vzniku objednávky nemění (krok 2, 7).
- Žádná zaplacená objednávka bez vstupenek a žádná vstupenka bez zaplacené objednávky (krok 8).
- Pozdní platba bez kapacity → refund, nikdy přeprodej (krok 8, load e).
- Zákaznické operace nezamykají `organizations` ani `events FOR UPDATE`; pořadí zámků R5; 0 deadlocků v load testu.
- Rezervaci vidí jen držitel cookie, objednávku jen držitel tokenu nebo owner/staff org (krok 3).

## Právní checklist (`docs/legal/00_PRAVNI_RAMEC.md` §7) pro F2
- [ ] Stránka akce: blok „Pořadatel" (firma, IČO, sídlo, kontakt, věta o zprostředkování) — krok 11, R15
- [ ] Ceny konečné vč. DPH a poplatků (poplatek nese pořadatel) — krok 11, 12
- [ ] U 18+: „Akce je přístupná pouze osobám starším 18 let." — krok 11
- [ ] „Posledních X" jen podle skutečné dostupnosti, odpočet jen ze skutečného `expires_at` — R10, krok 12
- [ ] Odkaz „Nahlásit nevhodný obsah" — krok 11
- [ ] Před platbou souhrn, text o nevratnosti (§ 1837 písm. j)), povinný nepředvyplněný checkbox VOP + zásady, 18+ checkbox s časem, nepovinný marketing s časem, verzí a IP, tlačítko „Zaplatit", IČO/DIČ — krok 12, R14
- [ ] Verzování VOP a zásad u objednávky — krok 7
- Potvrzovací e-mail, VOP v e-mailu, doklady = F3; cookie lišta, Pixel, CAPI = F5.

## Definition of Done
- [ ] `pnpm lint && pnpm typecheck && pnpm test` zelené, CI job `load` zelený, e2e `purchase-free.spec.ts` lokálně
- [ ] V preview projde nákup testovací kartou: objednávka `paid` (přes reconcile i webhook na produkci), `application_fee` v Stripe sedí s objednávkou
- [ ] money-auditor a security-auditor APPROVE pro kroky 1–9 a 12, `pr-reviewer` APPROVE
- [ ] `docs/DECISIONS.md` (R1–R17 + odchylky od SPEC §3, §6), `flow-state.md` checkpoint „fáze 2 hotová, další: fáze 3"
- [ ] PR obsahuje `PHASE_2_TEST.md`, screenshoty z kroků 11 a 12 a p95 z load testu

## Mimo fázi (zapsat do „Odloženo")
- [F3] QR, PDF, Wallet, e-mail se vstupenkami a potvrzením, doklady, VOP v e-mailu, připojení objednávek k zákaznickému účtu
- [F5] cookie lišta, Pixel, CAPI, atribuční cookie UTM (first/last touch), opuštěný košík, použití marketingového souhlasu
- [F6] refundy z adminu, návrat kapacity po refundu, dobropisy, `charge.dispute.*`, `payout.*`, zrušení akce, stavy `ended`/`cancelled`, KPI Přehledu adminu, detail objednávky
- [F7] k6 HTTP test proti oddělenému prostředí, bot ochrana (Turnstile/BotID), oddělení preview DB
- [po v1] barva brandingu org na stránce akce (jen logo ve F2), line-up s fotkami, popis profilu pořadatele, generované OG obrázky, ARES lookup IČO

## Co potřebuji od člověka
1. **Publishable key**: `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`pk_test_…`) ve Vercelu (Production + Preview) a v `.env.local`.
2. **Connect webhook**: k endpointu `https://livedrop.cz/api/webhooks/stripe/connect` přidat události `payment_intent.succeeded`, `payment_intent.payment_failed`, `charge.refunded`. Secret zůstává stejný.
3. **Cron**: `CRON_SECRET` (náhodný řetězec ≥ 32 znaků) ve Vercelu. Potvrď **Vercel Pro** (minutový cron; Hobby nedovoluje komerční provoz). Na Hobby poběží cron jednou denně a uvolňování jen líně (R6).
4. **Apple Pay**: v Stripe Dashboard → Settings → Payment method domains přidat `livedrop.cz` na platformní účet; na connected accounts ji zaregistruje aplikace (R1).
5. **Testovací connected account** s `charges_enabled` pro preview test (z F1) a zveřejněná testová akce v produkční DB s cenou 15 Kč (preview sdílí DB).
6. **Migrace 0004** proběhne v produkčním buildu; před merge zkontroluj, že preview migrace nespouští.
7. Potvrzení rozhodnutí R1–R17.
