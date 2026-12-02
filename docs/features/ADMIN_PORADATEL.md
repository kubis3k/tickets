# Administrace pořadatele — specifikace

> Inspirace: administrace Eventlooku (struktura a funkce, **ne vzhled ani texty**: vlastní design, vlastní značka z `lib/config/brand.ts`).
> Rozprostřeno do fází: kostra a navigace (F0), události a vstupenky (F1), přehled objednávek (F2), check-in (F4), statistiky, porovnání, reporty a vyúčtování (F6), marketing a promotéři (F5).

## 1. Layout

```
┌───────────────────────┬────────────────────────────────────────────────┐
│ [Přepínač organizace ▾]│  🔍 hledat (akce, objednávka, zákazník)   🌙 👤 │
│                       │                                                │
│ ┌ Kontakt na podporu ┐│  Nadpis stránky                     [Akce ▾]   │
│ │ jméno, telefon     ││  drobečková navigace                           │
│ └────────────────────┘│                                                │
│ Přehled               │  obsah                                         │
│ Události              │                                                │
│ Statistiky            │                                                │
│ QR čtečka             │                                                │
│ Promotéři             │                                                │
│ Marketing           › │                                                │
│ Zákazníci             │                                                │
│ Porovnání             │                                                │
│ Vyúčtování a faktury  │                                                │
│ Nastavení           › │                                                │
│                       │                                                │
│ ┌ 24 h │ 7 dnů ──────┐│                                                │
│ │ 4 ks    600 Kč     ││  ← mini souhrn prodejů napříč akcemi           │
│ └────────────────────┘│                                                │
└───────────────────────┴────────────────────────────────────────────────┘
```

- Levé menu sbalitelné, na mobilu jako spodní lišta s 5 nejdůležitějšími položkami.
- **Přepínač organizace** nahoře (uživatel může být ve více organizacích).
- **Kontakt na podporu / account managera**: jméno a telefon nastavuje platform admin per organizace.
- **Mini souhrn** dole v menu: prodané kusy a tržba za posledních 24 h / 7 dnů, přepínač.
- Světlý i tmavý režim. Jen čeština ve v1.

## 2. Přehled (dashboard)

- KPI karty za všechny aktivní akce: prodáno dnes, tržba dnes, tržba 7 dnů, nejbližší akce s odpočtem.
- Seznam nejbližších akcí s progress barem kapacity.
- Feed posledních objednávek (čas, akce, počet ks, částka, zdroj: přímý / promotér / kampaň).
- Upozornění: nedokončený Stripe onboarding, přihlášky promotérů, příznaky podvodu, akce bez vstupenek v prodeji.

## 3. Události

**Seznam** se záložkami *Aktivní / Proběhlé / Koncepty*, vyhledávání, přepínač seznam/mřížka.
Sloupce: plakát, název + místo, datum, **prodáno** (`79`, pod tím „zbývá 821 z 900"), **obrat**, stav, akce (náhled, upravit, duplikovat).

**Detail akce**: hlavička (název, odznak stavu, místo · datum) a záložky:

| Záložka | Obsah |
|---|---|
| **Přehled** | KPI, prodeje v čase, kapacita, poslední objednávky |
| **Údaje** | název, popis (editor), plakát, místo, časy (začátek, otevření dveří, konec), přepínače: jména na vstupenkách, 18+, převody + uzávěrka, viditelnost |
| **Vstupenky** | kategorie, cenové vlny, kapacity, sazba DPH, promo kódy, volné vstupenky (pozvánky na jméno) |
| **Objednávky** | seznam, detail, refund, znovu odeslat vstupenky, export |
| **Statistiky** | viz §4 |
| **Promotéři** | přiřazení, odměny, milníky, výsledky (`PROMOTERI.md`) |
| **Marketing** | Pixel/CAPI stav, UTM přehled, odkazy ke sdílení, kampaně (§6) |
| **Check-in** | live počítadlo odbavených, seznam zařízení, konflikty duplicitních skenů, ruční odbavení |
| **Historie** | audit log změn akce (kdo, co, kdy) |

## 4. Statistiky akce

```
[Dnes] [1 týden] [1 měsíc] [Vše] [Vlastní]   ● Živě · aktualizováno 22:50   [Check-in] [Porovnat] [PDF report]

┌ PRODANÉ VSTUPENKY ┐ ┌ TRŽBA ZE VSTUPENEK ┐ ┌ OBJEDNÁVKY ────────┐ ┌ TEMPO PRODEJE ──┐
│ 79                │ │ 30 810 Kč          │ │ 47                 │ │ 4 za 7 dní      │
│ 8,8 % kapacity    │ │ ⌀ 390 Kč / ks      │ │ ⌀ 656 Kč · 1,7 ks  │ │ ↘ −42,9 % vs    │
│ ~~~sparkline~~~   │ │ ~~~sparkline~~~    │ │ ~~~sparkline~~~    │ │ předchozích 7 d │
└───────────────────┘ └────────────────────┘ └────────────────────┘ └─────────────────┘

┌ PRODEJE V ČASE  [Vstupenky|Obrat|Objednávky|Prognóza] ┐ ┌ KAPACITA A TEMPO ─────┐
│ sloupce po dnech + kumulativní čára                   │ │ do akce zbývá 78 dní  │
│ zvýraznění změn cenových vln a startu kampaní         │ │ 8,8 % z 900           │
└───────────────────────────────────────────────────────┘ │ ▓░░░░░ prodáno/volné  │
                                                          │ potřebné tempo: 11/den│
┌ KATEGORIE A VLNY ─────┐ ┌ ZDROJE PRODEJŮ ───────┐       └───────────────────────┘
│ prodej per kategorie  │ │ přímé / promotéři /   │ ┌ SLEVOVÉ KÓDY ─────────┐
│ a vlna, % kapacity    │ │ kampaně (UTM) / jiné  │ │ použití, sleva celkem │
└───────────────────────┘ └───────────────────────┘ └───────────────────────┘
```

- **Živá data:** realtime (Supabase Realtime) nebo polling 30 s, indikátor „Živě · aktualizováno HH:MM".
- **Tempo prodeje:** prodej za posledních N dní vs. předchozích N dní. **Potřebné tempo** = zbývající kapacita / dny do akce.
- **Prognóza:** jednoduchý model (lineární + křivka typická pro akce: zrychlení posledních 14 dní). Ve v1 bez AI, jen statistika. **[AI predikce po v1]**
- Na grafu svislé značky: přepnutí cenové vlny, start kampaně, oznámení line-upu (ruční poznámka pořadatele).
- **PDF report:** jednostránkový souhrn akce (KPI, graf, kategorie, zdroje). Generuje se na serveru.
- **Export:** CSV objednávek a vstupenek.
- Všechny částky z `lib/money`, zaokrouhlení jen při zobrazení.

## 5. Statistiky (napříč akcemi) a Porovnání

- **Statistiky:** tabulka všech akcí (jako seznam událostí, ale zaměřená na čísla), filtr období, export.
- **Porovnání:** výběr 2–4 akcí → prodejní křivky **zarovnané na „dny do akce"** (D−60 … D0) v jednom grafu, tabulka KPI vedle sebe. Hodí se na tour (Maniak Praha vs. Liberec vs. Chomutov).

## 6. Marketing

- **Měření:** stav Meta Pixelu a CAPI (připojeno / chyby / poslední event), ID pixelu a token per organizace.
- **Odkazy:** generátor UTM odkazů na akci, QR kód akce, sdílecí obrázky.
- **Kampaně** *(tarif Ticketing + promo)*: banner u akce „Propagujte akci reklamou" s doporučením rozpočtu → objednávka správy kampaně.
  - Doporučení rozpočtu ve v1 podle pravidla (kapacita × cena × koeficient), **bez věkových údajů**. Věk zákazníků nesbíráme (minimalizace dat), demografii bereme z Meta Insights po připojení účtu.
  - **Rozpočet na reklamu odečtený z výplaty** (jako Eventlook): vyžaduje souhlas v Příloze č. 1 smlouvy a technicky buď fakturaci zvlášť, nebo Stripe *account debit* z účtu pořadatele (poplatek ~1,5 %). **[Rozhodnout: ve v1 fakturace zvlášť]**
- **Opuštěné košíky:** počet, obnovené objednávky, tržba z obnovy.

## 7. Zákazníci (adresář)

- Seznam zákazníků pořadatele (jen jeho akce): jméno, e-mail, počet objednávek, útrata, poslední nákup, **marketingový souhlas ano/ne**.
- Filtr a export **jen zákazníků se souhlasem** pro newsletter (export bez souhlasu jen pro transakční účely, s upozorněním).
- Detail zákazníka: objednávky, vstupenky, check-iny. Akce: znovu poslat vstupenky, smazat/anonymizovat (žádost subjektu údajů).
- Každé zobrazení detailu a export se zapisuje do audit logu.

## 8. QR čtečka

Odkaz na scanner PWA (`/scan`) + správa zařízení a dveřníků (role `door`) pro akce. Detail ve SPEC §7.

## 9. Vyúčtování a faktury

- Vyúčtování per akce (průběžné, po akci finální), provizní faktury od platformy, stav výplaty (Stripe payout), daňové doklady vystavené zákazníkům, export pro účetní (CSV + ZIP PDF).

## 10. Nastavení

- Organizace: fakturační údaje, plátce DPH, číselná řada, branding (logo, barva), kontakt pro zákazníky.
- Uživatelé a role.
- Platby: stav Stripe účtu, onboarding, bankovní účet (odkaz do Stripe).
- Smlouvy: přijaté verze rámcové smlouvy a DPA.
- Notifikace.

## 11. Mimo v1
- Merchandise (prodej merche k akci), AI prognóza, prodej na místě, mapa sálu.
