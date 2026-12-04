# Livedrop — design systém

> Zdroj pravdy pro vzhled. Návrh obrazovek: https://claude.ai/artifact/W39sLhyEMgSFzBkyeFEzvG (řádek **v2** je platný, v1 jen pro srovnání).
> Implementace: tokeny jako CSS proměnné v `app/globals.css`, komponenty v `components/ui/` (shadcn/ui přestylované podle tohoto dokumentu).

## 1. Princip

Světlý, čistý základ s jedním **fialovým akcentem**. Energii dodávají **plakáty akcí**, měkké stíny karet a tučný Inter v nadpisech. Jediný tmavý prvek storefrontu je **nákupní lišta** s fialovým tlačítkem, aby bylo jasné, kam kliknout. Scanner má vlastní tmavou paletu `night*`.

Inspirace: GateUP (světlý povrch, fialový akcent, pilulková tlačítka, karty bez okrajů), dále DICE (plakát, sticky nákup, krátká pravidla), GoOut (tabulka faktů), Shotgun (popis kategorií). Nekopírujeme barvy ani prvky Eventlooku (oranžová).

## 2. Barvy

| Token | Hex | Použití |
|---|---|---|
| `ink` | `#181129` | Text, tmavá nákupní lišta, karta vstupenky |
| `paper` | `#FFFFFF` | Pozadí storefrontu, karty |
| `canvas` | `#F7F7FC` | Pozadí pokladny a adminu, info bloky |
| `line` | `#ECEAF4` | Oddělovače, okraje tabulek a inputů v klidu |
| `line-strong` | `#DAD6E6` | Okraje inputů a sekundárních tlačítek |
| `muted` | `#5E5873` | Sekundární text |
| `muted-2` | `#6E6880` | Vyprodané položky, placeholdery |
| `accent` | `#8B00FF` | Fialová: primární tlačítka, datum akce, odkazy, ikony, aktivní stav v adminu, tečka v logu, grafy. Bílý text na ní má kontrast min. 4,5 : 1 |
| `accent-soft` | `#F3E8FF` | Pozadí aktivní položky menu, ikon, štítků „další vlna" a „nové" (text `accent`) |
| `warn-bg` / `warn-fg` | `#FFF6E8` / `#5A3A00` | Právní upozornění |
| `danger` | `#B4441C` | „Posledních X ks", chyby |
| `success` | `#3FAE2A` | Živý indikátor, stav „V prodeji", Online ve scanneru (`success-bg` `#E6F8D0` / `success-fg` `#2F5A00`) |
| `night` | `#12051F` | Pozadí scanneru |
| `night-surface` | `#1D0C2E` | Plochy scanneru |
| `night-raised` | `#26123A` | Panely a karty scanneru |
| `night-muted` | `#B9B0CC` | Sekundární text na `night` a `night-raised` |
| `kpi-tint-1..4` | `#B152FF` / `#E0459F` / `#3B82F6` / `#3FAE2A` | Jen jako tónované pozadí KPI karet adminu (radial gradient 24 % opacity, čtverec ikony 16 %). **Nikdy pro text ani ikony** (hlídá test) |
| `accent-night` | `#B152FF` | Akcent na `night` (ikony, zvýraznění). **Nikdy jako text na `night-raised`** (kontrast 4,49 : 1) |

Kontrast textu min. 4,5 : 1 (hlídá `test/static/design-tokens.test.ts`). Barvy se nerozlišují jen odstínem.

## 3. Typografie

| Role | Font | Styl |
|---|---|---|
| Display (název akce, nadpisy sekcí, ceny, logo, čísla KPI) | **Space Grotesk** 700 (utilita `font-display`) | Bez versálek, řádkování 1,05, prostrkání -0,02 em |
| UI a text | **Inter** 400/500/600/700 | Normální |

Velikosti (mobil): název akce 40/1,05 · nadpis sekce 24–26 · cena 24–28 · CTA 14–16 · tělo 14–16 · popisky 12–13.
Hero nadpis 40 mobil / 64–72 desktop, nadpis sekce 40 / 48. Fonty přes `next/font/google` (self-hosted, žádné volání Google při načtení — GDPR).

## 4. Tvary, stíny a rozestupy

- Radius: karty 16, plakát 18, inputy 12, **tlačítka pilulka (9999)**, nákupní lišta nahoře 22
- Rozestupy: 4 / 8 / 12 / 16 / 20 / 26 px, okraj mobilu 16
- Dotykové cíle min. **44 × 44**
- Stíny: `shadow-card` `0 12px 32px rgba(40,20,80,.08)` pro karty (karty bez okraje) a `shadow-glow` `0 10px 30px rgba(139,0,255,.22)` jen pro primární tlačítko. Jiné stíny se nepoužívají.

## 5. Komponenty

| Komponenta | Pravidla |
|---|---|
| **Logo** | Wordmark z `brand.name`, malá písmena (CSS `lowercase`), Space Grotesk 700, horní index = tečka/kroužek v `accent` (na tmavém `accent-night`). `aria-label` = `brand.name`. Bez čtverce a šipky |
| **Tlačítko primární** | Pilulka, `accent`, bílý text 700 14, `shadow-glow`, min. výška 44 |
| **Tlačítko sekundární** | Pilulka, bílé, okraj `line-strong`, text 500 |
| **Plakát akce** | Poměr **4:5**, radius 18, `shadow-card`, vpravo dole kulatá bílá tlačítka Uložit / Sdílet (44 px) |
| **Hlavička akce** | Datum (accent, 14, 600) → název (display 40) → místo (600 16) → adresa + odkaz na mapu |
| **Tabulka faktů** | Rámeček `line`, řádky klíč (muted) / hodnota (600): dveře, vstupné, věk, pořadatel |
| **Line-up** | Kruhové fotky 68 px + jméno. Headliner tučně |
| **Karta vstupenky** | Název + popis + cena (display). Stavy: *vybraná* (okraj 2 px `accent`), *běžná* (`shadow-card`, bez okraje), *vyprodaná* (pozadí `canvas`, šedý text, štítek). Štítek „Další vlna X Kč" = `accent-soft` + text `accent`. Stepper 44 px, + aktivní = `accent` |
| **Kód** | Sbalený řádek s čárkovaným okrajem „Máš kód od promotéra?" → po kliknutí input |
| **Dobré vědět** | 3–4 řádky s ikonou v accent, lidský jazyk |
| **Hlavička storefrontu** | Bílá, spodní linka `line`. Logo vlevo, navigace „Domů“ a „Akce“ uprostřed od `sm` (600 14, `muted`, aktivní `ink`), vpravo sekundární pilulka s ikonou User: „Přihlásit“ (nepřihlášený, → `/ucet/prihlaseni`) nebo „Účet“ (přihlášený, → `/ucet`; stav jen ze session, bez DB dotazu), pod `sm` jen ikona 44 px s `aria-label`, a primární pilulka „Najít akci“ se září. Na 390 px nesmí přetékat. Bez přepínače režimu |
| **Hero** | Plná šířka, gradient zleva `hero-from` → `hero-via` → `hero-to` (jediná výjimka z plochých barev), tenké kruhy `paper` 15 % jen jako obrys (aria-hidden). Kontejner max 1120, dvě kolony: vlevo plakát 5:4 radius 28 (`poster-from` → `night`, obří písmeno značky 35 %, natočená bílá karta vpravo nahoře), vpravo eyebrow, nadpis display, text 18, dvě pilulky (bílá s `ink` + šipka; obrysová bílá 1,5 px). Pod `md` plakát skrytý, tlačítka na plnou šířku |
| **Hero s plakátem** | Je-li doporučená akce (`lib/config/featured-events.ts`), vlevo místo karty s písmenem plakát 4:5 (šířka 320/360) radius 28, `shadow-card-lg`, `priority`; natočená bílá karta nese datum („pá 21. 5. 2027", `muted` 12) a název (700 14). Bez akce zůstává původní karta |
| **Karta doporučené akce** | Sekce „Co se blíží": plakát 4:5 radius `poster` (~1/3 šířky) + bílý panel radius 20 `shadow-card` s datem (`accent`), názvem display, údaji datum/místo/adresa/předprodej. Bez `ticketsUrl` neaktivní pilulka „Předprodej brzy" (`canvas`, okraj `line-strong`, ne odkaz); s ním pilulka „Vstupenky" → externí odkaz `rel="noopener"` |
| **Stat bar** | Bílá karta radius 24, `shadow-card`, přesahuje hero (-48 px), 3 sloupce oddělené linkou `line` (pod `md` vodorovně). Ikona 44 px v kruhu `accent-soft`, titulek 600 16 `ink`, popis 13 `muted` |
| **Eyebrow** | Versálky, 12, 700, prostrkání 0,15 em, `accent` (v hero bílý na pilulce `paper` 15 % s okrajem 30 %) |
| **Sekční hlavička** | Eyebrow, nadpis display 40/48 `ink`, vpravo `muted` text 15 (max 360) |
| **Jak to funguje** | Panel `canvas` radius 32, padding 64, centrovaný eyebrow a nadpis, 3 bílé karty radius 20 (`shadow-card`): kruh `accent` 44 s bílou ikonou, číslo 01–03, titulek display 20, popis 15 `muted` |
| **Banner pořadatele** | Hero gradient, radius 32, kruh vpravo, bílá pilulka s `ink` textem → kontakt (bez registrace pořadatelů) |
| **Patička storefrontu** | `night`, bílé odkazy, nadpisy sloupců versálky `night-muted`, dole linka `paper` 10 % a ©. Sloupec Vstupenky má „Přihlášení zákazníka“, sloupec Pořadatel „Pro pořadatele“ a „Přihlášení pořadatele“ (`/login`) |
| **Přihlášení** | Fialový čtverec 48 (radius 14, `shadow-glow`) s písmenem značky, nadpis display 32, karta radius 20 se `shadow-card-lg`. Disabled primární tlačítko: `line-strong` + `muted`, bez záře |
| **Obrazovky účtu** (`/ucet/*`) | Stejně jako Přihlášení: pozadí `canvas`, centrovaný blok, fialový čtverec 48 s ikonou, nadpis display 32 malými písmeny, karta radius 20 `shadow-card-lg`, pole podle Formulářů, primární pilulka na plnou šířku. Registrace má jen jméno, e-mail a souhlas (heslo až po potvrzení e-mailu). Tlačítko při odesílání „Odesílám…“ (`aria-busy`), chyba pod poli s fokusem a `aria-invalid` na polích. Pod kartou odkaz na druhou obrazovku („Ještě nemáš účet? Zaregistruj se“ / „Už máš účet? Přihlas se“). „Zkontroluj e-mail“ ve stejné kartě. Přehled `/ucet`: karta s jménem a e-mailem, prázdný stav vstupenek, sekundární „Odhlásit se“, smazání účtu jako sbalená sekce s potvrzením napsáním e-mailu (tlačítko `danger` obrys) |
| **Nákupní lišta** | Sticky dole, `ink`, radius nahoře 22, vlevo počet + cena (display, bílá), vpravo CTA `accent` s bílým textem |
| **Formuláře** | Label nad inputem (600 13), input 48 px, radius 12, okraj `line-strong`, focus ring accent 2 px |
| **Vstupenka (QR)** | Tmavá hlavička `ink` s „VSTUPENKA 1/2" a názvem display, QR na bílé, perforace (čárkovaná linka), mřížka údajů |
| **Admin shell** | Desktop `lg`: levý panel 264 px (`paper`, pravá linka `line`): logo → **karta uživatele** (`canvas`, radius 16, p 16, avatar 40 `accent` s bílým písmenem, jméno 600 15, role `muted` 13: Vlastník / Tým / Vstup / Platform admin) → pole **Aktivní firma** (rámeček `line-strong`, radius 12, výška 48, plovoucí štítek 12 `muted` na hraně, chevron; jen org admin) → navigace (položka výška 44, radius 12, ikona 20 `muted`, text 15; aktivní `accent-soft` + `accent` 600). Horní lišta obsahu bez pozadí, vpravo avatar 40 (cíl 44) s menu (jméno, e-mail, Odhlásit). Mobil: bílá hlavička (logo, kompaktní přepínač org jako pilulka, avatar) + spodní lišta 4 + „Více". Obsah max 1160. Sbalení panelu nemáme |
| **Hlavička stránky adminu** (`PageHeader`) | Nadpis display 36 (32 mobil), pod ním drobečky 14 (předchozí odkaz `accent` 500, aktuální `muted`, oddělovač •), vpravo slot pro akce. Místo drobečků smí být `subtitle` (Přehled: název organizace + „● Živě · aktualizováno HH:MM", tečka `success`) |
| **Segmentový přepínač** | Pilulky v rámečku `line-strong` na `paper`, aktivní `canvas` + 600, `radiogroup` se šipkami, min. výška 36 (malý 32 v kartě grafu). Zatím jen klientský stav |
| **Dashboard KPI karta** | `paper`, radius 20, `shadow-card`, v pravém horním rohu radial gradient z `kpi-tint-*` (utilita `kpi-glow` + `--glow`). Štítek versálky 12 `muted` s prostrkáním 0,12 em, vpravo čtverec 36 radius 12 s tónem a ikonou `ink`, číslo display 36, vysvětlivka 13 `muted`, dole `aria-hidden` místo na sparkline. Jemný přechod je výjimka z „žádné gradienty" jen pro tyto karty |
| **Karty přehledu** | Graf „Prodeje v čase" (2/3) a „Živé objednávky" (1/3): `paper`, radius 20, `shadow-card`, nadpis versálky 12 `muted`, prázdný stav v čárkovaném rámečku. Zelená tečka „Živě" (text `success-fg`) |
| **Bento akcí** | Mřížka 4 sloupce × 2 řádky: velká karta vlevo (2×2 buňky), 4 malé vpravo. Karta = plakát (`next/image`, `object-cover`, radius 20), přes něj scrim `poster-scrim` (`night` → průhledná, spodních 40 % kryto 92 %), bílý titulek display (velká 32, malá 18) a řádek „so 12. 12. · Místo, Město" v `paper` 90 %. Velká karta má primární pilulku „Vstupenky". Text vždy jen v krytém spodku scrimu (kontrast ≥ 4,5, test). Pod `lg` karty pod sebou |
| **Karusel akcí** | Nadpis display 32, podnadpis `muted` 14, vpravo odkaz „Zobrazit vše ›" `accent` 600 a dvě kulatá tlačítka šipek 44 (od `sm`, `aria-label`). Scroll-snap řada plakátů 4:5 radius 16, štítek „Vyprodáno" vlevo nahoře (`danger` + `paper`, kontrast testován), pod plakátem titulek 600 16 a datum · místo `muted` 13 |
| **Filtr akcí** | Karta `paper` radius 20 se třemi spouštěči: štítek versálky 12 `muted` (KDE / CO / KDY) nad hodnotou display 600 22 s chevronem. Zatím `aria-disabled` (bez funkce) |
| **Admin KPI karta (starší, `KpiCard`)** | Bílá, `shadow-card`, bez okraje, štítek 11 px, číslo display 44. Zvýrazněná karta (`bg-accent` + bílé číslo) jen jedna na obrazovku |
| **Admin menu** | Aktivní položka `accent-soft` + text `accent`. Odznak „nové" = `accent-soft` + text `accent` |

## 6. Ikony
Lucide (stroke 2), barva `ink` nebo `accent`. Žádné emoji v UI.

## 7. Pravidla
- Žádné gradienty, žádné rámečky s barevným levým okrajem, žádné falešné odpočty ani falešná vzácnost.
- Prázdné stavy a chyby česky, krátce, s jedním dalším krokem.
- Admin: stejné tokeny, světlý, data v Inter, velká čísla v display (Inter 800).
- Tmavý režim storefrontu a adminu včetně přepínače: odloženo, storefront i admin jsou zatím vždy světlé.
- Scanner (`/scan`) je tmavý kvůli tmě v klubu: pozadí `night`, panely `night-raised`, sekundární text `night-muted`, Online = `success`, `accent-night` jen na `night` (ne jako text na `night-raised`). Je to jediná tmavá obrazovka; jinde je tmavá jen nákupní lišta.
- Přístupnost: WCAG 2.1 AA, viz `docs/legal/00_PRAVNI_RAMEC.md` §7.
