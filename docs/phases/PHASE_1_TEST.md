# Fáze 1: testovací scénář pro člověka (Vercel preview + Stripe test mode)

Pro: Luigi. Čas: asi 90 minut (z toho Stripe onboarding asi 15). Technické znalosti nejsou potřeba. Každý krok má „Udělej" a „Očekávané". Když se výsledek liší, zapiš číslo kroku, co jsi viděl, a pošli screenshot.

Potřebuješ: dva prohlížeče nebo běžné okno + anonymní okno, účet platform admina, e-maily pro ownera (`jmeno+owner@tvuj-email.cz`) a staffa (`jmeno+staff@tvuj-email.cz`), přístup do Stripe Dashboard (**Test mode**, vpravo nahoře přepínač „Test mode" musí být zapnutý) a do Supabase. Adresa preview = PREVIEW: `________________`.

**Co se ve fázi 1 netestuje:** nákup vstupenky, platba kartou, veřejná stránka akce, promo kód v košíku (vše fáze 2). Stripe testovací karty si proto zatím jen připrav: `4242 4242 4242 4242` (platba projde) a `4000 0000 0000 9995` (platba zamítnutá, nedostatek prostředků). Datum platnosti libovolné v budoucnu, CVC libovolné 3 číslice. V této fázi je použiješ až při testu ve fázi 2.

## Předpoklady (připraví vývojář nebo ty)

- [ ] **Stripe účet v test mode se zapnutým Connect** (Settings → Connect → Express): vyplněný profil platformy (provozovatel, typ „marketplace", země Česko), branding onboardingu (název Livedrop, logo, barva).
- [ ] **Proměnné ve Vercelu** (Production i Preview): `STRIPE_SECRET_KEY` (testovací klíč, začíná `sk_test_`) a `STRIPE_CONNECT_WEBHOOK_SECRET` (podpisový klíč webhooku, začíná `whsec_`). Živý klíč (`sk_live_`) aplikace odmítne. Bez těchto proměnných aplikace normálně naběhne, jen karta Stripe v Nastavení → Platby ukáže, že Stripe není nastavený, a napojení nepůjde spustit.
- [ ] **Webhook ve Stripe** (Developers → Webhooks → Add endpoint → „Events on Connected accounts"): adresa `https://livedrop.cz/api/webhooks/stripe/connect`, událost `account.updated`. Webhook míří **jen na produkci**. Preview ho nedostane, na preview proto stav ověřuješ tlačítkem „Obnovit stav" (krok 2b).
- [ ] **Supabase Storage**: existuje veřejný bucket `event-covers` (Public bucket zapnuté, limit velikosti souboru 5 MB, povolené typy `image/jpeg, image/png, image/webp`).
- [ ] **Migrace 0003** proběhla (v Supabase → Table Editor → `organizations` jsou sloupce `stripe_details_submitted`, `stripe_synced_at`; existuje tabulka `contract_acceptances`).
- [ ] Máš organizaci pro test, např. `test-partner` z fáze 0 (owner + staff už pozvaní), nebo založ novou jako platform admin. Preview sdílí databázi s produkcí, po testu testovací organizaci smaž.
- [ ] **Stripe údaje pro Express onboarding** si připrav z dokumentace Stripe (Connect → Testing, „Testing Connect Express onboarding"): testovací telefon a SMS kód `000000`, testovací osobní a firemní údaje a testovací IBAN/účet pro Česko. Používej **jen** testovací údaje ze Stripe dokumentace, nikdy skutečné.

---

## 1. Napojení Stripe (owner)

**1a. Výchozí stav**
- Udělej: Přihlas se jako owner organizace. V menu klikni Nastavení → záložka „Platby".
- Očekávané: Karta „Stripe", stav „Nenapojeno", věta „Napojte Stripe, abyste mohli zveřejnit akci.", věta o smlouvě Stripe Connected Account Agreement s odkazem „Přečíst smlouvu Stripe" (odkaz se otevře do dokumentu Stripe), jedno hlavní tlačítko „Napojit Stripe". „Naposledy zkontrolováno" ještě není vyplněné.

**1b. Express onboarding**
- Udělej: Klikni „Napojit Stripe".
- Očekávané: Přesměrování na Stripe (adresa `connect.stripe.com`, branding Livedrop). V Stripe Dashboard → Connect → Accounts přibyl nový účet typu Express.
- Udělej: Projdi formulář Stripe: telefon a SMS kód `000000`, typ podnikání, osobní/firemní údaje a bankovní účet (IBAN) podle testovacích údajů ze Stripe dokumentace. Pokud Stripe v test mode nabízí tlačítko pro přeskočení nebo předvyplnění testovacích údajů, můžeš ho použít.
- Očekávané: Na konci Stripe ukáže potvrzení a vrátí tě na `PREVIEW/admin/<org>/settings/payments?stripe=return`.

**1c. Návrat ze Stripe**
- Očekávané po návratu: Hláška „Stav účtu byl obnoven ze Stripe." a stav **Aktivní** s textem „Přijímání plateb i výplaty jsou zapnuté." (Stripe test účty se občas ověřují s malým zpožděním; pokud je stav „Stripe ověřuje údaje", pokračuj krokem 2.) Vyplněné „Naposledy zkontrolováno". Tlačítko je teď „Otevřít Stripe".
- Zkus rozbít (nedokončený onboarding): u druhé testovací organizace klikni „Napojit Stripe", ve Stripe zavři záložku v půlce a vrať se na `PREVIEW/admin/<org>/settings/payments`. Očekávané: stav „Ověření nedokončeno", seznam „Co Stripe ještě potřebuje" (např. „Bankovní účet pro výplaty") a tlačítko „Pokračovat v ověření", které tě vrátí do Stripe tam, kde jsi skončil.
- Zkus rozbít (vypršelý odkaz): ve Stripe nech formulář otevřený pár minut a obnov stránku. Očekávané: Stripe tě pošle zpět a aplikace ti vystaví nový odkaz, nikdy chyba serveru ani prázdná stránka.
- Zkus rozbít (dvojklik): rychle dvakrát klikni „Napojit Stripe". Očekávané: ve Stripe Dashboard je jen **jeden** nový účet pro organizaci.

## 2. Stav po webhooku a po „Obnovit stav"

**2a. Webhook (jen na produkci, po sloučení nebo na produkční doméně)**
- Udělej: Na produkční doméně napoj jinou testovací organizaci (kroky 1a–1b) a **neklikej** „Obnovit stav".
- Očekávané: Do minuty se po obnovení stránky (F5) ukáže stav „Aktivní" (nebo „Stripe ověřuje údaje" a pak „Aktivní"). Ve Stripe Dashboard → Developers → Webhooks → tvůj endpoint → „Event deliveries" je u `account.updated` odpověď **200**.
- Zkus rozbít: v „Event deliveries" klikni u téhož události „Resend". Očekávané: odpověď znovu 200, stav v aplikaci se nezmění a nic se nezdvojí (událost se zpracuje jednou).

**2b. Tlačítko „Obnovit stav" (funguje i na preview)**
- Udělej: Na kartě Stripe klikni „Obnovit stav".
- Očekávané: Hláška „Stav účtu byl obnoven." a aktualizovaný čas „Naposledy zkontrolováno". Stav odpovídá tomu, co ukazuje Stripe Dashboard u účtu.
- Zkus rozbít: klikni „Obnovit stav" třikrát rychle po sobě. Očekávané: žádná chyba, stav stále stejný.
- Zkus rozbít (omezený účet): ve Stripe Dashboard u testovacího účtu přidej omezení nebo si nech vyžádat další údaje (v test mode lze u Connect účtu vyvolat „restricted" podle dokumentace Stripe). Po „Obnovit stav" má být stav „Účet je omezen" a tlačítko „Pokračovat v ověření". Zveřejnění akcí této organizace pak nepůjde (krok 6).

## 3. Smlouvy (owner)

- Udělej: Nastavení → záložka „Smlouvy".
- Očekávané: Dvě smlouvy („Rámcová smlouva", „Smlouva o zpracování osobních údajů"), každá se štítkem „Nepřijato", verzí a rolovatelným textem. Pod nimi **nezaškrtnutý** souhlas „Přečetl(a) jsem obě smlouvy a jménem organizace je přijímám." a tlačítko „Přijmout smlouvy".
- Udělej: Klikni „Přijmout smlouvy" bez zaškrtnutí.
- Očekávané: „Pro přijetí zaškrtněte souhlas se smlouvami." Nic se neuloží.
- Udělej: Zaškrtni a klikni „Přijmout smlouvy".
- Očekávané: „Smlouvy byly přijaty.", obě mají štítek „Přijato" s dnešním datem a verzí, nahoře věta „Obě smlouvy jsou přijaté v aktuálním znění." Formulář zmizel.
- Zkus rozbít: obnov stránku (F5). Očekávané: stav „Přijato" zůstal a nejde je přijmout podruhé.
- Kontrola v databázi (volitelně, Supabase → tabulka `contract_acceptances`): 2 řádky, vyplněné `user_id`, `version_label`, `text_sha256`, čas.

## 4. Fakturační údaje (jsou podmínka zveřejnění)

- Udělej: Jako **platform admin** otevři detail organizace (`PREVIEW/admin/platform` → organizace) a vyplň obchodní jméno, IČO (8 číslic) a prefix dokladů (velká písmena a číslice, např. `TST`). Ulož.
- Udělej: Jako **owner** otevři Nastavení → „Organizace" a vyplň fakturační adresu (ulice, město, PSČ). Ulož.
- Očekávané: V Nastavení → Organizace se v sekci spravované platformou ukazuje obchodní jméno, IČO a prefix.
- Udělej: Otevři Přehled organizace (`PREVIEW/admin/<org>`).
- Očekávané: Karta „Než začnete prodávat" se čtyřmi kroky: „Fakturační údaje", „Napojit Stripe", „Smlouvy", „První akce". Hotové kroky jsou označené „Hotovo", zbylé „Udělat" s odkazem.

## 5. Vytvoření akce (owner)

**5a. Základ**
- Udělej: Menu „Události" → „Vytvořit akci". Nejdřív zkus formulář odeslat prázdný.
- Očekávané: Červené hlášky u polí, nic se neuloží.
- Udělej: Vyplň název `Testovací koncert`, začátek za měsíc (např. `2030-07-01 18:00`), konec o pár hodin později, celková kapacita `100`. Klikni „Uložit koncept a pokračovat".
- Očekávané: Přesměrování na detail akce, nadpis `Testovací koncert`, štítek „Koncept", záložky: Údaje, Vstupenky, Nastavení, Kontrola, Objednávky, Check-in, Statistiky. V seznamu „Události" → záložka „Koncepty" je akce vidět.
- Zkus rozbít: konec dřív než začátek → „Konec musí být po začátku." Celková kapacita `0` nebo `abc` → hláška „Zadejte celkovou kapacitu 1–1 000 000."

**5b. Plakát**
- Udělej: Záložka „Údaje", pole „Soubor s plakátem": vyber obyčejný obrázek JPEG nebo PNG do 4 MB, klikni „Nahrát plakát".
- Očekávané: „Plakát je uložený." a náhled v poměru 4:5.
- Zkus rozbít: nahraj (a) SVG, (b) textový soubor nebo HTML přejmenovaný na `plakat.jpg`, (c) obrázek větší než 4 MB, (d) nic nevyber. Očekávané: u všech srozumitelná česká hláška („Plakát musí být obrázek JPEG, PNG nebo WebP.", „Plakát může mít nejvýš 4 MB.", „Vyberte soubor s plakátem."), původní plakát zůstane. Nahraj druhý obrázek: nahradí první (ve Storage `event-covers` zůstane jen nový soubor akce).

**5c. Kategorie a cenové vlny**
- Udělej: Záložka „Vstupenky". Souhrn nahoře ukazuje kapacitu akce 100. Rozbal „Přidat kategorii": název `Standard`, DPH `12` (předvyplněno), kapacita `60`, max. na objednávku `10`. Klikni „Přidat kategorii".
- Očekávané: Karta kategorie `Standard`, „DPH 12 % · max. 10 ks na objednávku", „Prodáno 0 · rezervováno 0 · kapacita 60", varování „Kategorie zatím nemá cenovou vlnu, nejde ji prodávat." V souhrnu „Nepřiřazeno: 40".
- Udělej: V kategorii „Přidat vlnu": cena `500`, platí od včerejška, limit kusů `20`. Potom druhá vlna: cena `700`, platí od včerejška, limit prázdný.
- Očekávané: Dvě vlny ve správném pořadí (první 500 Kč, druhá 700 Kč), u první „od … , prodáno 0 · rezervováno 0 z 20". V souhrnu se „Tržba při vyprodání" spočítá z vln v pořadí: 20 × 500 Kč + 40 × 700 Kč = **38 000 Kč** (součet se musí shodovat na korunu).
- Udělej: Šipkou „Posunout vlnu výš" prohoď pořadí vln.
- Očekávané: Pořadí se změní. Vlna za 700 Kč bez limitu je teď první a vezme celou kapacitu kategorie, takže „Tržba při vyprodání" je **42 000 Kč** (60 × 700 Kč; vlna za 500 Kč se k prodeji nedostane). Vrať pořadí zpět, má být opět 38 000 Kč.
- Zkus rozbít: viz část 8 (negativní případy).

**5d. Promo kód**
- Udělej: V sekci „Promo kódy" rozbal „Přidat promo kód": kód `jaro10` (malými písmeny), typ „Procenta za kus", výše `10`, nejvíc použití `50`, kategorie nevybírej. Klikni „Přidat promo kód".
- Očekávané: Karta s kódem **`JARO10`** (velkými písmeny), „Sleva 10 % za kus", „Všechny kategorie", „Použito 0 z 50".
- Udělej: Přidej druhý kód typu „Pevná částka na objednávku", kód `FIX100`, výše `100`.
- Očekávané: „Sleva 100 Kč na objednávku".

**5e. Nastavení akce**
- Udělej: Záložka „Nastavení": zaškrtni „Akce od 18 let", „Povolit převod vstupenek", uzávěrka převodů `24` hodin. Ulož.
- Očekávané: „Uloženo." Po obnovení stránky volby zůstaly. Karta „Provize akce" tu **není** (vidí ji jen platform admin).
- Zkus rozbít: uzávěrka `200` → „Uzávěrka převodů je celé číslo hodin 0–168."
- Udělej (jako platform admin, tutéž akci): v záložce Nastavení je karta „Provize akce". Zadej `7,5` a ulož; pak pole vyprázdni a ulož.
- Očekávané: Hodnota se uloží; prázdné pole znamená provizi organizace.

## 6. Kontrola a zveřejnění

**6a. Co chybí**
- Udělej: Otevři záložku „Kontrola" u akce **v organizaci, která ještě nemá napojený Stripe, přijaté smlouvy ani fakturační údaje** (ideálně udělej tento krok dřív než kroky 1–4, nebo použij druhou, čerstvě založenou organizaci).
- Očekávané: Seznam položek: „Napojit Stripe a dokončit ověření", „Přijmout rámcovou smlouvu a DPA", „Vyplnit fakturační údaje organizace", „Přidat kategorii vstupenek s cenovou vlnou", „Vyplnit konec akce", „Začátek akce musí být v budoucnu", „Součet kapacit kategorií nesmí překročit kapacitu akce", „Nahrát plakát". Chybějící mají červené „Chybí" a tlačítko „Doplnit" vedoucí na správné místo. Tlačítko „Zveřejnit" je **neaktivní**.
- Zkus rozbít: otevři Kontrolu ve dvou záložkách, v jedné doplň poslední chybějící věc a v druhé (zastaralé) klikni „Zveřejnit". Očekávané: server kontrolu zopakuje, zveřejnění buď projde (vše je splněno), nebo skončí hláškou „Akci zatím nejde zveřejnit. Doplňte položky v kontrole." Nikdy se nezveřejní akce s chybějící položkou.

**6b. Zveřejnění**
- Udělej: U akce z kroku 5 (Stripe aktivní, smlouvy přijaté, fakturační údaje, plakát, kategorie s vlnou) otevři „Kontrola".
- Očekávané: Všechny položky „Hotovo", nahoře „Vše je připravené, akci můžete zveřejnit."
- Udělej: Klikni „Zveřejnit" bez zaškrtnutí potvrzení.
- Očekávané: „Před zveřejněním potvrďte sazbu DPH a fakturační údaje." Akce zůstane konceptem.
- Udělej: Zaškrtni „Potvrzuji, že sazby DPH u kategorií jsou správné." a „Potvrzuji, že fakturační údaje organizace jsou správné." a klikni „Zveřejnit".
- Očekávané: „Akce je zveřejněná.", štítek stavu se změní. Po obnovení: „Akce je zveřejněná", adresa `/<org>/<akce>` a věta **„Stránka akce bude dostupná ve fázi 2."** Odkaz zatím nevede na funkční stránku (404 je ve fázi 1 v pořádku).
- Zkus rozbít: dvakrát rychle klikni „Zveřejnit". Očekávané: akce je zveřejněná jednou, žádná chyba serveru.
- Zkus rozbít: u zveřejněné akce změň název (záložka „Údaje"). Očekávané: změna jde, ale adresa akce (slug) zůstává stejná.

**6c. Vrácení do konceptu**
- Udělej: U zveřejněné akce klikni „Vrátit do konceptu", potvrď „Ano".
- Očekávané: „Akce je vrácená do konceptu.", štítek „Koncept", znovu se nabízí „Zveřejnit". (Že to nejde u akce s prodanými nebo rezervovanými vstupenkami, ověříš až ve fázi 2.)

## 7. Staff: totéž bez Stripe a smluv

- Udělej: Přihlas se jako staff (anonymní okno). V menu je „Události", ale **není** „Nastavení".
- Očekávané: Staff vytvoří akci, kategorii, vlny a promo kód stejně jako owner (kroky 5a–5d) a vidí „Kontrolu".
- Udělej: Staff otevře ručně `PREVIEW/admin/<org>/settings/payments`, `…/settings/contracts` a `…/settings`.
- Očekávané: Všechny tři vrátí **403** „Přístup odepřen".
- Udělej: Staff otevře Kontrolu u akce, kde chybí Stripe nebo smlouvy.
- Očekávané: U těchto položek není tlačítko „Doplnit", ale text „Požádejte vlastníka organizace." Staff nemůže přijmout smlouvy ani napojit Stripe.
- Udělej: Staff u akce, která má vše splněno (Stripe a smlouvy vyřídil owner), klikne „Zveřejnit" a potvrdí.
- Očekávané: Zveřejní se (staff smí zveřejňovat, jen nesmí do plateb a smluv).
- Zkus rozbít: staff v Nastavení akce nevidí kartu „Provize akce".
- Door: uživatel s rolí door otevře `PREVIEW/admin/<org>/events`. Očekávané: **403**.

## 8. Negativní případy (zkus rozbít)

Vždy platí: chybná akce skončí českou hláškou u pole, nic se neuloží a vyplněné hodnoty zůstanou ve formuláři.

- **Cena pod 15 Kč:** cena vlny `14,99` nebo `10` → „Zadejte cenu 15–100 000 Kč s nejvýše 2 desetinnými místy." Cena `15` projde. Cena `100 000,01` neprojde. `abc` a `1e3` neprojdou. Cena `500,505` (3 desetinná místa) neprojde.
- **Kapacita kategorie přes kapacitu akce:** při kapacitě akce 100 a kategorii Standard 60 zkus přidat druhou kategorii s kapacitou `50` → „Součet kapacit kategorií by překročil kapacitu akce (volných 40)." Kapacita `40` projde, pak je akce plně rozdělená.
- **Snížení kapacity akce pod součet kategorií:** v záložce Údaje sniž celkovou kapacitu na `99` při součtu kategorií 100 → „Celková kapacita nemůže být menší než součet kapacit kategorií (100)."
- **Snížení kapacity kategorie pod kapacitu vlny:** kategorii s vlnou o limitu 20 uprav na kapacitu `10` → „Kapacita kategorie nemůže být menší než kapacita její vlny (20)." Také naopak: vlna s limitem `70` v kategorii s kapacitou 60 → „Kapacita vlny nemůže být větší než kapacita kategorie (60)."
- **Snížení pod prodané a rezervované** („Kapacitu nejde snížit pod prodané a rezervované") se ve fázi 1 nedá vyzkoušet, protože se zatím nic neprodává. Ověřují to automatické testy; ruční ověření přijde ve fázi 2.
- **Duplicitní promo kód:** přidej `jaro10`, když už existuje `JARO10` → „Kód JARO10 už v této akci existuje." V **jiné** akci stejný kód projde. Neplatný kód (`ab`, `kód s mezerou`, `ČESKÉ`) → „Kód: 3–32 znaků A–Z, 0–9, pomlčka a podtržítko." Sleva `101` % nebo `0` % neprojde; pevná částka `100 000,01` Kč neprojde.
- **Smazání kategorie, která je jedinou kategorií promo kódu:** vytvoř promo kód omezený jen na `Standard` a zkus kategorii smazat → hláška, že nejdřív musíš upravit promo kód.
- **Čas při přechodu letního času:** akce začínající `2030-03-31 02:30` (ten čas neexistuje) → „Tento čas neexistuje (např. přechod na letní čas), zvolte jiný."
- **Cizí data:** v adrese detailu akce jedné organizace změň ID za ID akce z druhé organizace → **404**, ne data. Přihlášený owner organizace A otevře `PREVIEW/admin/<org-B>/events` → 404.
- **Odhlášený uživatel** otevře `PREVIEW/admin/<org>/events/<id>` → přesměrování na přihlášení.

## 9. Přehled organizace a seznam akcí

- Udělej: Otevři „Události" a projdi záložky „Aktivní", „Koncepty", „Proběhlé".
- Očekávané: Zveřejněná budoucí akce je v „Aktivní" s odznakem stavu, plakátem, datem, městem místa a „Prodáno 0 z <kapacita>". Koncepty v „Koncepty". Prázdná záložka má větu a tlačítko „Vytvořit akci".
- Udělej: Zúž okno na 390 px (nebo mobil). 
- Očekávané: Žádné přetékání textu, tlačítka se dají snadno trefit (min. 44 px), formuláře jsou na celou šířku, záložky akce se dají posouvat do strany.

## Co zkusit rozbít navíc

- Do názvu akce, popisu a názvu kategorie vlož `<script>alert(1)</script>` a velmi dlouhý text: skript se nespustí, pole mají hlášku o délce.
- Vytvoř dvě akce se stejným názvem: druhá dostane adresu s příponou `-2` (nepřepíše se první).
- Rychle dvakrát klikni „Uložit koncept a pokračovat": vznikne jedna akce (případně druhá se stejným názvem s `-2`, ale nikdy chyba serveru).
- Odeber v prohlížeči (F12 → úprava HTML) atribut `disabled` u tlačítka „Zveřejnit" při chybějících položkách a klikni: server zveřejnění odmítne.
- Otevři Nastavení → Platby ve dvou záložkách a klikni „Napojit Stripe" v obou: ve Stripe je jen jeden účet organizace.

## Známá omezení fáze 1

- Veřejná stránka akce, nákup, platba, použití promo kódu a stavy „vyprodáno" přijdou ve fázi 2. Zveřejnění je zatím jen změna stavu.
- Webhook Stripe míří jen na produkční adresu, na preview se stav obnovuje tlačítkem „Obnovit stav".
- Účet Stripe jen pro Českou republiku, jen test mode (živý klíč se odmítne).
- Plakát bez ořezu (náhled se jen přizpůsobí poměru 4:5), popis akce je prostý text.
- Preview sdílí databázi s produkcí: testovací organizace a akce smaž po testu ručně.

## Pro vývojáře (lokálně)

- [ ] `pnpm lint && pnpm typecheck && pnpm test` zelené.
- [ ] E2E s testovací Supabase (`.env.local`, bucket `event-covers` musí existovat): `E2E=1 pnpm exec playwright test e2e/event-create.spec.ts` (jen localhost; Stripe se nevolá, stav účtu a fakturační údaje nastaví fixtura).
- [ ] Screenshoty obrazovek fáze 1 bez databáze (stačí `pnpm dev` s falešným env): `SCREENSHOTS=1 pnpm exec playwright test e2e/screenshots.spec.ts --grep phase1`, výstup v `docs/phases/phase1-screens/{390,1440}/`.
