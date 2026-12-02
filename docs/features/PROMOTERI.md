# Promotérský program — specifikace funkce

> Patří do **Fáze 5** (spolu s trackingem). Kritické zóny: odměny počítané z peněz (T4 → `money-auditor`), přístupy promotérů k datům (T4 → `security-auditor`).
> Právní vzor smlouvy: `docs/legal/06_PROMOTERI.md`.

## 1. Rozhodnutí

| Téma | Rozhodnutí |
|---|---|
| Přístup | Vlastní **portál promotéra** s loginem (magic link), mobile-first |
| Účet | **Jeden účet promotéra napříč pořadateli.** Vidí akce všech pořadatelů, kteří ho přizvali |
| Nábor | **Pozvánka od pořadatele + veřejná přihláška**, kterou pořadatel schválí |
| Rozsah | Pořadatel přiřazuje promotéry **ke konkrétním akcím** |
| Nástroje | **Odkaz i kód**. Sleva přes kód je **volitelná per promotér a akce** |
| Odměny | **% z ceny vstupenky** + **nefinanční odměny** za milníky (volný vstup, VIP upgrade, vlastní odměna) |
| Atribuce | **Poslední klik, okno 30 dnů, zadaný kód má přednost** před odkazem |
| Výplata | **Pořadatel vyplácí sám.** Systém dá podklady, export a stav „vyplaceno" |

---

## 2. Pojmy

- **Promotér**: osoba s účtem v portálu. Globální entita, nepatří žádnému pořadateli.
- **Členství**: vztah promotér ↔ pořadatel (`invited` → `active`, `applied` → `active`/`rejected`, `blocked`).
- **Přiřazení k akci** (`event_promoter`): promotér + akce + vlastní odkaz + vlastní kód + pravidla odměny. Jedna osoba má na každé akci jiný odkaz a kód.
- **Atribuce**: přiřazení zaplacené objednávky konkrétnímu `event_promoter`.
- **Milník**: počet prodaných vstupenek, po jehož dosažení promotér dostane nefinanční odměnu.

---

## 3. Toky

### 3.1 Pozvánka
1. Pořadatel v adminu → *Promotéři* → *Pozvat* (jméno, e-mail, volitelně akce rovnou).
2. Promotér dostane e-mail s odkazem → přihlásí se magic linkem → potvrdí podmínky programu pořadatele (verze se ukládá) → doplní údaje k výplatě (viz §8).
3. Už existující promotér (má účet od jiného pořadatele) jen potvrdí nové členství.

### 3.2 Přihláška
1. Veřejný formulář na `/{org-slug}/promoteri` (jméno, e-mail, Instagram/TikTok, město, motivace max 300 znaků).
2. Pořadatel ji schválí nebo zamítne v adminu. Při schválení odejde e-mail jako u pozvánky.
3. Ochrana proti spamu: rate limit, honeypot, ověření e-mailu před zobrazením pořadateli.

### 3.3 Přiřazení k akci
Pořadatel u akce → *Promotéři* → přidá promotéry (hromadně ze seznamu aktivních) a nastaví:
- **odměnu v %** (výchozí z nastavení akce, jde přepsat per promotér),
- **slevu přes kód** (žádná / % / fixní Kč, max počet použití, platnost),
- **milníky** (výchozí z akce, jde přepsat per promotér),
- **slug odkazu** a **kód** (vygenerují se z jména, jde upravit, musí být unikátní).

Promotér dostane notifikaci „Byl jsi přidán na akci X" a v portálu se mu objeví odkaz, kód a materiály.

### 3.4 Prodej přes odkaz
1. Zákazník otevře `tickets.3lwave.cz/p/{slug}` → 302 přesměrování na stránku akce s `?p={slug}` a UTM (`utm_source=promoter&utm_medium={slug}&utm_campaign={event-slug}`).
2. Zaznamená se klik (§5.3) a uloží atribuce:
   - **s analytickým souhlasem:** first-party cookie `gt_attr`, 30 dnů,
   - **bez souhlasu:** jen do session (platí do zavření prohlížeče).
3. Při zaplacení se objednávce přiřadí `event_promoter` podle pravidel §4.

### 3.5 Prodej přes kód
Zákazník zadá kód v košíku → validace (aktivní, správná akce, platnost, limit použití) → případná sleva → objednávka se přiřadí promotérovi **vždy**, bez ohledu na cookies. Proto je kód nejspolehlivější nástroj promotéra a portál ho zdůrazňuje.

---

## 4. Atribuce (algoritmus)

Při vytvoření objednávky (v transakci s objednávkou):

```
1. Pokud objednávka obsahuje promotérský kód platný pro tuto akci
      → atribuce = promotér kódu, metoda = "code"
2. Jinak pokud existuje atribuce z odkazu (cookie / session)
      a patří k této akci
      a klik není starší než 30 dnů
      a event_promoter je aktivní
      → atribuce = promotér posledního kliku, metoda = "link"
3. Jinak → bez atribuce
```

Pravidla:
- **Atribuce je na celou objednávku**, ne na jednotlivé vstupenky.
- Odkaz na akci A se **nepřenáší** na nákup akce B.
- Běžný slevový kód (nepromotérský) a promotérský kód nejdou kombinovat (VOP čl. 4.3). Zákazník použije jeden.
- Atribuce se ukládá do objednávky **natrvalo** (`orders.event_promoter_id`, `attribution_method`, `attributed_click_id`). Pozdější deaktivace promotéra ji nemění.
- **Převod vstupenky** atribuci nemění.

---

## 5. Odměny

### 5.1 Finanční odměna (%)
- **Základ:** cena vstupenky **po slevě, včetně DPH**, stejně jako provize platformy.
- **Počítá se jen ze zaplacených a nerefundovaných vstupenek.** Refund kdykoli před uzavřením vyúčtování odměnu sníží.
- Odměna se zaokrouhluje na celé haléře **per objednávka**, součet per promotér per akce se zobrazuje zaokrouhlený na celé Kč.
- Výpočet patří do `lib/money` + `lib/promoters/rewards.ts` a je pokrytý testy (kritická zóna).
- **Stav odměny:** `pending` (akce neproběhla) → `approved` (po vyúčtování akce) → `paid` (pořadatel označil jako vyplacené) / `void` (porušení pravidel).

### 5.2 Nefinanční odměny (milníky)
Pořadatel nastaví u akce žebříček, např.:

| Prodáno vstupenek | Odměna |
|---|---|
| 10 | 1× volný vstup na tuto akci |
| 25 | VIP upgrade |
| 50 | Meet & greet (vlastní text) |

Typy odměn:
- `free_ticket`: systém automaticky vystaví vstupenku zvolené kategorie na jméno promotéra (cena 0, bez provize, ve vyúčtování označena jako „odměna promotéra"),
- `upgrade`: systém vystaví vstupenku vyšší kategorie, nebo převede stávající,
- `custom`: textová odměna. Pořadatel ji v adminu označí jako „předáno".

Pravidla:
- Milník se odemkne **okamžitě** po dosažení počtu zaplacených vstupenek. Promotér dostane notifikaci.
- Pokud refundy později sníží počet pod hranici, **odměna zůstává** a pořadatel vidí upozornění (rozhodne sám, jestli ji zneplatní).
- Milníky se počítají **per akce**, nesčítají se mezi akcemi.

### 5.3 Klik a konverze
`promoter_clicks` ukládá kliky **bez osobních údajů**: čas, `event_promoter_id`, hash session ID, referrer doména, typ zařízení. Slouží pro konverzní poměr v portálu. Mazání po 90 dnech.

---

## 6. Prevence podvodů

Systém **neblokuje automaticky**, jen označí podezřelé objednávky a pořadatel rozhodne.

| Signál | Jak se pozná | Akce |
|---|---|---|
| **Nákup přes vlastní kód** | e-mail/telefon zákazníka = e-mail/telefon promotéra, nebo stejný otisk karty (Stripe `card.fingerprint`) jako u dřívějšího nákupu promotéra | Objednávka se **nezapočítá do odměny ani milníků**, příznak `self_purchase` |
| Neobvykle mnoho vstupenek na jednu objednávku | > 2× průměr akce | Příznak k revizi |
| Vysoký podíl refundů u promotéra | > 20 % jeho objednávek | Upozornění pořadateli |
| Kód na slevovém portálu | referrer z domén na blocklistu (slevomat, kupi, …) nebo prudký nárůst použití z jednoho zdroje | Upozornění pořadateli, jedním klikem deaktivace kódu |
| Mnoho kliků bez konverzí z jedné IP | rate limit na `/p/{slug}` | Kliky se nezapočítají |

---

## 7. Portál promotéra (`/promoter`)

Mobile-first, PWA (přidat na plochu).

**Přehled**
- seznam aktivních akcí napříč pořadateli: plakát, datum, prodáno, odměna zatím, další milník (progress bar),
- celková odměna: čeká / schváleno / vyplaceno.

**Detail akce**
- **odkaz** (kopírovat, sdílet přes Web Share API), **QR kód odkazu** ke stažení (PNG, pro tisk letáků),
- **kód** (kopírovat) + informace, jakou slevu dává,
- **materiály**: plakát a story šablona 1080×1920 s vloženým kódem a QR, generovaná automaticky z plakátu akce,
- statistiky: kliky, prodané vstupenky, konverze, odměna, graf prodejů po dnech,
- milníky a co za ně je,
- **leaderboard** (jen pokud ho pořadatel u akce zapne): pořadí promotérů podle prodaných vstupenek, ostatní jen jako přezdívky.

**Odměny**: historie po akcích, stav, datum výplaty.
**Profil**: jméno, kontakt, sociální sítě, údaje k výplatě (§8), notifikace, smazání účtu.

**Co promotér NIKDY nevidí:** jména, e-maily ani jiné údaje zákazníků, tržby akce, data jiných promotérů (kromě leaderboardu s přezdívkami).

---

## 8. Údaje k výplatě

Promotér vyplní typ:
- **Podnikatel**: IČO, DIČ (je-li), fakturační adresa, číslo účtu. Systém mu po schválení odměny připraví podklad pro fakturu.
- **Nepodnikatel**: jméno, datum narození, adresa, číslo účtu. Pořadatel s ním uzavře DPP nebo jinou smlouvu mimo systém.

Údaje vidí **jen pořadatel, u kterého má promotér aktivní členství**, a jen v detailu výplaty. Šifrované v DB (sloupcové šifrování), přístupy v audit logu.

---

## 9. Admin pořadatele

- **Promotéři**: seznam (aktivní, pozvaní, přihlášky, blokovaní), pozvat, schválit, blokovat, detail promotéra se statistikou napříč akcemi pořadatele.
- **Akce → Promotéři**: přiřazení, nastavení odměn, slev a milníků, přepínač leaderboardu, výchozí hodnoty pro akci.
- **Akce → Promotéři → Výsledky**: tabulka promotérů (kliky, objednávky, vstupenky, tržba přes promotéra, odměna, milníky, příznaky podvodu).
- **Výplaty**: po vyúčtování akce seznam schválených odměn → export CSV (jméno, typ, IČO, účet, částka, VS) → hromadné nebo jednotlivé označení „vyplaceno" s datem.
- **Přehled**: podíl prodejů přes promotéry vs. ostatní kanály.

---

## 10. Notifikace

| Komu | Kdy | Kanál |
|---|---|---|
| Promotér | Pozvánka, schválení přihlášky, přidání na akci | e-mail |
| Promotér | Nový prodej přes jeho odkaz/kód | denní souhrn e-mailem (volitelně vypnout), v portálu hned |
| Promotér | Odemčený milník | e-mail + portál |
| Promotér | Odměna schválena / vyplacena | e-mail |
| Pořadatel | Nová přihláška promotéra | e-mail + admin |
| Pořadatel | Příznak podvodu | admin, souhrn e-mailem 1× denně |

---

## 11. Datový model

```
promoters               id, auth_user_id, name, nickname, email, phone, socials jsonb,
                        payout_type (business|individual), payout_details_encrypted,
                        created_at
promoter_memberships    id, promoter_id, organization_id, status (invited|applied|active|
                        rejected|blocked), terms_version, terms_accepted_at, application jsonb,
                        created_at
event_promoters         id, event_id, promoter_id, link_slug (unique), code (unique per event),
                        commission_percent_bp (basis points, 700 = 7 %),
                        discount_type (none|percent|fixed), discount_value, discount_max_uses,
                        discount_used_count, valid_from, valid_to, active
event_promoter_defaults event_id, commission_percent_bp, discount_*, leaderboard_enabled
promoter_milestones     id, event_id, event_promoter_id (null = výchozí pro akci),
                        threshold, reward_type (free_ticket|upgrade|custom),
                        ticket_type_id, custom_text
promoter_milestone_grants id, milestone_id, event_promoter_id, granted_at, ticket_id,
                        handed_over_at, revoked_at
promoter_clicks         id, event_promoter_id, clicked_at, session_hash, referrer_domain,
                        device_type
promoter_rewards        id, event_promoter_id, order_id, base_amount, reward_amount,
                        status (pending|approved|paid|void), void_reason
promoter_payouts        id, organization_id, promoter_id, event_id, amount, status
                        (approved|paid), paid_at, paid_by, note
orders (+ sloupce)      event_promoter_id, attribution_method (code|link), attributed_click_id,
                        fraud_flags text[]
```

Indexy: `event_promoters(link_slug)`, `event_promoters(event_id, code)`, `promoter_rewards(event_promoter_id, status)`.

---

## 12. Vazba na ostatní části

- **Vyúčtování akce (Fáze 6):** přehled odměn promotérů je informativní součástí vyúčtování pořadatele. Odměny **nejsou** strhávány z výplaty, platí je pořadatel sám.
- **Meta CAPI (Fáze 5):** k eventu `Purchase` se posílá `content_category=promoter` a slug jako custom parametr, aby šla porovnat výkonnost kampaní a promotérů.
- **Provize platformy:** počítá se ze všech vstupenek stejně, promotérský kanál ji nemění. Volné vstupenky z milníků jsou bez provize.
- **Právo:** podmínky programu = `docs/legal/06_PROMOTERI.md` (aktualizovat o nefinanční odměny a portál). Promotéři v DPA jako další kategorie subjektů.

---

## 13. Akceptační kritéria (testy)

- [ ] Kód v košíku přebije odkaz jiného promotéra (unit + e2e)
- [ ] Klik starší než 30 dnů se nepřiřadí. Odkaz na akci A se nepřiřadí k nákupu akce B
- [ ] Bez analytického souhlasu funguje atribuce z odkazu jen v rámci session, kód funguje vždy
- [ ] Refund snižuje odměnu. Odměna se počítá z ceny po slevě včetně DPH, součet na haléř sedí
- [ ] Self-purchase (stejný e-mail / otisk karty) se nezapočítá do odměny ani milníků
- [ ] Milník vystaví vstupenku zdarma právě jednou i při souběžných objednávkách (souběh!)
- [ ] Limit použití slevového kódu nejde přečerpat souběhem
- [ ] Promotér nevidí žádné osobní údaje zákazníků ani data jiného pořadatele (security test)
- [ ] Promotér s účty u dvou pořadatelů vidí obě akce, pořadatel A nevidí výsledky promotéra u pořadatele B
- [ ] Export výplat odpovídá schváleným odměnám a označení „vyplaceno" se zapíše do audit logu
