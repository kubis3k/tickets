# Livedrop — design systém

> Zdroj pravdy pro vzhled. Návrh obrazovek: https://claude.ai/artifact/W39sLhyEMgSFzBkyeFEzvG (řádek **v2** je platný, v1 jen pro srovnání).
> Implementace: tokeny v `tailwind.config.ts` + CSS proměnné v `app/globals.css`, komponenty v `components/ui/` (shadcn/ui přestylované podle tohoto dokumentu).

## 1. Princip

Světlý, čistý základ. Energii dodávají **plakáty akcí** a **úzké nadpisy velkými písmeny** jako na klubových plakátech. Jediný tmavý prvek na stránce je **nákupní lišta** s limetkovým tlačítkem, aby bylo jasné, kam kliknout.

Inspirace: DICE (plakát, sticky nákup, krátká pravidla), GoOut (tabulka faktů), Shotgun (popis kategorií). Nekopírujeme barvy ani prvky Eventlooku (oranžová).

## 2. Barvy

| Token | Hex | Použití |
|---|---|---|
| `ink` | `#0B0B12` | Text, tmavá nákupní lišta, primární tlačítka ve stepperu, karta vstupenky |
| `paper` | `#FFFFFF` | Pozadí storefrontu, karty |
| `canvas` | `#F6F6F9` | Pozadí pokladny a adminu, info bloky |
| `line` | `#ECECF2` | Okraje karet, oddělovače |
| `line-strong` | `#DADAE3` | Okraje inputů a sekundárních tlačítek |
| `muted` | `#5B5B6B` | Sekundární text (kontrast na bílé 6,8 : 1) |
| `muted-2` | `#6E6E7E` | Vyprodané položky |
| `accent` | `#3D3DFF` | Ultramarín: datum akce, odkazy, ikony, aktivní stav v adminu, grafy (kontrast na bílé 6,3 : 1) |
| `accent-soft` | `#F0F0FF` | Pozadí aktivní položky menu, ikon |
| `lime` | `#C6F432` | **Jen** hlavní CTA na tmavé liště, štítky „další vlna", potvrzení. Nikdy text na bílé (nečitelné) |
| `warn-bg` / `warn-fg` | `#FFF6E8` / `#5A3A00` | Právní upozornění |
| `danger` | `#B4441C` | „Posledních X ks" |
| `success` | `#3FAE2A` | Živý indikátor, stav „V prodeji" (`#E6F8D0` / `#2F5A00`) |

Kontrast textu min. 4,5 : 1. Barvy se nerozlišují jen odstínem.

## 3. Typografie

| Role | Font | Styl |
|---|---|---|
| Display (název akce, nadpisy sekcí, ceny, logo, CTA) | **Barlow Condensed** 700/800 | VELKÁ PÍSMENA, řádkování 0,95–1 |
| UI a text | **Inter** 400/500/600/700 | Normální |

Velikosti (mobil): název akce 46/0,95 · nadpis sekce 24–26 · cena 24–28 · CTA 18–19 · tělo 14–16 · popisky 12–13.
Fonty přes `next/font/google` (self-hosted, žádné volání Google při načtení — GDPR).

## 4. Tvary a rozestupy

- Radius: karty 16, plakát 18, tlačítka/inputy 12–14, pilulky 999, nákupní lišta nahoře 22
- Rozestupy: 4 / 8 / 12 / 16 / 20 / 26 px, okraj mobilu 16
- Dotykové cíle min. **44 × 44**
- Stíny skoro žádné (max. `0 1px 2px rgba(11,11,18,.06)`), struktura z okrajů a pozadí

## 5. Komponenty

| Komponenta | Pravidla |
|---|---|
| **Logo** | Ultramarínový čtverec r7 se šipkou dolů (bílá) a limetkovou tečkou + „LIVEDROP" Barlow Condensed 800 |
| **Plakát akce** | Poměr **4:5**, radius 18, vpravo dole kulatá bílá tlačítka Uložit / Sdílet (44 px) |
| **Hlavička akce** | Datum (accent, 14, velká písmena) → název (display 46) → místo (600 16) → adresa + odkaz na mapu |
| **Tabulka faktů** | Rámeček `line`, řádky klíč (muted) / hodnota (600): dveře, vstupné, věk, pořadatel |
| **Line-up** | Kruhové fotky 68 px + jméno. Headliner tučně |
| **Karta vstupenky** | Název + popis + cena (display). Stavy: *vybraná* (okraj 2 px `ink`), *běžná* (`line`), *vyprodaná* (pozadí `#FAFAFC`, šedý text, štítek). Štítek „Další vlna X Kč" (lime). Stepper 44 px, + aktivní = `ink` |
| **Kód** | Sbalený řádek s čárkovaným okrajem „Máš kód od promotéra?" → po kliknutí input |
| **Dobré vědět** | 3–4 řádky s ikonou v accent, lidský jazyk |
| **Nákupní lišta** | Sticky dole, `ink`, radius nahoře 22, vlevo počet + cena (display, bílá), vpravo CTA `lime` s textem `ink` velkými písmeny |
| **Formuláře** | Label nad inputem (600 13), input 48 px, okraj `line-strong`, focus ring accent 2 px |
| **Vstupenka (QR)** | Tmavá hlavička `ink` s limetkovým „VSTUPENKA 1/2" a názvem display, QR na bílé, perforace (čárkovaná linka), mřížka údajů |
| **Admin KPI karta** | Bílá, okraj `line`, štítek 11 px velkými písmeny, číslo display 44. Zvýrazněná karta (`ink` + číslo `lime`) jen jedna na obrazovku |
| **Admin menu** | Aktivní položka `accent-soft` + text accent. Odznak „nové" lime |

## 6. Ikony
Lucide (stroke 2), barva `ink` nebo `accent`. Žádné emoji v UI.

## 7. Pravidla
- Žádné gradienty, žádné rámečky s barevným levým okrajem, žádné falešné odpočty ani falešná vzácnost.
- Prázdné stavy a chyby česky, krátce, s jedním dalším krokem.
- Admin: stejné tokeny, světlý, data v Inter, velká čísla v display.
- Tmavý režim: jen admin (po v1), storefront je vždy světlý.
- Scanner (`/scan`) má tmavé pozadí (`ink`) kvůli tmě v klubu. Je to jediná tmavá obrazovka; jinde je tmavá jen nákupní lišta.
- Přístupnost: WCAG 2.1 AA, viz `docs/legal/00_PRAVNI_RAMEC.md` §7.
