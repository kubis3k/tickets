/flow UI základ — design systém, layouty a UX podklady

Kontext: livedrop.cz běží (fáze 0 + PR #2 a #3 v main). Nejdřív `git checkout main && git pull`. Pracuj na nové branchi `ui-foundation`, na konci PR do main se scénářem pro ruční test. Nic nepushuj přímo do main.

Cíl: aby každá další obrazovka vznikala rovnou ve správném stylu a struktuře. NEstavíš nové funkce z dalších fází (akce, checkout, scanner logiku), jen základ, kostry a opravy z UX auditu.

## 1. Ulož UX podklady do repa
Vytvoř `docs/UX.md` z obsahu v příloze níže (sekce „PŘÍLOHA: docs/UX.md") beze změn. Do `CLAUDE.md` přidej pravidlo: „Struktura obrazovek, cesty a flow podle `docs/UX.md`, vzhled podle `docs/DESIGN.md`." Do `docs/DESIGN.md` doplň: scanner (`/scan`) má tmavé pozadí kvůli tmě v klubu, je to jediná tmavá obrazovka kromě nákupní lišty.

## 2. Design tokeny a fonty (první, než sáhneš na jakoukoli obrazovku)
- `app/globals.css`: nahraď výchozí šedé shadcn proměnné tokeny z `docs/DESIGN.md` §2 (ink, paper, canvas, line, line-strong, muted, muted-2, accent, accent-soft, lime, warn, danger, success). Namapuj je i na shadcn role (`--primary` = ink, `--ring` = accent, `--border` = line…), ať stávající komponenty fungují.
- Fonty Barlow Condensed (700/800) a Inter (400–700) přes `next/font/google` v `app/layout.tsx` (self-hosted, žádné volání Googlu za běhu). Utility třída `font-display` = Barlow Condensed, uppercase, line-height 0.95–1.
- Radius, rozestupy, stíny podle §4. Dotykové cíle min. 44×44.

## 3. Komponenty `components/ui/`
Přestyluj podle `DESIGN.md` §5: Button (primary ink, secondary s okrajem line-strong, CTA lime na tmavém), Input + Label (48 px, label nad inputem, focus ring accent 2 px), Card, Badge/Pill (stavy akce: Koncept, V prodeji, Vyprodáno, Proběhlo, Zrušeno), Logo (ultramarínový čtverec r7, bílá šipka dolů, limetková tečka + „LIVEDROP" display 800, název z `brand.ts`), EmptyState (věta + jeden krok), KPI karta. Přidej stránku `/_dev/ui` (jen mimo produkci) se všemi komponentami a stavy pro vizuální kontrolu.

## 4. Kostry layoutů (route groups už existují)
- **Storefront `(storefront)`:** hlavička (logo vlevo, „Moje vstupenky" vpravo — zatím odkaz na `/moje-vstupenky` se stránkou „Brzy"), patička (Obchodní podmínky, Ochrana osobních údajů, Cookies, Kontakt, „Pro pořadatele" = mailto). Homepage `/` = katalog akcí: zatím prázdný stav „Brzy tu budou akce" (žádná data se netahají, akce vzniknou ve fázi 1–2), ale mřížka plakátů 4:5 připravená jako komponenta s mock daty na `/_dev/ui`.
- **Právní stránky** `/obchodni-podminky`, `/ochrana-udaju`, `/cookies`, `/kontakt`: render markdownu z `docs/legal/` (01_VOP_ZAKAZNICI, 04_ZASADY_OU, 05_COOKIES) s verzí a datem účinnosti nahoře. Kontakt = údaje provozovatele z configu (zatím placeholder TBD, protože s.r.o. ještě neexistuje).
- **Admin `/admin/[orgSlug]`:** layout podle `docs/features/ADMIN_PORADATEL.md` §1 — levé menu (Přehled, Události, Objednávky, Statistiky, Scanner, Promotéři, Marketing, Zákazníci, Vyúčtování, Nastavení), přepínač organizace jako dropdown nahoře, uživatel + odhlásit vpravo nahoře. Na mobilu spodní lišta (Přehled, Události, Objednávky, Scanner, Více). Položky, které ještě nemají stránku, ukazují EmptyState „Přijde ve fázi X" (ne 404). Stávající Členové a Nastavení zařaď pod Nastavení. Cesty v adminu anglicky (`events`, `orders`, `customers`, `stats`, `marketing`, `settlements`, `settings`).
- **Platform admin `/admin/platform`:** stejný layout s vlastním menu (Organizace, Uživatelé).
- **Scanner `/scan`:** tmavá kostra (pozadí ink, horní lišta: název akce, stav online/offline). Bez logiky skenování.

## 5. Opravy z UX auditu
1. **Login `/login`** (zóna auth → T4, security-auditor povinně): primárně e-mail + „Poslat přihlašovací odkaz", heslo schované pod odkazem „Přihlásit heslem". Po odeslání obrazovka „Zkontroluj e-mail" s adresou a tlačítkem „Poslat znovu" aktivním až po 60 s. Logika auth beze změny.
2. **Chyby přihlášení:** místo jedné obecné hlášky rozliš přes `?error=`: `expired` (odkaz vypršel nebo byl použit → „Pošli si nový"), `callback` (obecná), `no_account` (e-mail nemá přístup do administrace). Každá = věta + jeden krok.
3. **`/auth/confirm/verify`:** při neplatném Origin nevracet holou 403. Přesměrovat (303) na `/login?error=expired`. Bezpečnostní kontrola Origin + Sec-Fetch-Site zůstává, jen místo prázdné odpovědi redirect. Doplň test.
4. **Po přihlášení** vždy na `next` nebo `/admin` (ověř, že se nikdo nevrací na `/`).

## 6. Rozhodnutí (zapiš do `docs/DECISIONS.md`)
- Přihlášení zákazníků (`/moje-vstupenky`) bude oddělené od přihlášení týmu; callback nesmí odhlašovat zákazníka bez řádku v `users`. Implementace ve fázi 3, teď jen zápis.
- Katalog na homepage: jen zveřejněné akce v prodeji a „Brzy v prodeji" (zveřejněné bez aktivní vlny).
- Profil pořadatele `/{org}` je ve v1 (fáze 2).
- Připomínka den před akcí = transakční e-mail, fáze 3 (doplň do SPEC §1 v1).
- Owner a staff smí otevřít scanner i bez role door.
- Tmavý režim adminu až po v1.
- Pokladna = `/checkout/{reservationId}` (ne `/checkout` bez parametru), objednávka `/objednavka/{id}`. Uprav SPEC §10.

## 7. Hotovo když
- Žádná obrazovka nepoužívá výchozí šedé shadcn barvy; Barlow + Inter se načítají; `/_dev/ui` ukazuje všechny komponenty.
- Storefront má hlavičku, patičku a fungující právní stránky; admin má menu na desktopu i mobilu.
- Login flow podle §5, testy prošly (`pnpm test`, typecheck, lint), kontrast WCAG AA.
- PR obsahuje screenshoty (mobil 390 px + desktop 1440 px) pro: `/`, `/login`, „Zkontroluj e-mail", `/admin/{org}`, `/obchodni-podminky`, `/scan`, `/_dev/ui`, a testovací scénář pro mě.

---

## PŘÍLOHA: docs/UX.md

# Livedrop — UX a flow mapa

Tři produkty, tři uživatelé: **veřejný web** (kupující na mobilu), **pořadatelský portál** (pořadatel a tým na notebooku i mobilu), **check-in scanner** (dveřník u vstupu, tma, fronta). Vzhled řeší `docs/DESIGN.md`, tento dokument strukturu a chování. Promotérský portál a platform admin mimo tento dokument.

## Principy
1. Nákup do 60 s na mobilu: od detailu akce k zaplacení max. 2 obrazovky, bez registrace, Apple Pay / Google Pay první.
2. Jedna hlavní akce na obrazovku (storefront: lime CTA na tmavé liště; admin: jedno primární tlačítko vpravo nahoře).
3. Stav vždy viditelný: zbývající čas rezervace, „Živě · aktualizováno HH:MM", online/offline + počet skenů ve frontě.
4. Chyba = věta + jeden další krok, česky, bez kódů.
5. Poctivý prodej: žádné falešné odpočty ani falešná vzácnost.

## Role
| Role | Zařízení | Potřeba | Přístup |
|---|---|---|---|
| Kupující | mobil, často in-app prohlížeč Instagramu | rychle koupit, mít lístek po ruce | bez účtu, e-mail |
| Owner | notebook i mobil | prodeje, úprava akce, peníze | heslo / magic link |
| Staff | notebook | akce, objednávky, reporty | bez refundů a nastavení |
| Door | vlastní mobil | sken, poznat problém | jen `/scan` |

Storefront musí fungovat v in-app prohlížeči IG (žádné popupy pro platbu). Admin responzivní, ne mobile-first (na mobilu přehled, objednávky, hledání zákazníka). Scanner mobile-only, tmavý, výsledek čitelný na délku paže.

## Veřejný web
| Cesta | Obrazovka | Obsah | Fáze |
|---|---|---|---|
| `/` | Katalog akcí | mřížka plakátů 4:5, filtr město / datum, řazení podle data, 1 zvýrazněná akce | 2 |
| `/{org}` | Profil pořadatele | logo, popis, nadcházející a proběhlé akce | 2 |
| `/{org}/{akce}` | Detail akce | plakát, hlavička, fakta, line-up, popis, výběr vstupenek, kód, Dobré vědět, sticky nákupní lišta | 2 |
| `/checkout/{rezervace}` | Pokladna | odpočet 10 min, e-mail, jména, 18+, souhlasy, Payment Element | 2 |
| `/objednavka/{id}` | Potvrzení a vstupenky | stav platby, QR, Wallet, PDF, doklad, převod, nabídka účtu; přístup podepsaným odkazem | 2–3 |
| `/moje-vstupenky` | Účet zákazníka | vstupenky, magic link, bez hesla | 3 |
| `/vstupenka/prevzit/{token}` | Převzetí převodu | nový držitel potvrdí jméno, dostane QR | 3 |
| `/obchodni-podminky`, `/ochrana-udaju`, `/cookies`, `/kontakt` | Právní | text z `docs/legal/` s verzí | 2 |

Hlavička: logo, „Moje vstupenky". Patička: právní stránky, kontakt, „Pro pořadatele".

## Pořadatelský portál
| Cesta | Obrazovka | Obsah | Fáze |
|---|---|---|---|
| `/admin/{org}` | Přehled | KPI dnes / 7 dní, nejbližší akce s kapacitou, feed objednávek, upozornění | 2 |
| `/admin/{org}/events` | Události | Aktivní / Proběhlé / Koncepty, plakát, datum, prodáno z kapacity, obrat, stav | 1 |
| `/admin/{org}/events/new` | Průvodce akcí | Základ → Vstupenky → Nastavení → Kontrola, průběžně koncept | 1 |
| `/admin/{org}/events/{id}` | Detail akce | Přehled, Údaje, Vstupenky, Objednávky, Statistiky, Promotéři, Check-in, Historie | 1–6 |
| `/admin/{org}/orders` | Objednávky | hledání e-mail / jméno / číslo, detail v postranním panelu | 2 |
| `/admin/{org}/customers` | Zákazníci | adresář, souhlas, export | 6 |
| `/admin/{org}/stats` | Statistiky, Porovnání | tabulka akcí, porovnání 2–4 akcí podle dnů do akce | 6 |
| `/admin/{org}/marketing` | Marketing | Pixel / CAPI, UTM odkazy, QR, opuštěné košíky | 5 |
| `/admin/{org}/settlements` | Vyúčtování | průběžné a finální, provizní faktury, výplaty, export | 6 |
| `/admin/{org}/settings` | Nastavení | organizace, branding, tým, Stripe, smlouvy | 0–1 |

Desktop: levé menu. Mobil: spodní lišta (Přehled, Události, Objednávky, Scanner, Více). Globální hledání akce / objednávky / zákazníka. Scanner dostupný i ownerovi a staffu.

## Scanner
| Cesta | Obrazovka | Obsah | Fáze |
|---|---|---|---|
| `/scan` | Výběr akce | přiřazené akce (dnes nahoře), stav stažení, Stáhnout pro offline; jedna akce = rovnou sken | 4 |
| `/scan/{akce}` | Skenování | kamera na celou plochu; nahoře akce, online/offline, fronta; dole odbaveno / prodáno, Hledat, Světlo; výsledek přes celou obrazovku 1,5 s | 4 |
| `/scan/{akce}/hledat` | Ruční hledání | jméno, e-mail, kód; tlačítko Odbavit | 4 |
| `/scan/{akce}/historie` | Moje skeny | posledních 50, stav sync, vrácení omylu (jen owner) | 4 |

Instalovatelná PWA, Wake Lock, tmavé pozadí.

## Flow: nákup
1. Vstup (IG, odkaz promotéra, katalog; UTM a kód se uloží) → Detail akce → výběr vstupenek v nákupní liště.
2. Pokračovat → atomická rezervace. Vyprodáno → kategorie zhasne, ostatní zůstanou, zpět na výběr.
3. Pokladna `/checkout/{rezervace}`, rezervace 10 min. Vypršení → kapacita se uvolní, zpět na výběr s větou.
4. Platba (Apple Pay, Google Pay, karta). Zamítnuta → rezervace drží, „zkus jinou kartu", zpět na platbu.
5. Úspěch → `/objednavka/{id}` + e-mail do 1 min.
6. E-mail zadán a nezaplaceno → po 1 h e-mail s odkazem zpět na stejnou pokladnu.

## Flow: po nákupu
- Doručení: `/objednavka/{id}` („Máš to!", QR pod sebou, Wallet, PDF, doklad) + e-mail s PDF a dokladem; pod vstupenkami jedna nenásilná nabídka účtu; den před akcí transakční připomínka s QR a časem dveří.
- Ztracená vstupenka: „Moje vstupenky" → e-mail → magic link → všechny objednávky na ten e-mail; neznámý e-mail → kontakt na pořadatele.
- Převod (jen když akce povolí, do uzávěrky): Převést → jméno + e-mail → varování „Tvůj QR přestane platit" → nový držitel přes `/vstupenka/prevzit/{token}` → původní vidí „Převedeno na Jan N., datum"; po uzávěrce tlačítko šedé s větou do kdy.
- Refund self-service není ve v1: „Napiš pořadateli" + pravidla z VOP; zrušená akce = e-mail všem + banner se stavem refundu.

## Flow: pořadatel
- Jednou: pozvánka → heslo → Přehled s checklistem (Fakturační údaje, Napojit Stripe, Logo, První akce). Bez Stripe jde akce uložit, ne zveřejnit.
- Průvodce: (1) Základ: název, časy, místo, plakát 4:5 s ořezem, popis, line-up; (2) Vstupenky: kategorie (DPH 12 % předvyplněno) a vlny (cena, od–do nebo do X ks), souhrn kapacity a max. tržby; (3) Nastavení: jména, 18+, převody + uzávěrka, max. ks, promo kódy; (4) Kontrola: náhled mobil i desktop, seznam chyb s odkazy, Uložit koncept / Zveřejnit / Naplánovat. Po zveřejnění: odkaz, Kopírovat, QR, UTM odkaz.
- Během prodeje: živý přehled; „nemám lístek" → hledání e-mailu → Znovu poslat (1 klik); změna ceny/kapacity nemění prodané, kapacita pod prodané se odmítne s větou; refund jen owner (celá objednávka / vybrané vstupenky, potvrzení s částkou a dopadem na provizi).
- Po akci: přesun do Proběhlé, odbaveno vs. prodáno, vyúčtování s fakturou a datem výplaty, export CSV + ZIP jedním tlačítkem.

## Flow: check-in
Dveřník čte barvu, ne text.
1. Sken QR → ověření podpisu. Neplatný podpis → ČERVENÁ.
2. Stav vstupenky (online server, offline místní seznam). Ruční hledání vede do stejného kroku.
3. Výsledek přes celou obrazovku: ZELENÁ vstup (vibrace, zvuk) · ORANŽOVÁ už uvnitř (čas a zařízení 1. skenu, např. „odbaveno 21:43, Vstup B") · ČERVENÁ zrušená / převedená / cizí.
4. Offline: horní lišta oranžová s počtem čekajících skenů, po připojení se odešlou, konflikty dvou zařízení vidí owner v detailu akce → Check-in.
5. Bez staženého seznamu scanner varuje, že offline pozná jen podpis, ne duplicitu.
