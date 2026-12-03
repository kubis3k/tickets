# FLOW STATE — GlobaalTicket
## Projekt
- fáze: 1 (docs/phases/PHASE_1.md) hotová v PR #11, čeká na merge člověkem; další: fáze 2 (storefront, rezervace, checkout, webhooky)
- branch: phase-1 (worktree .claude/worktrees/phase-1, trackuje origin/phase-1)
## Aktuální úkol
- cíl: /phase 1 — Stripe Connect onboarding + akce, kategorie, vlny, promo
- tier: T4 (peníze, kapacita, webhook, migrace 0003, auth)
- status: review (PR do main)
## Checkpoint
- poslední dokončený krok: 17 — money + security APPROVE (kroky 1–6, 7–13), opravy 68ea3de + e441105, tester 1202 testů, pr-reviewer opravy DoD
- rozpracovaný soubor + řádek: —
- další krok: fáze 1 hotová, další: fáze 2. Před merge: e2e event-create.spec.ts proti testovací Supabase + ruční scénář PHASE_1_TEST.md v preview; migrace 0003 poběží v produkčním buildu
## Plán (aktivní) — kroky viz PHASE_1.md
- [x] A: 1–3  - [x] B: 4–6 (+ audit)  - [x] C: 7–10  - [x] D: 11–13 (+ audit)
- [x] E: 14–15 UI + seed  - [x] 16 tester + PHASE_1_TEST.md + screenshoty  - [x] 17 pr-reviewer + PR
## Mapa poznání (F1)
- lib/payments/{stripe,connect,requirements,stripe-events}.ts: gateway + fake, Express účet, sync stavu mimo tx, webhook
- app/api/webhooks/stripe/connect/route.ts: Connect webhook (public výjimka č. 11)
- lib/events/{service,publish,slug,venues,summary,status,tabs}.ts, lib/inventory/capacity.ts, lib/pricing/waves.ts (selectActiveWave), lib/promo/service.ts, lib/contracts/*, lib/storage/*
- lib/money/{bps,promo}.ts: applyBps half-up, computePromoDiscount (největší zbytek)
- lib/validation/{events,ticket-types,price-waves,promo-codes,form}.ts, lib/time/{prague,format}.ts
- app/(admin)/admin/[orgSlug]/events/** + settings/{payments,contracts}; components/events/*, components/forms/*
- drizzle/0003_contracts_stripe_status.sql: stav Stripe, contract_acceptances (RLS), sort vln, CHECK cen
- /_dev/ui/events?view=… náhledy; e2e/event-create.spec.ts; docs/phases/phase1-screens
## Invarianty (aktivní)
- neplatný Origin/Sec-Fetch-Site → nikdy verifyOtp, jen 303 /login?error=expired
- text chyby jen z enumu v cs.ts, ?error= se nevypisuje, neznámý → callback
- magic link stejný výsledek pro existující i neexistující e-mail; no_account až po prokázání e-mailu a po signOut
- každá stránka pod [orgSlug] má guard s rolemi jako menu; staff nemá settings/*
- /_dev/ui v produkci 404; žádné shadcn šedé; textové dvojice kontrast ≥ 4,5
- (F0) guard-first, brand literál jen v brand.ts, audit-coverage, no-signup
## Úkoly fáze 0 (hotové)
- PR #1 sloučen; podrobnosti v git log a docs/phases/PHASE_0_PR.md
## Invarianty fáze 0
- každá tabulka public má RLS; anon 0 řádků; člen A nevidí B
- server action / route handler: první řádek require*, druhý Zod
- účet bez řádku v users neprojde guardem; ne-člen → notFound
- pozvánka: jen hash tokenu, 7 dní, souběžný accept = 1 úspěch
- org má vždy ≥1 ownera (SELECT … FOR UPDATE nad memberships); admin mutace = 1 audit řádek ve stejné tx
- žádné auth.signUp, OTP shouldCreateUser:false, service role jen v env.ts + supabase-admin.ts
- peníze integer haléře, procenta integer bps
## Mapa poznání
- docs/SPEC.md: závazná specifikace (§3 Stripe, §4 doklady, §5 schéma, §6 kapacita, §7 QR, §8 tracking, §9 role, §11 fáze, §12 workflow)
- docs/phases/PHASE_0.md: zadání fáze 0 (scaffold, DB, auth, role, admin)
- docs/phases/PHASE_0_TEST.md: testovací scénář fáze 0 pro člověka
- CLAUDE.md: pravidla projektu a flow
- prostředí: Node 24, pnpm 11, `gh` chybí, `python3` wrapper v ~/bin rozbitý (použij `py`)
- lib/db/schema/* (9 souborů: index, enums, _helpers, auth, identity, events, orders, billing, system): 28 tabulek, složené FK (event_id, organization_id) → events(id, organization_id)
- drizzle/0000_init.sql + drizzle/0001_rls.sql: 0001 je custom, app.* funkce SECURITY DEFINER
- lib/db/types.ts: AnyDb / AnyTx (typy pro Drizzle transakce a DB v guardech a service vrstvě)
- test/db/pglite.ts: PGlite testová DB, helper asUser pro RLS testy
- lib/auth/guards.ts: createGuards (DI); requireAuthenticated / requirePlatformAdmin / requireAnyMembership / requireOrgRole / requireOrgRoleBySlug / requireDoor / requireAuthSession
- proxy.ts: Next 16, kontroluje jen přihlášení (role hlídá guard)
- test/static/guard-first.test.ts: AST test guard-first, max 6 výjimek `// public:`
- test/static/audit-coverage.test.ts, env-contract.test.ts, no-signup.test.ts, no-secret-logging.test.ts, brand.test.ts: statické invarianty fáze 0
- app/auth/confirm/verify/route.ts: POST potvrzení magic linku, Origin povinný
- lib/invitations/* (tokens, create, accept, revoke, lookup, state, actions; invitations.test.ts): token_hash, atomický claim, 7 dní
- lib/email/* (send.ts, types.ts, email.test.ts): transport resend | outbox
- lib/audit/record.ts: zápis audit_log řádku (ve stejné tx jako mutace)
- lib/orgs/* (organizations, members, org-admin, form, state; testy): členství, FOR UPDATE invariant ownera
- lib/money/{parse,format}.ts: parsování Kč a procent bez float, formátování; zaokrouhlení jen v lib/money
- lib/validation/org.ts: Zod schémata organizací (strop fee_fixed 1000 Kč)
- app/(admin)/admin/platform/** + components/platform/*: platform admin (úkol 6)
- app/(admin)/admin/[orgSlug]/** : org admin, nastavení, členové, přepínač organizací (úkol 7)
- lib/seed/* + scripts/seed.ts: idempotentní seed, běží s `--conditions=react-server`
- e2e/invite-flow.spec.ts: e2e pozvánky přes outbox, jen localhost a testovací Supabase
- app/globals.css: Tailwind v4 @theme inline, shadcn-neutral oklch (před UI krokem 1)
- components/ui/: button cva, card/input/label/table; dialog/dropdown/select dosud nepoužité
- app/(scanner)/scan/layout.tsx: requireAnyMembership (owner/staff/door); requireDoor až F4
- app/(admin)/admin/[orgSlug]/layout.tsx: guard owner/staff, přepínač <details>, nav
- app/login/*: heslo + magic link; lib/auth/redirect.ts safeNext default /admin
- test/static/brand.test.ts: literál značky jen v brand.ts; guard-first: public výjimky 4/6
- docs/legal/*.md: H1 + blockquote „Verze X, platná od [DATUM]"
- Next: složka `_x` je private → /_dev přes `%5Fdev`
- app/globals.css (po UI): hex tokeny, `bg-accent`=ultramarín, shadcn šedé + `dark:` zakázané testem
- lib/design/contrast.ts + test/static/design-tokens.test.ts: WCAG kontrast + zákaz šedých tříd
- components/ui/: badge(EventStatusBadge), logo(onDark), empty-state, kpi-card, poster-card, event-grid; Button default 48/sm 44/icon 44
- lib/config/dev-tools.ts isDevToolsEnabled; app/%5Fdev/ui prerender → VERCEL_ENV v době buildu
- lib/config/operator.ts (vše null), lib/legal/load.ts (whitelist, sekce „pro vývoj" vyřazené), components/legal/legal-document.tsx
- lib/admin/nav.ts + components/admin/* (AdminShell); členové /admin/{slug}/settings/members; test/static/org-admin-guards.test.ts
- lib/auth/login-error.ts (expired/callback/no_account), components/auth/{check-email,login-error-alert}.tsx, lib/auth/resend-countdown.ts
- lokální dev bez DB: .claude/launch.json „dev-ui" (falešné env, necommitovat); admin/scan jen přes /_dev/ui náhledy
## Hotové úkoly
- [2026-11-26] příprava repozitáře → hotovo
- [2026-11-27] rozpad fáze 0 (architect) → plán 8 úkolů
- [2026-11-27] úkol 1 Scaffold → hotovo (commity v rozsahu 871bf9b..34aecf8)
- [2026-11-27] úkol 2 Schéma DB → 2 kola audit money + security OK (commity v rozsahu 871bf9b..34aecf8)
- [2026-11-27] úkol 3 RLS → APPROVE, opravy default ACL jen pro postgres (852cb16)
- [2026-11-27] úkol 4 Auth jádro → proxy, guardy, login heslo + magic link, callback; opravy 3d1f2c4, 7f0ac74
- [2026-11-27] úkol 5 Audit + e-mail + pozvánky → security OK (0e79158, opravy 34aecf8)
- [2026-11-28] úkol 6 Platform admin → security APPROVE, money po opravách (strop fee_fixed 1000 Kč, plátce DPH vyžaduje DIČ) (commity viz `git log main..HEAD`)
- [2026-11-28] úkol 7 Org admin → security APPROVE, přepínač, members, last-owner invariant (dcad2df)
- [2026-11-28] úkol 8 Seed + e2e + README → security po opravách (redirect URL bez *.vercel.app, náhodné heslo v e2e, e2e jen localhost) (92a07b3, 0c01c47)
- [2026-11-28] tester → audit-coverage, env-contract, testy guardů, PHASE_0_TEST.md; 512 testů zelených (e3d5a9e)
- [2026-11-28] pr-reviewer → REQUEST CHANGES jen kvůli checkpointu; čeká na APPROVE po aktualizaci
- [2026-12-02] fáze UI (tokeny, komponenty, storefront, právní stránky, admin shell, scanner kostra, login UX) → security APPROVE ×2, pr-reviewer APPROVE

## Otevřené otázky / blokery
- finální název produktu (brand config), výše provize, refund policy, obchodní podmínky
- rizika pro fázi 1:
  - globální REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC: nové SQL funkce potřebují explicitní GRANT
  - každá nová tabulka potřebuje RLS (test to kontroluje)
  - webhook Stripe bude potřebovat další výjimku `// public:` (limit 6 v guard-first testu)
  - poplatky do application_fee jen přes lib/money
  - Vercel preview a produkce sdílejí DB (oddělit až ve fázi 7)
- P3 (odloženo): login heslem dál ukazuje no_account jen po platném hesle; 60 s cooldown jen v klientu (rate limit F7)
