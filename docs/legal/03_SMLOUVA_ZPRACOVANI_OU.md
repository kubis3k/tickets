# Smlouva o zpracování osobních údajů

> Návrh k právní revizi. Příloha č. 2 rámcové smlouvy. Uzavírá se podle čl. 28 nařízení (EU) 2016/679 (GDPR).

**Správce:** [POŘADATEL] (dále jen „**správce**")
**Zpracovatel:** [PROVOZOVATEL] s.r.o. (dále jen „**zpracovatel**")

## 1. Předmět, povaha a účel zpracování

1.1 Zpracovatel zpracovává pro správce osobní údaje zákazníků a návštěvníků akcí správce, a to za účelem:
- a) prodeje a doručení vstupenek, vystavení daňových dokladů,
- b) kontroly vstupenek při vstupu na akci,
- c) komunikace se zákazníky o akci (změny, zrušení, převody, refundace),
- d) zasílání obchodních sdělení správce, pokud k tomu má správce právní titul,
- e) měření a optimalizace reklamy správce (Meta Pixel, Conversions API) po udělení souhlasu,
- f) evidence prodejů přes promotérské odkazy,
- g) vyúčtování akce.

1.2 Zpracování probíhá automatizovaně v platformě zpracovatele.

## 2. Kategorie údajů a subjektů

| Subjekty | Údaje |
|---|---|
| Zákazníci | jméno, příjmení, e-mail, telefon (je-li zadán), IČO/DIČ a fakturační adresa (u firem), údaje o objednávce, platbě (bez čísla karty), souhlasy, IP adresa, identifikátor zařízení |
| Držitelé vstupenek | jméno, příjmení (u vstupenek na jméno), potvrzení věku 18+, údaje o vstupu (čas, zařízení) |
| Návštěvníci stránek akce | cookies a identifikátory (jen se souhlasem), UTM parametry, zdroj návštěvy |
| Uživatelé administrace správce | jméno, e-mail, role, záznamy o činnosti |

Zpracovatel **nezpracovává zvláštní kategorie osobních údajů** ani čísla platebních karet (ty zpracovává výhradně Stripe).

## 3. Doba trvání

Po dobu trvání rámcové smlouvy a dále po dobu uvedenou v čl. 8.

## 4. Povinnosti zpracovatele

4.1 Zpracovatel:
- a) zpracovává údaje **pouze na základě doložených pokynů správce**. Za pokyny se považuje tato smlouva, nastavení v administraci a písemné pokyny. Je-li pokyn podle zpracovatele v rozporu s právem, upozorní na to správce,
- b) zajistí, že osoby oprávněné zpracovávat údaje jsou zavázány mlčenlivostí,
- c) přijme technická a organizační opatření podle čl. 5,
- d) dodržuje podmínky pro zapojení dalších zpracovatelů podle čl. 6,
- e) napomáhá správci při vyřizování žádostí subjektů údajů, zejména zpřístupněním exportu a výmazu dat v administraci,
- f) napomáhá správci při plnění povinností podle čl. 32 až 36 GDPR,
- g) po skončení zpracování údaje vymaže nebo vrátí podle čl. 8,
- h) poskytne správci informace potřebné k doložení souladu a umožní audity, a to nejvýše jednou ročně, s oznámením alespoň 30 dnů předem a na náklady správce.

4.2 **Porušení zabezpečení:** zpracovatel ohlásí správci porušení zabezpečení osobních údajů **bez zbytečného odkladu, nejpozději do 24 hodin** od zjištění, s informacemi podle čl. 33 odst. 3 GDPR, které má k dispozici.

## 5. Technická a organizační opatření

- šifrování přenosu (TLS 1.2+) a šifrování databáze v klidu,
- oddělení dat jednotlivých správců na úrovni aplikace a databáze (row-level security),
- řízení přístupu podle rolí, dvoufaktorové ověření pro administrátory zpracovatele,
- auditní log přístupů k osobním údajům a změn v administraci,
- pravidelné zálohy s možností obnovy, testování obnovy alespoň jednou za 6 měsíců,
- hashování identifikátorů předávaných do Meta Conversions API (SHA-256),
- minimalizace údajů, automatické mazání a anonymizace podle retenčních lhůt,
- monitoring chyb a bezpečnostních událostí, postup pro řešení incidentů.

## 6. Další zpracovatelé

6.1 Správce uděluje **obecný souhlas** se zapojením dalších zpracovatelů. Aktuální seznam:

| Zpracovatel | Účel | Umístění dat |
|---|---|---|
| Supabase Inc. | databáze, autentizace, úložiště souborů | EU (Irsko, AWS eu-west-1) |
| Vercel Inc. | hosting aplikace | EU/USA **[OVĚŘIT region a DPF]** |
| Resend Inc. | odesílání e-mailů | USA, EU-US Data Privacy Framework **[OVĚŘIT]** |
| Sentry (Functional Software Inc.) | monitoring chyb | EU/USA **[OVĚŘIT]** |
| Apple Inc., Google LLC | vydání vstupenek do Wallet (jen při volbě zákazníka) | USA, DPF |

**Stripe a Meta nejsou dalšími zpracovateli zpracovatele.** Stripe poskytuje platební služby přímo správci na základě jeho smlouvy se Stripe. Meta je ve vztahu k Pixelu a CAPI příjemcem a společným správcem se správcem.

6.2 O zamýšlené změně dalších zpracovatelů informuje zpracovatel správce alespoň **14 dnů** předem e-mailem. Správce může vznést námitku. Nedojde-li k dohodě, může správce rámcovou smlouvu vypovědět.

6.3 Zpracovatel uloží dalším zpracovatelům stejné povinnosti ochrany údajů a odpovídá za jejich plnění.

6.4 Předání do třetích zemí probíhá jen na základě rozhodnutí o odpovídající ochraně (včetně EU-US Data Privacy Framework) nebo standardních smluvních doložek.

## 7. Povinnosti správce

Správce odpovídá za to, že má ke zpracování právní titul (zejména souhlasy s obchodními sděleními a s měřicími cookies), že plní informační povinnost vůči subjektům údajů (zásady zpracování osobních údajů platformy uvádějí správce jako pořadatele) a že jeho pokyny jsou v souladu s právem.

## 8. Ukončení a výmaz

8.1 Po skončení rámcové smlouvy zpracovatel do **90 dnů** vymaže osobní údaje zpracovávané pro správce. Na žádost podanou před uplynutím této lhůty mu je nejprve předá ve strojově čitelném formátu (CSV/JSON).

8.2 Výmaz se nevztahuje na údaje, které je zpracovatel povinen uchovávat podle právních předpisů (zejména kopie daňových dokladů po dobu podle zákona o DPH) nebo které zpracovává jako samostatný správce.
