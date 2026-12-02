# Livedrop — specifikace

> **Značka: Livedrop**, doména `livedrop.cz` (produkce běží). Název, logo a doména se nastavují v jednom configu (`lib/config/brand.ts`), nikde nejsou natvrdo v kódu.

## 1. Rozsah

- Ticketing pro akce 3Lwave/Northevents a **partnerů na pozvánku** (BlackoutShows apod.).
- Žádná veřejná registrace **týmových** účtů. Organizace a účty pořadatelů zakládá jen platform admin (GEP), členy týmu jen pozvánka. Zákazník si smí založit zákaznický účet sám (bod 8); ten nikdy nedává přístup do administrace.
- Kapacita: akce **5 000+ lidí**, včetně špiček při spuštění prodeje.
- Začínáme s čistou databází, ze starého GateUP se nic nemigruje.

### v1 (MVP)
1. Akce, kategorie vstupenek, cenové vlny, promo kódy
2. Checkout **přímo na stránce** (Stripe Payment Element, Apple Pay, Google Pay), rezervace kapacity 10 min
3. Vstupenky: PDF v e-mailu + stránka objednávky s QR + **Apple Wallet a Google Wallet**
4. Automatický daňový doklad ke každé objednávce
5. Check-in přes PWA scanner s offline režimem
6. Marketing: Meta Pixel + CAPI (deduplikace), UTM atribuce, e-maily k opuštěnému košíku, **promotérské odkazy a kódy s výpočtem odměn**
7. Admin: organizace, uživatelé, role, přehled prodejů, export

8. **Zákaznický účet volitelně**: nákup dál bez registrace (stačí e-mail). Zákazník si může založit účet sám (`/ucet/registrace`: jméno, e-mail, souhlas s VOP a zásadami, **bez hesla**), e-mail potvrdí odkazem a teprve potom si vytvoří heslo (10–72 znaků) na `/ucet/nove-heslo` — heslo se nikdy nenastaví před prokázáním schránky (ochrana proti předregistraci cizího e-mailu). Přihlášení e-mailem a heslem (`/ucet/prihlaseni`), zapomenuté heslo = odkaz pro obnovu. Magic link pro zákazníky není. Účet je nabídnutý po nákupu a dostupný v hlavičce („Přihlásit" / „Účet"). Objednávky se k účtu připojí podle ověřeného e-mailu, i ty starší (fáze 3). Člen týmu smí mít zákaznický účet se stejnou identitou; zákaznický účet nedává admin přístup a týmový účet nedává zákaznická data.
9. **Nastavení per akce** (každé zvlášť zapnout/vypnout):
   - jméno na každé vstupence (povinné při nákupu)
   - potvrzení 18+ v košíku (checkbox, uloží se k objednávce)
   - převod vstupenky na jinou osobu (zákazník zadá jméno a e-mail nového držitele, starý QR se zneplatní a nový přijde e-mailem; uzávěrka převodů X hodin před akcí)
10. Jazyk: jen čeština, ale texty v `lib/i18n` kvůli pozdější EN
11. **Připomínka den před akcí**: transakční e-mail s QR a časem otevření dveří (fáze 3)

### Mimo v1
- **Po v1, pro velké akce:** virtuální fronta při spuštění prodeje, sedadla/mapa sálu, bezpečný přeprodej vstupenek
- **Teď ne:** box office, refund self-service
- **Ne:** napojení na BilanxFlow (projekt bude mít vlastní s.r.o. a účetní; stačí exporty pro účetní)

---

## 2. Stack

| Vrstva | Volba | Proč |
|---|---|---|
| App | Next.js (App Router) + TypeScript | Jeden repozitář pro storefront, admin i scanner |
| DB | Postgres (Supabase) | Transakce a row-level locking pro hlídání kapacity |
| ORM | Drizzle | Typově bezpečné, čisté migrace, raw SQL tam, kde je potřeba |
| Auth | Supabase Auth (tým: magic link + heslo; zákazník: heslo + registrace) | Tým jen na pozvánku; zákaznické účty zakládá server (`admin.createUser` + vlastní potvrzovací e-mail), Supabase signups vypnuté |
| Platby | Stripe Connect (**Express accounts, direct charges**) | Peníze jdou rovnou partnerovi |
| E-mail | **Resend** | Gmail má denní limity odesílání. Na 5 000 vstupenek za den nestačí |
| PDF | `@react-pdf/renderer` | Vstupenky + doklady |
| Hosting | Vercel | |
| Storage | Supabase Storage | PDF dokladů a vstupenek |
| Jobs | Vercel Cron + tabulka `jobs` (nebo Inngest) | Expirace rezervací, opuštěné košíky, CAPI retry |

---

## 3. Peníze — Stripe Connect

- Každá organizace (i 3Lwave/GEP sám) = **connected account** (Express). Onboarding přes Stripe Account Link z adminu.
- **Direct charges** na účet partnera. Obchodníkem (merchant of record) je partner, poplatky Stripe jdou za ním.
- Platformní poplatek = `application_fee_amount` a strhává se automaticky. **% z ceny vstupenky po slevě, výchozí 10 %**, individuálně níž. Nastavuje se per organizace, lze přepsat per akce.
- Provozovatel platformy (Stripe platform account, provizní faktury, obchodní podmínky) = **nová s.r.o. pro tento projekt** (název TBD). Do jejího založení běží vše v test mode.
- Zákazník platí jen cenu vstupenky, poplatek nese pořadatel.
- **Výplata až po akci:** connected accounts mají `payouts.schedule.interval = manual`. Peníze leží na Stripe účtu partnera (ne na účtu GEP). Platforma spustí payout automaticky X dní po konci akce (výchozí 2 pracovní dny). Pokud se akce zruší, refundy jdou z nevyplaceného zůstatku.
- Refund: admin/pořadatel z adminu, `refund_application_fee` konfigurovatelné.
- Webhooky: `checkout.session.completed`, `payment_intent.payment_failed`, `charge.refunded`, `account.updated`, `payout.paid`, `payout.failed`. Musí být idempotentní (tabulka `stripe_events`).

**Vyúčtování akce (vzor Eventlook):** Po skončení akce GEP vystaví pořadateli **jednu fakturu za provizi (21 % DPH) za celou akci**, s poznámkou „uhrazeno ze vstupného" (provize je stržená přes `application_fee`, nic se nedoplácí). Faktura má dvě části:
1. **Provize**: řádky po kombinaci kategorie × vlna × promo kód (počet ks, provize za ks, základ, DPH, celkem).
2. **Přehled** (informativní): tržba ze vstupného po stejných řádcích, sazba 12 %, součty, provize, zaokrouhlení a **částka k vyplacení**.

Číslo faktury, DUZP = den vystavení, období = od první do poslední objednávky. Faktura se generuje automaticky a pořadatel ji najde v adminu. Pořadatel vidí stejné vyúčtování průběžně, ještě před koncem akce.

---

## 4. Daňové doklady

- Doklad vystavuje **organizace, která akci pořádá**, ne GEP.
- Organizace má v profilu: název, IČO, DIČ, adresu, `vat_payer: boolean` a číselnou řadu.
- Plátce DPH: zjednodušený nebo plný daňový doklad (plný, pokud zákazník vyplní IČO/DIČ). Neplátce: příjmový doklad bez DPH.
- Sazba DPH **per kategorie vstupenky** (default 12 %, vstupné na kulturní akce). Sazbu si každá organizace ověří sama, systém ji jen přebírá.
- Číslování: sekvence per organizace per rok, bez děr (generuje se v DB transakci).
- Dobropis při refundu.
- PDF se ukládá do storage a posílá se v e-mailu s vstupenkami.

---

## 5. Datový model (hlavní tabulky)

```
organizations        id, slug, name, legal_name, ico, dic, address, vat_payer,
                     stripe_account_id, stripe_charges_enabled, fee_percent, fee_fixed,
                     branding (logo, colors), invoice_series_prefix
users                id, email, name                       (admin/staff/door účty)
customers            id, auth_user_id (nullable), email, name, phone, marketing_consent,
                     created_at                            (zákazníci, i bez účtu)
ticket_transfers     id, ticket_id, from_customer_id, to_email, to_name, old_code,
                     new_code, created_at
memberships          user_id, organization_id, role (owner | staff | door)
platform_admins      user_id
venues               id, organization_id, name, address, capacity
events               id, organization_id, venue_id, slug, name, starts_at, ends_at,
                     doors_at, status (draft|published|sold_out|ended|cancelled),
                     total_capacity, cover_image, description, fee_override,
                     require_holder_names, require_age_18, allow_transfers,
                     transfer_cutoff_hours
ticket_types         id, event_id, name, description, vat_rate, total_capacity,
                     max_per_order, sort
price_waves          id, ticket_type_id, price, starts_at, ends_at, capacity (nullable),
                     sold_count
promo_codes          id, event_id, code, type (percent|fixed), value, max_uses,
                     used_count, valid_from, valid_to, ticket_type_ids[]
inventory            ticket_type_id PK, capacity, sold, reserved   ← jediný zdroj pravdy
reservations         id, event_id, session_id, items jsonb, expires_at, status
orders               id, organization_id, event_id, customer_id, email, name, company_ico/dic,
                     age_confirmed_at,
                     subtotal, discount, total, currency, status, stripe_session_id,
                     stripe_payment_intent, application_fee, utm jsonb, fbp, fbc,
                     client_ip, user_agent, created_at, paid_at
order_items          id, order_id, ticket_type_id, price_wave_id, unit_price, qty, vat_rate
tickets              id, order_id, ticket_type_id, holder_name, code (krátký), 
                     status (valid|checked_in|void), checked_in_at, checked_in_by, device_id
invoices             id, organization_id, order_id, number, type (invoice|credit_note),
                     pdf_path, issued_at, totals jsonb
checkins             id, ticket_id, device_id, scanned_at, result (ok|duplicate|invalid|void),
                     synced_at
abandoned_checkouts  id, reservation_id, email, recovered_order_id, emails_sent, last_sent_at
settlements          id, event_id, organization_id, gross, fee_base, fee_vat, payout_amount,
                     rounding, commission_invoice_id, stripe_payout_id, status
                     (open|closed|paid_out), payout_due_at
stripe_events        id (Stripe event id), type, processed_at
audit_log            actor, action, entity, entity_id, diff, at
```

---

## 6. Kapacita a souběh (kritické)

- Rezervace kapacity **atomicky v jedné SQL operaci**:
  ```sql
  UPDATE inventory SET reserved = reserved + $n
  WHERE ticket_type_id = $id AND sold + reserved + $n <= capacity
  RETURNING *;
  ```
  0 řádků = vyprodáno. Žádné „přečti, spočítej, zapiš" v aplikaci.
- Rezervace platí **10 minut** (Stripe Checkout `expires_at` ≥ 30 min, takže při expiraci rezervace se session ruší přes `checkout.sessions.expire`).
- Cron každou minutu uvolní expirované rezervace.
- Po zaplacení: `reserved -= n, sold += n` ve stejné transakci, ve které vzniknou order a tickets.
- Pokud platba dorazí po expiraci a kapacita už není: automatický refund a e-mail.
- Cenová vlna se přepíná podle data **nebo** podle vyprodání kapacity vlny, podle toho, co nastane dřív.
- Zátěžový test (k6): 5 000 souběžných pokusů o nákup na 1 000 vstupenek. Prodá se přesně 1 000, ani o jednu víc.

---

## 7. QR a check-in

- QR obsahuje **podepsaný token** `ticketId.eventId.sig` (Ed25519). Scanner ověří podpis offline pomocí veřejného klíče akce.
- Scanner = PWA na `/scan`, login rolí `door`, výběr akce.
- Před akcí si stáhne seznam ID vstupenek a jejich stav do IndexedDB.
- Online: každý sken jde na server (server je zdroj pravdy kvůli duplicitám mezi zařízeními).
- Offline: ověří se podpis a lokální stav, sken se zařadí do fronty a po obnovení spojení se synchronizuje. Konflikty (dvě zařízení naskenují stejný lístek) se zobrazí v adminu.
- UI: celoobrazovkově zelená / červená / oranžová (duplicita, ukáže čas a zařízení prvního skenu), vibrace a zvuk.
- Ruční vyhledání podle jména nebo e-mailu.
- Live počítadlo odbavených / prodaných.

---

## 8. Marketing tracking

- **UTM + fbclid/gclid** se uloží při prvním vstupu (cookie na 30 dní, model first-touch + last-touch) a přenesou se na objednávku.
- **Meta Pixel** na frontendu: `ViewContent`, `InitiateCheckout`, `Purchase`.
- **Meta CAPI** ze serveru se stejným `event_id` kvůli deduplikaci. Posílá hashovaný e-mail, `fbp`, `fbc`, IP a UA. Pixel ID a CAPI token se nastavují **per organizace**.
- Cookie lišta podle `docs/legal/05_COOKIES.md`. Pixel **i CAPI jen se souhlasem** s marketingovými cookies (stav souhlasu se ukládá k objednávce).
- **Opuštěný košík:** když zákazník zadá e-mail a nezaplatí do 1 h, odejde e-mail s odkazem na obnovení. Druhý e-mail po 24 h, jen pokud je akce dostupná a zákazník dal marketingový souhlas.
- Admin report: prodeje podle `utm_source/campaign`, konverzní funnel.

---

## 9. Role a oprávnění

| Role | Smí |
|---|---|
| platform_admin | Vše, zakládá organizace a uživatele, nastavuje poplatky |
| owner | Akce, ceny, promo, reporty, refundy, uživatelé své organizace, Stripe onboarding |
| staff | Akce, reporty, bez refundů a nastavení |
| door | Jen scanner pro přiřazené akce |

| zákazník | Jen vlastní zákaznický účet `/ucet/*` (guard `requireCustomer`); žádný přístup do `/admin` ani `/scan` |

Vynucuje se na serveru (a navíc Supabase RLS jako pojistka).

---

## 10. Storefront

- `/` katalog akcí, `/{org-slug}` profil pořadatele, `/{org-slug}/{event-slug}` stránka akce, `/checkout/{reservationId}` pokladna, `/objednavka/{id}` (stažení vstupenek a dokladu), `/ucet/*` zákaznický účet (`/ucet`, `/ucet/prihlaseni`, `/ucet/registrace`, `/ucet/zapomenute-heslo`, `/ucet/potvrzeni`, `/ucet/nove-heslo`; `/moje-vstupenky` přesměrovává na `/ucet`). Detail cest v `docs/UX.md`.
- Mobile-first, rychlé (SSG/ISR pro stránky akcí, dynamická je jen dostupnost).
- OG obrázky pro sdílení.
- Branding organizace (logo, barva) na stránce akce.

---

## 11. Fáze

| # | Fáze | Hotovo když |
|---|---|---|
| 0 | Scaffold, DB, auth, role, admin organizací a uživatelů | Admin založí partnera a pozve ownera |
| 1 | Stripe Connect onboarding + akce, kategorie, vlny, promo | Owner napojí Stripe a vytvoří akci |
| 2 | Storefront + rezervace + checkout + webhooky | Testovací nákup projde, kapacita sedí pod zátěží |
| 3 | Vstupenky (QR, PDF, e-mail) + daňové doklady | Zákazník dostane e-mail s lístky a dokladem |
| 4 | Scanner PWA (online + offline) | Odbavení 500 lístků offline a sync bez chyb |
| 5 | Tracking (Pixel, CAPI, UTM, opuštěný košík) + **promotérský program** (`docs/features/PROMOTERI.md`) | Eventy v Meta Events Manager s deduplikací |
| 6 | Reporty, exporty, vyúčtování akce + faktura za provizi, automatický payout po akci, audit log | Vyúčtování sedí na haléř s objednávkami |
| 7 | Hardening: zátěžový test, rate limiting, monitoring (Sentry), zálohy | k6 test projde |

---

## 11a. Specifikace funkcí

- `docs/features/ADMIN_PORADATEL.md`: administrace pořadatele (navigace, události, statistiky, porovnání, marketing, zákazníci, vyúčtování)
- `docs/features/PROMOTERI.md`: promotérský program a portál promotéra
- `docs/DESIGN.md`: design systém (barvy, písma, komponenty). **Závazný pro veškeré UI od fáze 0.**

## 11b. Právní požadavky

Právní dokumenty jsou v `docs/legal/`. **Checklist v `docs/legal/00_PRAVNI_RAMEC.md` §7 je závazný** a každá fáze implementuje body, které se jí týkají (checkout → fáze 2, e-maily a doklady → fáze 3, cookies a CAPI → fáze 5, export a mazání dat → fáze 6). Texty VOP a zásad se zobrazují z markdownu ve `docs/legal/` s verzí.

## 12. Workflow vývoje

- Každá fáze = vlastní branch a **Pull Request**. Nic se nepushuje přímo do `main`.
- CI (lint, typecheck, testy) musí být zelené.
- **Review agent** projde každý PR podle checklistu: oprávnění v každé server action, validace vstupů, práce s penězi (haléře, zaokrouhlení), souběh u kapacity, žádné tajné klíče v kódu.
- Majitel (Luigi) proklikne Vercel preview podle testovacího scénáře, který agent přiloží k PR, a teprve pak merge.
- Stripe běží v test mode až do konce Fáze 7.
- Starý GateUP se vypne. Nová DB, nový Supabase projekt (region EU), nic se nesdílí.

## 13. Otevřené otázky

- [x] Finální název a doména (Livedrop, livedrop.cz)
- [x] Výše platformního poplatku (výchozí 10 %, tarify ve smlouvách)
- [ ] Právní revize dokumentů v `docs/legal/` (návrhy hotové, čeká se na advokáta)
- [ ] Refund policy (kdo rozhoduje, lhůty)
